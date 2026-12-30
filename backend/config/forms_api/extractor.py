from io import BytesIO
from docling.document_converter import DocumentConverter
from docling.datamodel.base_models import DocumentStream

converter = DocumentConverter()


def extract_file(path):
    # Same as below, but for a file already on disk (used by make_profile).
    result = converter.convert(str(path))
    return result.document.export_to_markdown()


def extract_uploaded_file(uploaded_file):
    file_bytes = uploaded_file.read()
    stream = DocumentStream(name=uploaded_file.name, stream=BytesIO(file_bytes))
    result = converter.convert(stream)
    return result.document.export_to_markdown()