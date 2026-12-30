"""Fill a PDF form that has real boxes in it (a "fillable" PDF).

The three jobs in this file, in order:
  1. read_boxes()   find every box and the words printed next to it
  2. make_values()  turn GPT's matches into real answers, using the profile
  3. write_boxes()  put the answers into the original PDF

GPT is not called here. It only gets the box words (see api_calling.py),
so the person's real details never leave this computer.
"""

import re
from io import BytesIO

import pypdfium2 as pdfium
from dateutil import parser as date_parser
from pypdf import PdfReader, PdfWriter


# ---------- 1. Find the boxes ----------

def clean(text):
    """Tidy text taken from the page: one line, no long ____ lines."""
    text = text.replace("\r\n", " ").replace("\n", " ")
    return re.sub(r"\s+", " ", text).strip()


def last_part(text):
    """Keep only the words right before the box.

    "First name: ____ Last name:" -> "Last name:"
    (the underscores separate one question from the next)
    """
    parts = [p.strip() for p in re.split(r"_{2,}", text) if p.strip(" _")]
    return parts[-1].strip(" _") if parts else ""


def option_of(label, previous_label):
    """The answer a checkbox stands for, e.g. "Female" or "Yes".

    "Gender: Male Female" after "Gender: Male" -> "Female"
    "Gender: Male" -> "Male"   (the words after the question)
    "Australian Citizen" -> "Australian Citizen"
    """
    if previous_label and label.startswith(previous_label):
        return label[len(previous_label):].strip()
    for mark in ("?", ":"):
        if mark in label:
            return label.rsplit(mark, 1)[1].strip()
    return label


def read_boxes(pdf_bytes):
    """Return a list of boxes, each one a small dictionary:

    {"id": "Text Field 218", "kind": "text", "page": 1, "label": "First name:"}
    """
    reader = PdfReader(BytesIO(pdf_bytes))
    words = pdfium.PdfDocument(pdf_bytes)  # second reader, only to read words and their places

    boxes = []
    previous_checkbox = None  # (page, line height, label) of the last checkbox
    for page_number, page in enumerate(reader.pages):
        page_text = words[page_number].get_textpage()
        page_width = float(page.mediabox.width)

        for annot in page.get("/Annots") or []:
            annot = annot.get_object()
            if annot.get("/Subtype") != "/Widget":
                continue

            # Some boxes keep their name and type on a "parent" object.
            parent = annot.get("/Parent")
            parent = parent.get_object() if parent else {}
            box_id = annot.get("/T") or parent.get("/T")
            box_type = annot.get("/FT") or parent.get("/FT")
            if box_type not in ("/Tx", "/Btn") or not box_id:
                continue  # skip signatures, lists and odd boxes for now

            # /Rect is the box's place on the page: left, bottom, right, top.
            # PDF points start at the bottom-left corner of the page.
            left, bottom, right, top = [float(n) for n in annot["/Rect"]]

            # The label is usually on the same line, to the left of the box...
            before = clean(page_text.get_text_bounded(0, bottom + 1, left, top - 1))
            label = last_part(before)
            # ...if not, it is the line just above the box.
            if not label:
                label = last_part(clean(page_text.get_text_bounded(0, top, page_width, top + 16)))

            box = {
                "id": str(box_id),
                "kind": "text" if box_type == "/Tx" else "checkbox",
                "page": page_number + 1,
                # The question as well, so "Yes" boxes are not all the same.
                "label": label,
                "line": before[-120:],
                # A box about 1 letter wide holds one digit (TFN, PIN boxes).
                "one_character": box_type == "/Tx" and (right - left) < 25,
            }

            if box["kind"] == "checkbox":
                # The value that means "ticked". Often "/Yes", but not always.
                states = annot.get("/AP", {}).get("/N", {})
                on_values = [s for s in states.keys() if s != "/Off"]
                box["on_value"] = on_values[0] if on_values else "/Yes"

                same_line = previous_checkbox and previous_checkbox[:2] == (page_number, round(bottom))
                box["option"] = option_of(label, previous_checkbox[2] if same_line else None)
                previous_checkbox = (page_number, round(bottom), label)

            boxes.append(box)

    return boxes


# ---------- 2. Turn matches into real answers ----------

def profile_values(profile):
    """Every answer the profile can give, by key. This stays on this computer."""
    values = {
        "full_name": profile.full_name,
        "date_of_birth": profile.date_of_birth,
        "email": profile.email,
        "phone": profile.phone,
        "address": profile.address,
    }
    for number, fact in enumerate(profile.other_facts):
        values[f"fact_{number}"] = fact.value
    return values


