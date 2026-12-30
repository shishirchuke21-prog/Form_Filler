from pathlib import Path
from playwright.sync_api import sync_playwright

form = Path("agent_test/practice_form.html").resolve().as_uri()

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False)
    page = browser.new_page()
    page.goto(form)
    page.fill("#first", "Shishir")
    input("Press Enter to close")