#!/usr/bin/env python3
"""Walk the prototype in a browser, every page of every state, at desktop and phone width (Spec 9).

Usage: scripts/check.py [url] [out_dir]
  url      default: https://simonskade1.github.io/pfp-hub-messaging-prototype, the published site
  out_dir  default: /tmp/pfp-hub-messaging-prototype-shots (screenshots desktop-NN-state-page.png, phone-NN-state-page.png)

The pages are those the site lists in pages.json (app/pages.tsx). Fails (exit 1) on a page that does not answer, a
console error, a request that fails, a link into the site that leads to no page, a page without the prototype's bar
or without noindex. Then runs scripts/color_balance.py on the screenshots: red and blue per screenful. Look at the
screenshots as well. Needs Python Playwright with Chromium, numpy and Pillow.
"""

import json
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import Error, sync_playwright

URL = (sys.argv[1] if len(sys.argv) > 1 else "https://simonskade1.github.io/pfp-hub-messaging-prototype").rstrip("/")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/pfp-hub-messaging-prototype-shots")
VIEWPORTS = {
    "desktop": dict(viewport={"width": 1280, "height": 800}),
    "phone": dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True),
}


def main():
    with urllib.request.urlopen(f"{URL}/pages.json?{int(time.time())}") as response:
        site = json.load(response)
    pages = site["pages"]
    known = {URL + page for page in pages}
    print(f"{URL}: build {site['build']}, {len(pages)} pages")

    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.png"):
        old.unlink()

    problems = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for width, options in VIEWPORTS.items():
            context = browser.new_context(**options)
            page = context.new_page()
            here = [""]

            def problem(what, width=width, here=here):
                problems.append(f"{width} {here[0]}: {what}")

            page.on("console", lambda msg: problem(f"console: {msg.text}") if msg.type == "error" else None)
            page.on("pageerror", lambda error: problem(f"page error: {error}"))
            page.on("response", lambda r: problem(f"{r.status} for {r.url}") if r.status >= 400 else None)
            # A request that the next page's opening cuts off is no failure.
            page.on("requestfailed", lambda r: None if "ERR_ABORTED" in (r.failure or "") else problem(f"failed: {r.url} ({r.failure})"))

            for number, path in enumerate(pages, 1):
                here[0] = path
                # The network dropping for a moment, or the host answering 5xx, is no problem of the page: it is
                # opened again, up to 3 times.
                for attempt in range(3):
                    try:
                        answer = page.goto(URL + path, wait_until="networkidle")
                        dropped = any(re.match(rf"{width} {re.escape(path)}: (failed:|5\d\d for )", line) for line in problems)
                    except Error as error:
                        if attempt == 2 or "net::" not in str(error):
                            raise
                        dropped = True
                    if not dropped or attempt == 2:
                        break
                    problems[:] = [line for line in problems if not line.startswith(f"{width} {path}:")]
                    page.wait_for_timeout(3000)
                if not answer or answer.status != 200:
                    problem(f"answers {answer.status if answer else 'nothing'}")
                    continue
                if page.get_by_test_id("prototype-bar").count() != 1:
                    problem("no prototype bar")
                if "noindex" not in (page.locator("meta[name=robots]").first.get_attribute("content") or ""):
                    problem("no noindex")
                for href in page.eval_on_selector_all("a[href]", "links => links.map((link) => link.href)"):
                    target = href.split("#")[0].split("?")[0]
                    if (target + "/").startswith(URL + "/") and target not in known:
                        problem(f"link to no page: {href}")
                # No field keeps the focus: its blue frame is no part of the page's colors.
                page.evaluate("document.activeElement?.blur(); window.scrollTo(0, 0)")
                page.wait_for_timeout(150)
                name = path.strip("/").replace("/", "-") or "root"
                page.screenshot(path=OUT / f"{width}-{number:03d}-{name}.png", full_page=True)
            context.close()
        browser.close()

    for line in problems:
        print("PROBLEM", line)
    print(f"{len(problems)} problems on {len(pages)} pages at {len(VIEWPORTS)} widths; screenshots in {OUT}")
    balance = subprocess.run([sys.executable, Path(__file__).with_name("color_balance.py"), OUT])
    sys.exit(1 if problems or balance.returncode else 0)


if __name__ == "__main__":
    main()