def change(value, transform):
    """Change a profile value into the shape the box wants."""
    if transform == "first_name":
        return value.split()[0]
    if transform == "last_name":
        return value.split()[-1]
    if transform == "middle_names":
        return " ".join(value.split()[1:-1])
    if transform.startswith("date_"):
        # "1995-05-12" starts with the year, so read it as year-month-day.
        # Anything else ("12/05/1995"): Australia writes the day first.
        starts_with_year = re.match(r"\d{4}[-/]", value.strip())
        date = date_parser.parse(value, dayfirst=not starts_with_year)
        pattern = {"date_dd/mm/yyyy": "%d/%m/%Y", "date_mm/dd/yyyy": "%m/%d/%Y",
                   "date_yyyy-mm-dd": "%Y-%m-%d"}[transform]
        return date.strftime(pattern)
    if transform == "digits_only":
        return re.sub(r"\D", "", value)
    if transform == "before_first_comma":
        return value.split(",")[0].strip()
    if transform == "suburb":
        # "1 Example Street, Darwin NT 0800" -> "Darwin"
        after = value.split(",", 1)[1] if "," in value else ""
        after = re.sub(r"\b\d{4}\b", "", after)
        after = re.sub(r"\b(NSW|VIC|QLD|SA|WA|TAS|NT|ACT)\b", "", after, flags=re.IGNORECASE)
        return after.strip(" ,")
    if transform == "postcode":
        found = re.findall(r"\b\d{4}\b", value)
        return found[-1] if found else ""
    return value  # "as_is"


def make_values(profile, boxes, matches):
    """Use GPT's matches to build {box id: answer} for pypdf.

    Returns (values, filled, not_filled). filled/not_filled are for the
    person to check, so they show the label, not the answer itself.
    """
    answers = profile_values(profile)
    by_id = {box["id"]: box for box in boxes}
    values, filled = {}, []

    for match in matches:
        box = by_id.get(match.box_id)
        value = answers.get(match.profile_key) if match.profile_key else None
        if not box or not value:
            continue

        if box["kind"] == "checkbox":
            # Tick it only if the real value has this box's option, e.g. gender "Female"
            # and the Female box. Whole words only: "male" must not match inside "female".
            option = box["option"]
            if option and re.search(rf"\b{re.escape(option)}\b", str(value), re.IGNORECASE):
                values[box["id"]] = box["on_value"]
                question = question_of(box)
                filled.append(f"{question} {option} (ticked)" if question != option else f"{option} (ticked)")
            continue

        try:
            answer = change(str(value), match.transform)
        except (ValueError, KeyError, OverflowError):
            continue  # could not read the date, for example
        if box["one_character"] and match.character_index is not None:
            # One box per digit, like the TFN boxes: keep the digits, take one.
            digits = re.sub(r"\D", "", answer)
            index = match.character_index
            answer = digits[index] if 0 <= index < len(digits) else ""
        if answer:
            values[box["id"]] = answer
            filled.append(box["label"])

    # The list for the person: each label once, and no "not filled" for the
    # other choices of a question that already has a ticked box (Male / Other).
    ticked_questions = {question_of(by_id[i]) for i in values if by_id[i]["kind"] == "checkbox"}
    not_filled = [
        (question_of(box) if box["kind"] == "checkbox" else box["label"]) or box["id"]
        for box in boxes
        if box["id"] not in values
        and not (box["kind"] == "checkbox" and question_of(box) in ticked_questions)
    ]
    return values, list(dict.fromkeys(filled)), list(dict.fromkeys(not_filled))


def question_of(box):
    """ "Gender: Male Female" -> "Gender:"  (the same for every choice) """
    label = box["label"]
    for mark in ("?", ":"):
        if mark in label:
            return label.rsplit(mark, 1)[0] + mark
    return label


# ---------- 3. Write the answers into the original PDF ----------

def write_boxes(pdf_bytes, values):
    """Put the answers in the boxes and return the new PDF as bytes.

    The pages are copied as they are, so the logo and layout do not change.
    """
    reader = PdfReader(BytesIO(pdf_bytes))
    writer = PdfWriter()
    writer.append(reader)  # copy everything (append keeps the boxes, add_page does not)

    # page=None means "all pages". auto_regenerate=False: pypdf draws the text itself.
    writer.update_page_form_field_values(None, values, auto_regenerate=False)

    output = BytesIO()
    writer.write(output)
    return output.getvalue()


if __name__ == "__main__":
    # Try it: python -m forms_api.pdf_filler "path/to/form.pdf"
    import sys

    with open(sys.argv[1], "rb") as file:
        for box in read_boxes(file.read()):
            print(box["page"], box["id"], box["kind"], "|", box["label"], "|", box.get("option", ""))
