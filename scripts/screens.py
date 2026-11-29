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


def message_with(page, text):
    return page.get_by_test_id("messages").get_by_test_id("message").filter(has_text=text)


def hover(text):
    """Points at the message that holds `text`: on a laptop its bar of actions shows."""
    return lambda page: message_with(page, text).hover()


def menu_of(text):
    """Opens the menu of the message that holds `text`."""

    def do(page):
        message = message_with(page, text)
        message.hover()
        message.get_by_test_id("message-menu").click()

    return do


def picker_of(text):
    """Opens the picker of all reactions from the menu of the message that holds `text`."""

    def do(page):
        menu_of(text)(page)
        page.get_by_test_id("more-reactions").click()
        page.get_by_test_id("emoji-picker").locator("button[title]").nth(40).wait_for()

    return do


def link_task(page):
    page.get_by_test_id("composer-plus").first.click()
    page.get_by_test_id("link-task").click()


def type_at(page):
    page.get_by_test_id("composer-text").first.click()
    page.get_by_test_id("composer-text").first.type("@")


def click(test_id):
    return lambda page: page.locator(f"[data-testid={test_id}]:visible").first.click()


# name, address, what to do before the shot
SCREENS = [
    ("01 list", "member/messages", None),
    ("02 channel", "member/messages/raleigh-rally", hover("hey all, Grace sent me this")),
    ("03 thread of a task", "member/messages/raleigh-rally/signs", None),
    ("04 threads", "member/messages/threads", None),
    ("05 message menu", "member/messages/raleigh-rally", menu_of("hey all, Grace sent me this")),
    ("06 reaction picker", "member/messages/raleigh-rally", picker_of("hey all, Grace sent me this")),
    ("07 link to a task", "member/messages/raleigh-rally", link_task),
    ("08 email setting", "member/messages/raleigh-rally", click("notify")),
    ("09 DM", "member/messages/dm/priya", None),
    ("10 lead, @channel", "lead/messages/raleigh-rally", type_at),
    ("11 lead, question from a non-member", "lead/messages/dm/jamal", None),
    ("12 lead, delete any message", "lead/messages/raleigh-rally", menu_of("hey all, Grace sent me this")),
    ("13 new member, empty", "new/messages", None),
    ("14 new member, Ask the PFP team", "new/messages", click("ask-pfp-team")),
    ("15 new member, asking about the rally", "new/messages/dm/keisha/raleigh-rally", None),
    ("16 project, member", "member/projects/raleigh-rally", None),
    ("17 project, not a member", "new/projects/raleigh-rally", None),
    ("18 team, member", "member/teams/raleigh", None),
    ("19 team, not a member", "new/teams/raleigh", None),
    ("20 task", "member/projects/raleigh-rally/tasks/signs", None),
    ("21 task, discussion open", "member/projects/raleigh-rally/tasks/signs", click("discussion-toggle")),
    ("22 People", "member/people", None),
    ("23 profile", "member/people/keisha", None),
    ("24 own profile, email settings", "member/me", None),
    ("25 admin, feedback", "admin/feedback", None),
    ("26 admin, Reply in a DM", "admin/messages/dm/tom/f-tom", None),
    ("27 admin, DM begun from feedback", "admin/messages/dm/dana", None),
    ("28 email, unread for 10 minutes", "member/emails/unread", None),
    ("29 email, a question", "lead/emails/unread", None),
    ("30 email, the morning's", "member/emails/digest", None),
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
