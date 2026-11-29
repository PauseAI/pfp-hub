#!/usr/bin/env python3
"""The screenshots of the vault's note "messaging prototype, screens": the main screens at laptop and phone width.

Usage: scripts/screens.py [url] [out_dir]
  url      default: https://simonskade1.github.io/pfp-hub-messaging-prototype, the published site
  out_dir  default: /tmp/pfp-hub-messaging-prototype-screens ("NN name, laptop.png" and "NN name, phone.png")

Each screen is a page of a state, some after a click or two (SCREENS). Messages fills the window, so its screens are
the window; any other page is shot whole, in a window as tall as the page (a phone's full-page screenshot leaves out
the three dots of a message's menu). Needs Python Playwright with Chromium.
"""

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = (sys.argv[1] if len(sys.argv) > 1 else "https://simonskade1.github.io/pfp-hub-messaging-prototype").rstrip("/")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/pfp-hub-messaging-prototype-screens")
VIEWPORTS = {
    "laptop": dict(viewport={"width": 1280, "height": 800}),
    "phone": dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True),
}


def menu_of(text):
    """Opens the menu of the message that holds `text`."""

    def do(page):
        message = page.get_by_test_id("messages").get_by_test_id("message").filter(has_text=text)
        message.hover()
        message.get_by_test_id("message-menu").click()

    return do


def click(test_id):
    return lambda page: page.get_by_test_id(test_id).first.click()


# name, address, what to do before the shot
SCREENS = [
    ("01 list", "member/messages", None),
    ("02 channel", "member/messages/raleigh-rally", None),
    ("03 thread of a task", "member/messages/raleigh-rally/signs", None),
    ("04 threads", "member/messages/threads", None),
    ("05 message menu", "member/messages/raleigh-rally", menu_of("hey all, Grace sent me this")),
    ("06 email setting", "member/messages/raleigh-rally", click("notify")),
    ("07 announcements-only channel", "member/messages/call-your-senators", None),
    ("08 DM", "member/messages/dm/priya", None),
    ("09 lead, channel with announcement box", "lead/messages/raleigh-rally", None),
    ("10 lead, question from a non-member", "lead/messages/dm/jamal", None),
    ("11 lead, delete any message", "lead/messages/raleigh-rally", menu_of("hey all, Grace sent me this")),
    ("12 new member, empty", "new/messages", None),
    ("13 new member, asking about the rally", "new/messages/dm/keisha/raleigh-rally", None),
    ("14 project, member", "member/projects/raleigh-rally", None),
    ("15 project, not a member", "new/projects/raleigh-rally", None),
    ("16 team, member", "member/teams/raleigh", None),
    ("17 team, not a member", "new/teams/raleigh", None),
    ("18 task", "member/projects/raleigh-rally/tasks/signs", None),
    ("19 task, discussion open", "member/projects/raleigh-rally/tasks/signs", click("discussion-toggle")),
    ("20 People", "member/people", None),
    ("21 profile", "member/people/keisha", None),
    ("22 own profile, email settings", "member/me", None),
    ("23 Get started", "new/projects/get-started", None),
    ("24 Get started, Ask the PFP team", "new/projects/get-started/5", None),
    ("25 email, unread for 10 minutes", "member/emails/unread", None),
    ("26 email, a question", "lead/emails/unread", None),
    ("27 email, daily digest", "lead/emails/digest", None),
]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        for width, options in VIEWPORTS.items():
            page = browser.new_context(**options).new_page()
            for name, address, before in SCREENS:
                page.goto(f"{URL}/{address}/", wait_until="networkidle")
                page.evaluate("document.fonts.ready")
                page.mouse.move(0, 0)
                if before:
                    before(page)
                else:
                    page.evaluate("document.activeElement?.blur()")
                page.wait_for_timeout(250)
                size = options["viewport"]
                if "/messages" not in address:
                    # The page as tall as what it holds, not stretched to the window that is about to grow.
                    page.add_style_tag(content=".min-h-dvh { min-height: 0 !important }")
                    height = page.evaluate("document.documentElement.scrollHeight")
                    page.set_viewport_size({"width": size["width"], "height": max(height, size["height"])})
                    page.wait_for_timeout(100)
                page.screenshot(path=OUT / f"{name}, {width}.png")
                page.set_viewport_size(size)
            page.context.close()
        browser.close()
    print(f"{len(SCREENS)} screens at {len(VIEWPORTS)} widths in {OUT}")


if __name__ == "__main__":
    main()
