#!/usr/bin/env python3
"""Click through what responds in the prototype (Spec 3), at laptop and phone width, as its three people.

Usage: scripts/interact.py [url]
  url  default: https://simonskade1.github.io/pfp-hub-messaging-prototype, the published site

Sends, mentions, edits and deletes messages, opens and closes a thread, changes the email setting, and follows what
was written from Messages to a project's page, a task's discussion and the profile's list and back: all of it is kept
until a reload (components/messages/store.ts). Then "Ask a question", "Message", Get started's step, the lead's
announcement and the emails' buttons. It names the world's people and counts its messages (world/index.ts): when the
world changes, so do its lines. Prints PASS or FAIL per check; exit 1 if any fails or the console shows an error.
Needs Python Playwright with Chromium.
"""

import sys

from playwright.sync_api import sync_playwright

URL = (sys.argv[1] if len(sys.argv) > 1 else "https://simonskade1.github.io/pfp-hub-messaging-prototype").rstrip("/")
fails = []

def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra and not cond else ""))
    if not cond:
        fails.append(name)

def run(width, options):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(**options)
        page = ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        tid = page.get_by_test_id
        phone = width == "phone"

        def count():
            c = tid("unread-count")
            return int(c.first.inner_text()) if c.count() else 0

        # --- member
        page.goto(URL + "/member/messages/", wait_until="networkidle")
        check(f"{width} member: tab count 5", count() == 5, str(count()))
        home_x = tid("home").bounding_box()["x"]
        tid("row-raleigh-rally").click()
        page.wait_for_url("**/member/messages/raleigh-rally/")
        page.wait_for_timeout(300)
        check(f"{width} channel opened, count 4", count() == 4, str(count()))
        below = page.evaluate("(() => { const m = document.querySelector('[data-testid=messages]'); return m.scrollHeight - m.scrollTop - m.clientHeight })()")
        check(f"{width} the channel opens at its newest message, below the New line", below < 2, str(below))
        box = tid("composer-text").first
        box.click()
        box.type("first test message for @Mar")
        if phone:
            page.locator("[data-testid=composer] ul button").first.click()
        else:
            box.press("Enter")  # picks the mention
        check(f"{width} mention picked", "@Marcus" in box.input_value(), box.input_value())
        tid("send").first.click()
        msgs = tid("messages").get_by_test_id("message")
        check(f"{width} sent message appears", "first test message" in msgs.last.inner_text())
        # edit own
        msgs.last.hover()
        msgs.last.get_by_test_id("message-menu").click()
        menu = tid("menu")
        check(f"{width} own menu has Edit and Delete, no Report, no Message", menu.get_by_text("Edit").count() == 1 and menu.get_by_text("Delete").count() == 1 and menu.get_by_text("Report").count() == 0 and menu.get_by_text("Message ").count() == 0, menu.inner_text())
        menu.get_by_text("Delete").click()
        check(f"{width} deleted, toast", tid("toast").count() == 1 and "first test message" not in tid("messages").inner_text())
        # another message that stays
        box.click(); box.type("kept message from the test"); tid("send").first.click()
        # others' menu: Message Marcus
        other = tid("messages").get_by_test_id("message").filter(has_text="hey all, Grace sent me this")
        other.hover(); other.get_by_test_id("message-menu").click()
        check(f"{width} others' menu: Reply in thread, Message Marcus, Report", all(tid("menu").get_by_text(t).count() == 1 for t in ["Reply in thread", "Message Marcus", "Report"]), tid("menu").inner_text())
        tid("menu").get_by_text("Message Marcus").click()
        page.wait_for_url("**/member/messages/dm/marcus/")
        page.wait_for_timeout(300)
        check(f"{width} Message Marcus opens the DM", tid("dm-privacy").count() == 1)
        page.go_back()
        page.wait_for_url("**/member/messages/raleigh-rally/")
        check(f"{width} kept message survives moving within Messages", "kept message from the test" in tid("messages").inner_text())
        # thread
        signs = tid("messages").get_by_test_id("message").filter(has_text="Quote from Capital Print")
        signs.get_by_test_id("replies").click()
        page.wait_for_url("**/member/messages/raleigh-rally/signs/")
        thread = tid("thread")
        check(f"{width} thread shows 5 replies and New line", "5 replies" in thread.inner_text() and thread.get_by_test_id("new-line").count() == 1)
        check(f"{width} count 3 after reading the thread", count() == 3, str(count()))
        tbox = page.locator("[data-testid=composer-text][placeholder=Reply]")
        tbox.click(); tbox.type("reply from the test in the signs thread")
        tbox.locator("xpath=ancestor::div[@data-testid='composer']").get_by_test_id("send").click()
        check(f"{width} reply appears in thread", "reply from the test in the signs thread" in thread.inner_text() and "6 replies" in thread.inner_text())
        if phone:
            tid("back").last.click()
        else:
            tid("close-thread").click()
        page.wait_for_url("**/member/messages/raleigh-rally/")
        # email setting
        tid("notify").click()
        tid("notify-menu").get_by_text("Everything").click()
        if not phone:
            check(f"{width} header says Everything", "Everything" in tid("notify").inner_text())
        # to the pages around: Projects tab (client-side navigation)
        tid("tab-projects").click()
        page.wait_for_url("**/member/projects/")
        check(f"{width} Projects: count stays 3", count() == 3, str(count()))
        check(f"{width} the top bar stands where it stood on Messages", tid("home").bounding_box()["x"] == home_x, str(tid("home").bounding_box()["x"]))
        check(f"{width} Projects: three cards", tid("yours").locator("article").count() == 3)
        tid("card-raleigh-rally").locator("h3 a").click()
        page.wait_for_url("**/member/projects/raleigh-rally/")
        chan = tid("channel")
        check(f"{width} project page: channel shows 3 messages, the kept one last, nothing new", chan.get_by_test_id("channel-message").count() == 3 and "kept message from the test" in chan.get_by_test_id("channel-message").last.inner_text() and tid("new-pill").count() == 0, chan.inner_text())
        counts = tid("task-count")
        check(f"{width} task counts: 7, 3, 4", [c.inner_text().split()[0] for c in counts.all()] == ["7", "3", "4"], str([c.inner_text() for c in counts.all()]))
        # task page: discussion
        tid("tasks").get_by_text("Order signs and a banner").click()
        page.wait_for_url("**/member/projects/raleigh-rally/tasks/signs/")
        toggle = tid("discussion-toggle")
        check(f"{width} task: Discussion (7), closed", "Discussion (7)" in toggle.inner_text() and tid("discussion").get_by_test_id("message").count() == 0, toggle.inner_text())
        toggle.click()
        disc = tid("discussion")
        check(f"{width} discussion opened: 7 messages incl. the test's reply, no task head", disc.get_by_test_id("message").count() == 7 and "reply from the test in the signs thread" in disc.inner_text() and disc.get_by_test_id("task-head").count() == 0, str(disc.get_by_test_id("message").count()))
        dbox = disc.get_by_test_id("composer-text")
        dbox.click(); dbox.type("written on the task's page"); disc.get_by_test_id("send").click()
        check(f"{width} discussion: Discussion (8)", "Discussion (8)" in toggle.inner_text(), toggle.inner_text())
        tid("open-thread").click()
        page.wait_for_url("**/member/messages/raleigh-rally/signs/")
        check(f"{width} the channel's thread has what was written on the task's page", "written on the task's page" in tid("thread").inner_text())
        # a task without a discussion
        page.goto(URL + "/member/projects/raleigh-rally/tasks/speaker/", wait_until="networkidle")
        tid("discussion-toggle").click()
        dbox = tid("discussion").get_by_test_id("composer-text")
        check(f"{width} empty discussion: Discussion (0), box to start", "Discussion (0)" in tid("discussion-toggle").inner_text() and dbox.get_attribute("placeholder") == "Write about this task")
        dbox.click(); dbox.type("Has anyone asked the pastor at Pullen?"); tid("discussion").get_by_test_id("send").click()
        check(f"{width} first message: Discussion (1)", "Discussion (1)" in tid("discussion-toggle").inner_text())
        tid("open-thread").click()
        page.wait_for_url("**/member/messages/raleigh-rally/")
        chanmsgs = tid("messages")
        check(f"{width} channel: the new discussion is headed by its task", "Find a second speaker" in chanmsgs.get_by_test_id("task-head").last.inner_text() and "Has anyone asked the pastor" in chanmsgs.inner_text())
        # profile: the setting
        page.goto(URL + "/member/messages/raleigh-rally/", wait_until="networkidle")
        check(f"{width} a reload forgets what was sent", "kept message from the test" not in tid("messages").inner_text())
        tid("notify").click(); tid("notify-menu").get_by_text("Announcements only").click()
        tid("me").click()
        page.wait_for_url("**/member/me/")
        rows = tid("notify-row")
        vals = [r.locator("select").input_value() for r in rows.all()]
        check(f"{width} profile lists the settings, the changed one too", vals == ["mentions", "announcements", "announcements"], str(vals))
        rows.nth(0).locator("select").select_option("all")
        tid("tab-messages").click()
        page.wait_for_url("**/member/messages/")
        tid("row-raleigh").click()
        if not phone:
            check(f"{width} the header has the profile's choice", "Everything" in tid("notify").inner_text(), tid("notify").inner_text())
        # people
        page.goto(URL + "/member/people/", wait_until="networkidle")
        check(f"{width} People: 13 rows with Message", tid("person").count() == 13 and tid("message-person").count() == 13)
        tid("person").first.get_by_test_id("message-person").click()
        page.wait_for_url("**/member/messages/dm/grace/")
        page.goto(URL + "/member/people/keisha/", wait_until="networkidle")
        tid("message-person").click()
        page.wait_for_url("**/member/messages/dm/keisha/")
        check(f"{width} profile's Message opens the DM, with no card", tid("question-card").count() == 0)
        # announcements only: a thread is the way to answer
        page.goto(URL + "/member/messages/call-your-senators/", wait_until="networkidle")
        check(f"{width} announcements only: no box, Reply in thread below the unanswered", tid("composer").count() == 0 and tid("reply").count() == 1)
        tid("reply").click()
        page.wait_for_url("**/member/messages/call-your-senators/script/")
        tid("thread").wait_for()
        check(f"{width} Reply in thread opens the thread, with its box", tid("thread").is_visible() and page.locator("[data-testid=composer-text][placeholder=Reply]").is_visible())
        # state switch keeps the page
        page.goto(URL + "/member/projects/raleigh-rally/tasks/signs/", wait_until="networkidle")
        tid("state-new").click()
        page.wait_for_url("**/new/projects/raleigh-rally/tasks/signs/")
        check(f"{width} non-member's task page: no discussion", tid("discussion").count() == 0)

        # --- new
        page.goto(URL + "/new/messages/", wait_until="networkidle")
        check(f"{width} new: empty Messages, links to projects and teams", tid("empty").locator("a[href*='/new/projects/']").count() >= 1 and tid("empty").locator("a[href*='/new/teams/']").count() >= 1)
        page.goto(URL + "/new/projects/raleigh-rally/", wait_until="networkidle")
        check(f"{width} new: no channel, no counts, Ask a question", tid("channel").count() == 0 and tid("task-count").count() == 0 and tid("ask").count() == 1)
        tid("ask").click()
        page.wait_for_url("**/new/messages/dm/keisha/raleigh-rally/")
        check(f"{width} ask: card before sending", tid("question-card").count() == 1 and "Raleigh rally, Dec 13" in tid("question-card").inner_text())
        qbox = tid("composer-text"); qbox.click(); qbox.type("Is there parking near the square?"); tid("send").click()
        m = tid("messages").get_by_test_id("message")
        check(f"{width} ask: the message carries the card", m.count() == 1 and m.get_by_test_id("question-card").count() == 1 and tid("question-card").count() == 1)
        qbox.click(); qbox.type("And is it ok to come late?"); tid("send").click()
        check(f"{width} ask: a second message has no card", tid("question-card").count() == 1 and m.count() == 2)
        tid("question-card").locator("a").click()
        page.wait_for_url("**/new/projects/raleigh-rally/")
        tid("tab-messages").click()
        page.wait_for_url("**/new/messages/")
        listed = tid("conversation-list")
        check(f"{width} new, after asking: still what gets a channel, and the DM", listed.get_by_test_id("empty").is_visible() and listed.get_by_test_id("row-dm-keisha").is_visible())
        page.goto(URL + "/new/teams/", wait_until="networkidle")
        tid("nearby-team").click()
        page.wait_for_url("**/new/teams/raleigh/")
        tid("ask").click()
        page.wait_for_url("**/new/messages/dm/grace/raleigh/")
        check(f"{width} ask about the team: its card", "People for a Pause Raleigh" in tid("question-card").inner_text())
        page.goto(URL + "/new/projects/get-started/", wait_until="networkidle")
        tid("ask-step").click()
        page.wait_for_url("**/new/projects/get-started/5/")
        tid("step-action").click()
        page.wait_for_url("**/new/messages/dm/renee/")
        check(f"{width} Get started's step opens the DM with the PFP team", "PFP team" in tid("messages").inner_text())

        # --- lead
        page.goto(URL + "/lead/messages/raleigh-rally/", wait_until="networkidle")
        tid("announce").check()
        lb = tid("composer-text").first; lb.click(); lb.type("Bring water on Sunday."); tid("send").first.click()
        check(f"{width} lead: announcement appears", "Bring water on Sunday." in tid("announcement").last.inner_text())
        other = tid("messages").get_by_test_id("message").filter(has_text="hey all, Grace sent me this")
        other.hover(); other.get_by_test_id("message-menu").click()
        tid("menu").get_by_text("Delete").click()
        check(f"{width} lead deletes Marcus's message", "hey all, Grace sent me this" not in tid("messages").inner_text())
        page.goto(URL + "/lead/messages/dm/jamal/", wait_until="networkidle")
        tid("question-card").locator("a").click()
        page.wait_for_url("**/lead/projects/raleigh-rally/")
        check(f"{width} lead's project page has the channel", tid("channel").count() == 1)
        # emails
        page.goto(URL + "/member/emails/unread/", wait_until="networkidle")
        check(f"{width} email: two items", tid("email-item").count() == 2)
        tid("email-button").first.click()
        page.wait_for_url("**/member/messages/raleigh-rally/signs/")
        page.goto(URL + "/lead/emails/digest/", wait_until="networkidle")
        tid("email-settings").click()
        page.wait_for_url("**/lead/me/**")
        check(f"{width} email's settings link opens the profile's list", tid("notify-list").count() == 1)
        check(f"{width} no console errors", not errors, str(errors[:5]))
        browser.close()

run("desktop", dict(viewport={"width": 1280, "height": 800}))
run("phone", dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True))
print(f"{len(fails)} failed")
sys.exit(1 if fails else 0)
