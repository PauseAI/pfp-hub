#!/usr/bin/env python3
"""Walk through the hub in a browser as each of the seed's people, at desktop and phone width, and screenshot their
pages.

Usage: scripts/walkthrough.py [url] [out_dir]
  url      default: BETTER_AUTH_URL of .env, else http://localhost:3000: the local stack (`npm run local`, `npm run dev`)
  out_dir  default: /tmp/pfp-hub-walkthrough (screenshots desktop-NN-state-page.png, phone-NN-state-page.png)

Run it from the repository's root, with the local stack up. It seeds the local database anew before each width
(`npm run seed`: never point it at anything else) and signs in as each of the seed's people (`CAST` in
scripts/seeding.ts) with a link from `npm run sign-in-link`.

This is what holds for any page (the project ",create hub v2", Spec 22): everyone can sign in; each of their pages
answers, has the hub's frame and the link to the privacy page, and raises no console error; and each is
screenshotted. An item that builds a page adds it to PAGES, for whoever has it, and what the page has to show to
`checks`. Fails (exit 1) on any of these. Needs Python Playwright with Chromium.
Then scripts/color_balance.py [out_dir] measures red and blue per screenful; look at the screenshots too.
"""

import json
import re
import subprocess
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def env_url():
    """The hub's address of this worktree's .env, where a second worktree has a port of its own."""
    env = Path(".env")
    found = re.search(r"^BETTER_AUTH_URL=(\S+)", env.read_text(), re.M) if env.exists() else None
    return found.group(1) if found else "http://localhost:3000"


URL = (sys.argv[1] if len(sys.argv) > 1 else env_url()).rstrip("/")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/pfp-hub-walkthrough")
VIEWPORTS = {
    "desktop": dict(viewport={"width": 1440, "height": 900}),
    "phone": dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True),
}

# The pages each of the seed's people opens, by their state in `CAST`; "*" is everyone's. Until v2's own pages are
# built, these are the pages of before v2 on v2's data: whoever has not answered the onboarding is sent to it.
PAGES = {
    "*": ["/"],
    "active": ["/me", "/s/get-started", "/s/get-started/2", "/g/asheville", "/g/comms", "/s/newsletter"],
    "member": ["/s/talk-to-friends", "/s/talk-to-friends/1", "/g/greenville", "/v/start-a-local-group"],
    "team-lead": ["/manage/community-engagement"],
    "creator": ["/s/t-shirts-and-stickers", "/g/boise"],
    "group-lead": ["/manage/greenville"],
    "admin": [
        "/applications",
        "/manage",
        "/manage/get-started",
        "/manage/boise",
        "/streams",
        "/groups",
        "/past",
        "/vacancies",
        "/feedback",
    ],
}


def checks(w, state, path):
    """What a page has to show beyond the frame: an item adds its own here, by state and page."""
    if state == "active" and path == "/":
        expect(w.tid("card-get-started")).to_be_visible()


def npm(*args):
    return subprocess.run(["npm", "run", "-s", *args], capture_output=True, text=True, check=True).stdout.strip()


class Walk:
    """One person's browser at one width."""

    def __init__(self, browser, width, options, shots, errors):
        self.width = width
        self.context = browser.new_context(**options)
        self.page = self.context.new_page()
        self.shots = shots
        self.page.on("console", lambda msg: errors.append(f"console: {msg.text}") if msg.type == "error" else None)
        self.page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))

    def tid(self, test_id):
        return self.page.get_by_test_id(test_id)

    def goto(self, path):
        response = self.page.goto(URL + path)
        assert response and response.ok, f"{path} answered {response.status if response else 'nothing'}"

    def sign_in(self, email):
        link = npm("sign-in-link", "--", email)
        self.goto(link[link.index("/sign-in/link") :])
        expect(self.page.get_by_text(email)).to_be_visible()
        self.page.get_by_role("button", name="Sign in").click()
        expect(self.tid("me")).to_be_visible()

    def shot(self, label):
        self.shots[0] += 1
        # Every page links the privacy page at its foot.
        expect(self.tid("footer-privacy")).to_have_attribute("href", "https://peopleforapause.org/privacy/")
        # No field keeps the focus: its blue frame is no part of the page's colors.
        self.page.evaluate("document.activeElement?.blur(); window.scrollTo(0, 0)")
        self.page.wait_for_timeout(200)
        self.page.screenshot(path=OUT / f"{self.width}-{self.shots[0]:03d}-{label}.png", full_page=True)

    def close(self):
        self.context.close()


def run(browser, width, options):
    cast = json.loads(npm("seed", "--", "--json"))
    unknown = set(PAGES) - {"*"} - {person["state"] for person in cast}
    assert not unknown, f"PAGES names states the seed has not: {unknown}"
    shots, errors = [0], []

    # Signed out: the sign-in page, where every address of the hub leads.
    signed_out = Walk(browser, width, options, shots, errors)
    signed_out.goto("/")
    expect(signed_out.page).to_have_url(URL + "/sign-in")
    signed_out.shot("signed-out")
    signed_out.close()

    for person in cast:
        state = person["state"]
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(person["email"])
        for path in PAGES["*"] + PAGES.get(state, []):
            w.goto(path)
            expect(w.tid("me")).to_be_visible()
            checks(w, state, path)
            w.shot(f"{state}{path.rstrip('/').replace('/', '-') or '-home'}")
        w.close()

    if errors:
        raise AssertionError(f"{width}: " + "; ".join(errors))
    print(f"{width}: {shots[0]} screenshots")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.png"):
        old.unlink()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for width, options in VIEWPORTS.items():
            run(browser, width, options)
        browser.close()
    print(f"Screenshots: {OUT}")


if __name__ == "__main__":
    main()
