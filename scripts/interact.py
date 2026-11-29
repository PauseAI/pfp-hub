#!/usr/bin/env python3
"""Click through what responds in the prototype (Spec 3), at laptop and phone width, as its four people.

Usage: scripts/interact.py [url]
  url  default: https://simonskade1.github.io/pfp-hub-messaging-prototype, the published site

As Dana: sends, mentions (a member and @channel), edits and deletes, reacts from the picker, replies in a thread and
also sends the reply to the channel, links a message to a task, attaches a file, sets what comes by email, and follows
what was written from Messages to a project's page, a task's discussion and the profile's list and back: all of it is
kept until a reload (components/messages/store.ts). As Tom: the empty Messages, "Ask the PFP team" (Feedback with
Question picked), "Ask a question". As Keisha: @channel and deleting someone's message. As Renee: Feedback and "Reply
in a DM". Then the emails' buttons. It names the world's people and counts its messages (world/index.ts): when the
world changes, so do its lines. Prints PASS or FAIL per check; exit 1 if any fails or the console shows an error.
Needs Python Playwright with Chromium.
"""

import sys

from playwright.sync_api import sync_playwright

URL = (sys.argv[1] if len(sys.argv) > 1 else "https://simonskade1.github.io/pfp-hub-messaging-prototype").rstrip("/")
PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d4948445200000001000000010806000000"
    "1f15c4890000000d49444154789c6360f8cf00000301010018dd8db00000000049454e44ae426082"
)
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

        def visible(test_id):
            return page.locator(f"[data-testid={test_id}]:visible")

        def count():
            c = tid("unread-count")
            return int(c.first.inner_text()) if c.count() else 0

        def message(text):
            return tid("messages").get_by_test_id("message").filter(has_text=text).first

        def menu_of(locator):
            locator.hover()
            locator.get_by_test_id("message-menu").click()
            return tid("menu")

        def write(text, where=None):
            box = (where or page).get_by_test_id("composer-text").first
            box.click()
            box.type(text)
            return box

        def send(where=None):
            (where or page).get_by_test_id("send").first.click()

        def close_thread():
            if phone:
                tid("back").last.click()
            else:
                tid("close-thread").click()

        # --- member: the channel
        page.goto(URL + "/member/messages/", wait_until="networkidle")
        check(f"{width} member: tab count 5", count() == 5, str(count()))
        home_x = tid("home").bounding_box()["x"]
        tid("row-raleigh-rally").click()
        page.wait_for_url("**/member/messages/raleigh-rally/")
        page.wait_for_timeout(300)
        check(f"{width} channel opened, count 4", count() == 4, str(count()))
        below = page.evaluate("(() => { const m = document.querySelector('[data-testid=messages]'); return m.scrollHeight - m.scrollTop - m.clientHeight })()")
        check(f"{width} the channel opens at its newest message", below < 2, str(below))
        check(f"{width} no announcements, no report anywhere", "Announcement" not in page.content() and "Report" not in tid("messages").inner_text())
        # Reply on every message: always on a phone, on a laptop once the pointer is on it
        marcus = message("hey all, Grace sent me this")
        bar = marcus.get_by_test_id("message-actions")
        opacity = lambda: float(bar.evaluate("e => getComputedStyle(e).opacity"))
        if phone:
            check(f"{width} Reply stands on the message without a menu", marcus.get_by_test_id("reply").is_visible() and opacity() == 1)
        else:
            page.mouse.move(0, 0)
            hidden = opacity()
            marcus.hover()
            page.wait_for_timeout(200)
            check(f"{width} Reply shows on the message under the pointer", hidden == 0 and opacity() == 1, f"{hidden} {opacity()}")
        check(f"{width} Reply on every message of the channel", tid("messages").get_by_test_id("reply").count() == tid("messages").get_by_test_id("message").count())
        # a reply sent to the channel too stands there, naming its thread
        also = message("Ordered, pickup Dec 9")
        check(f"{width} a reply also sent to the channel names its thread", "replied to a thread: Order signs and a banner" in also.inner_text().replace("\n", " "))
        # mention, @channel, edit, delete
        box = write("first test message for @Mar")
        if phone:
            page.locator("[data-testid=composer] ul button").first.click()
        else:
            box.press("Enter")  # picks the mention
        check(f"{width} mention picked", "@Marcus" in box.input_value(), box.input_value())
        box.type("and @ch")
        offered = page.locator("[data-testid=composer] ul button").first
        check(f"{width} @channel offered first", "channel" in offered.inner_text(), offered.inner_text())
        offered.click()
        check(f"{width} @channel picked", box.input_value().endswith("@channel "), box.input_value())
        send()
        mine = tid("messages").get_by_test_id("message").last
        check(f"{width} sent message appears with @channel", "first test message" in mine.inner_text() and mine.get_by_test_id("at-channel").count() == 1)
        menu = menu_of(mine)
        check(f"{width} own menu: reactions, Edit, Delete; no Report, no Message", menu.get_by_text("Edit").count() == 1 and menu.get_by_text("Delete").count() == 1 and "Report" not in menu.inner_text() and "Message " not in menu.inner_text(), menu.inner_text())
        menu.get_by_text("Edit").click()
        edit = tid("messages").locator("textarea").first
        edit.fill("edited by the test")
        tid("messages").get_by_text("Save").click()
        check(f"{width} edited", "edited by the test" in tid("messages").inner_text() and "(edited)" in tid("messages").inner_text())
        menu_of(tid("messages").get_by_test_id("message").last).get_by_text("Delete").click()
        check(f"{width} deleted, toast", tid("toast").count() == 1 and "edited by the test" not in tid("messages").inner_text())
        write("kept message from the test")
        send()
        # reactions from all the standard emoji
        menu = menu_of(marcus)
        check(f"{width} others' menu: Message Marcus; no Report, no Reply in thread", menu.get_by_text("Message Marcus").count() == 1 and "Report" not in menu.inner_text() and "Reply in thread" not in menu.inner_text(), menu.inner_text())
        tid("more-reactions").click()
        tid("emoji-search").fill("taco")
        tid("emoji-picker").get_by_role("button", name="taco").click()
        check(f"{width} a reaction from the picker", "🌮" in marcus.get_by_test_id("reaction").all_inner_texts()[-1] if marcus.get_by_test_id("reaction").count() else False)
        menu_of(marcus).get_by_text("Message Marcus").click()
        page.wait_for_url("**/member/messages/dm/marcus/")
        page.wait_for_timeout(300)
        check(f"{width} Message Marcus opens the DM, which says nothing of who reads it", tid("dm-privacy").count() == 0 and "admins" not in tid("messages").inner_text())
        tid("notify").click()
        check(f"{width} a DM's email setting has one line", tid("notify-menu").locator("fieldset").count() == 1)
        page.keyboard.press("Escape")
        page.go_back()
        page.wait_for_url("**/member/messages/raleigh-rally/")
        check(f"{width} kept message survives moving within Messages", "kept message from the test" in tid("messages").inner_text())
        # Reply opens the thread; a reply also sent to the channel
        marcus.hover()
        marcus.get_by_test_id("reply").click()
        page.wait_for_url("**/member/messages/raleigh-rally/marcus-hi/")
        thread = tid("thread")
        thread.wait_for()
        check(f"{width} Reply opens the thread, with Also send to the channel", "hey all, Grace sent me this" in thread.inner_text() and "Raleigh rally, Dec 13" in visible("composer").last.inner_text())
        tbox = page.locator("[data-testid=composer-text][placeholder=Reply]")
        tbox.click()
        tbox.type("happy to help with the vests")
        composer = tbox.locator("xpath=ancestor::div[@data-testid='composer']")
        composer.get_by_test_id("also-send").check()
        composer.get_by_test_id("send").click()
        check(f"{width} the reply is in the thread, also sent", "happy to help with the vests" in thread.inner_text() and thread.get_by_test_id("also-sent").count() == 1)
        close_thread()
        page.wait_for_url("**/member/messages/raleigh-rally/")
        last = tid("messages").get_by_test_id("message").last
        check(f"{width} ... and stands in the channel, naming its thread", "happy to help with the vests" in last.inner_text() and last.get_by_test_id("replied-to").count() == 1)
        check(f"{width} Marcus's message: 1 reply", "1 reply" in marcus.get_by_test_id("replies").inner_text())
        # the signs thread
        signs = message("Quote from Capital Print")
        check(f"{width} a file and an image in the signs thread", signs.get_by_test_id("attachment-file").count() == 1)
        signs.get_by_test_id("replies").click()
        page.wait_for_url("**/member/messages/raleigh-rally/signs/")
        check(f"{width} thread: 5 replies, the New line, the image", "5 replies" in tid("thread").inner_text() and tid("thread").get_by_test_id("new-line").count() == 1 and tid("thread").get_by_test_id("attachment-image").count() == 1)
        check(f"{width} count 3 after reading the thread", count() == 3, str(count()))
        close_thread()
        page.wait_for_url("**/member/messages/raleigh-rally/")
        # link to a task: one without a thread, one with
        visible("composer-plus").first.click()
        tid("link-task").click()
        tid("composer-menu").get_by_text("Find a second speaker").click()
        check(f"{width} linked task shows in the box", "Find a second speaker" in tid("linked-task").inner_text())
        write("Has anyone asked the pastor at Pullen?")
        send()
        check(f"{width} linked to a task without a thread: starts it", "Find a second speaker" in tid("messages").get_by_test_id("task-head").last.inner_text())
        visible("composer-plus").first.click()
        tid("link-task").click()
        tid("composer-menu").get_by_text("Order signs and a banner").click()
        write("Staples confirmed the pickup")
        send()
        last = tid("messages").get_by_test_id("message").last
        check(f"{width} linked to a task with a thread: a reply there, sent to the channel", "Order signs and a banner" in last.get_by_test_id("replied-to").inner_text())
        # attach a file
        visible("composer-plus").first.click()
        with page.expect_file_chooser() as chooser:
            tid("attach").click()
        chooser.value.set_files(files=[{"name": "banner-draft.png", "mimeType": "image/png", "buffer": PNG}])
        check(f"{width} the file shows in the box", "banner-draft.png" in tid("attached").inner_text())
        send()
        check(f"{width} an image attached in the browser", tid("messages").get_by_test_id("message").last.get_by_test_id("attachment-image").count() == 1)
        # email setting: two lines
        tid("notify").click()
        nm = tid("notify-menu")
        check(f"{width} a channel's email setting has two lines of three", nm.locator("fieldset").count() == 2 and nm.locator("input[type=radio]").count() == 6)
        tid("notify-rest").get_by_text("Within 10 minutes").click()
        page.mouse.click(5, 300)
        # to the pages around: Projects tab (client-side navigation)
        tid("tab-projects").click()
        page.wait_for_url("**/member/projects/")
        check(f"{width} Projects: count stays 3", count() == 3, str(count()))
        check(f"{width} the top bar stands where it stood on Messages", tid("home").bounding_box()["x"] == home_x, str(tid("home").bounding_box()["x"]))
        check(f"{width} Projects: two cards, no Get started", tid("yours").locator("article").count() == 2 and "Get started" not in page.content())
        tid("card-raleigh-rally").locator("h3 a").click()
        page.wait_for_url("**/member/projects/raleigh-rally/")
        check(f"{width} project page: Open channel, none of its messages", tid("open-channel").count() == 1 and tid("channel-message").count() == 0 and "kept message from the test" not in page.content())
        counts = tid("task-count")
        check(f"{width} task counts: 7, 3, 4, 1", [c.inner_text().split()[0] for c in counts.all()] == ["7", "3", "4", "1"], str([c.inner_text() for c in counts.all()]))
        # task page: discussion
        tid("tasks").get_by_text("Order signs and a banner").click()
        page.wait_for_url("**/member/projects/raleigh-rally/tasks/signs/")
        toggle = tid("discussion-toggle")
        check(f"{width} task: Discussion (7), closed", "Discussion (7)" in toggle.inner_text() and tid("discussion").get_by_test_id("message").count() == 0, toggle.inner_text())
        toggle.click()
        disc = tid("discussion")
        check(f"{width} discussion opened: 7 messages incl. the linked one, no task head", disc.get_by_test_id("message").count() == 7 and "Staples confirmed the pickup" in disc.inner_text() and disc.get_by_test_id("task-head").count() == 0, str(disc.get_by_test_id("message").count()))
        write("written on the task's page", disc)
        disc.get_by_test_id("also-send").check()
        send(disc)
        check(f"{width} discussion: Discussion (8), the reply also sent", "Discussion (8)" in toggle.inner_text() and disc.get_by_test_id("also-sent").count() == 3, toggle.inner_text())
        tid("open-thread").click()
        page.wait_for_url("**/member/messages/raleigh-rally/signs/")
        check(f"{width} the channel's thread has what was written on the task's page", "written on the task's page" in tid("thread").inner_text())
        page.goto(URL + "/member/projects/raleigh-rally/", wait_until="networkidle")
        tid("open-channel").click()
        page.wait_for_url("**/member/messages/raleigh-rally/")
        check(f"{width} Open channel opens it", tid("messages").is_visible())
        # a reload forgets; the profile lists the settings
        page.goto(URL + "/member/messages/raleigh-rally/", wait_until="networkidle")
        check(f"{width} a reload forgets what was sent", "kept message from the test" not in tid("messages").inner_text())
        tid("me").click()
        page.wait_for_url("**/member/me/")
        rows = tid("notify-row")
        vals = [[s.input_value() for s in r.locator("select").all()] for r in rows.all()]
        expected = [["soon", "daily"], ["soon", "daily"], ["soon", "never"], ["soon"], ["soon"], ["soon"]]
        check(f"{width} profile lists every setting: 3 channels, 3 DMs", vals == expected, str(vals))
        rows.nth(1).get_by_test_id("notify-select-rest").select_option("never")
        tid("tab-messages").click()
        page.wait_for_url("**/member/messages/")
        tid("row-raleigh-rally").click()
        tid("notify").click()
        check(f"{width} the header has the profile's choice", tid("notify-rest").locator("input").nth(2).is_checked())
        # people
        page.goto(URL + "/member/people/", wait_until="networkidle")
        check(f"{width} People: 13 rows with Message", tid("person").count() == 13 and tid("message-person").count() == 13)
        page.goto(URL + "/member/people/keisha/", wait_until="networkidle")
        tid("message-person").click()
        page.wait_for_url("**/member/messages/dm/keisha/")
        check(f"{width} profile's Message opens the DM, with no card", tid("question-card").count() == 0)
        # the national project's channel is a channel like any other
        page.goto(URL + "/member/messages/call-your-senators/", wait_until="networkidle")
        check(f"{width} the national project's channel: a box to write in, Reply", tid("composer").count() == 1 and tid("reply").count() >= 2)
        # state switch keeps the page
        page.goto(URL + "/member/projects/raleigh-rally/tasks/signs/", wait_until="networkidle")
        tid("state-new").click()
        page.wait_for_url("**/new/projects/raleigh-rally/tasks/signs/")
        check(f"{width} non-member's task page: no discussion", tid("discussion").count() == 0)

        # --- new
        page.goto(URL + "/new/messages/", wait_until="networkidle")
        empty = visible("empty")
        check(f"{width} new: empty Messages, links to projects and teams", empty.locator("a[href*='/new/projects/']").count() >= 1 and empty.locator("a[href*='/new/teams/']").count() >= 1)
        visible("ask-pfp-team").first.click()
        form = tid("feedback")
        form.wait_for()
        check(f"{width} Ask the PFP team opens Feedback with Question picked", form.is_visible() and tid("feedback-question").is_checked() and tid("feedback-report").count() == 1)
        tid("feedback-text").fill("What should I do first?")
        tid("feedback-send").click()
        check(f"{width} feedback sent: the answer comes in Messages", "Messages" in tid("feedback-sent").inner_text())
        page.keyboard.press("Escape")
        page.goto(URL + "/new/projects/raleigh-rally/", wait_until="networkidle")
        tid("feedback-button").click()
        check(f"{width} Feedback on a page: nothing picked, four kinds", tid("feedback").is_visible() and tid("feedback-kinds").locator("input:checked").count() == 0 and tid("feedback-kinds").locator("input").count() == 4)
        page.keyboard.press("Escape")
        check(f"{width} new: no channel, no counts, Ask a question", tid("open-channel").count() == 0 and tid("task-count").count() == 0 and tid("ask").count() == 1)
        tid("ask").click()
        page.wait_for_url("**/new/messages/dm/keisha/raleigh-rally/")
        check(f"{width} ask: card before sending", tid("question-card").count() == 1 and "Raleigh rally, Dec 13" in tid("question-card").inner_text())
        write("Is there parking near the square?")
        send()
        m = tid("messages").get_by_test_id("message")
        check(f"{width} ask: the message carries the card", m.count() == 1 and m.get_by_test_id("question-card").count() == 1 and tid("question-card").count() == 1)
        write("And is it ok to come late?")
        send()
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

        # --- lead
        page.goto(URL + "/lead/messages/raleigh-rally/", wait_until="networkidle")
        check(f"{width} lead: no announcement box", tid("announce").count() == 0)
        write("@channel bring water on Sunday")
        page.keyboard.press("Escape")
        send()
        check(f"{width} lead: @channel message", tid("messages").get_by_test_id("message").last.get_by_test_id("at-channel").count() == 1)
        menu_of(message("hey all, Grace sent me this")).get_by_text("Delete").click()
        check(f"{width} lead deletes Marcus's message", "hey all, Grace sent me this" not in tid("messages").inner_text())
        page.goto(URL + "/lead/messages/dm/jamal/", wait_until="networkidle")
        tid("question-card").locator("a").click()
        page.wait_for_url("**/lead/projects/raleigh-rally/")
        check(f"{width} lead's project page: Open channel", tid("open-channel").count() == 1)

        # --- admin
        page.goto(URL + "/admin/projects/", wait_until="networkidle")
        check(f"{width} admin: Feedback beside Projects, 2 open", tid("feedback-link").count() == 1 and "2" in tid("feedback-link").inner_text())
        tid("feedback-link").click()
        page.wait_for_url("**/admin/feedback/")
        items = tid("open-feedback").get_by_test_id("feedback-item")
        check(f"{width} admin: 2 open, newest first: Tom's question, then a report", items.count() == 2 and "Tom Becker" in items.first.inner_text() and "Report someone" in items.nth(1).inner_text())
        items.first.get_by_test_id("reply-in-dm").click()
        page.wait_for_url("**/admin/messages/dm/tom/f-tom/")
        check(f"{width} Reply in a DM: the card quotes the feedback", "free most weekdays" in tid("feedback-card").inner_text())
        write("Hi Tom! Grace runs the Raleigh group, and Tuesdays they flyer near NC State.")
        send()
        m = tid("messages").get_by_test_id("message")
        check(f"{width} the reply carries the card", m.count() == 1 and m.get_by_test_id("feedback-card").count() == 1)
        page.goto(URL + "/admin/messages/dm/dana/", wait_until="networkidle")
        check(f"{width} admin: the DM with Dana began with her feedback", tid("messages").get_by_test_id("message").first.get_by_test_id("feedback-card").count() == 1)
        page.goto(URL + "/admin/messages/call-your-senators/", wait_until="networkidle")
        check(f"{width} admin may delete in her channel", "Delete" in menu_of(message("New version of the script")).inner_text())

        # --- emails
        page.goto(URL + "/member/emails/unread/", wait_until="networkidle")
        check(f"{width} email: two items", tid("email-item").count() == 2)
        tid("email-button").first.click()
        page.wait_for_url("**/member/messages/raleigh-rally/signs/")
        page.goto(URL + "/member/emails/digest/", wait_until="networkidle")
        check(f"{width} the morning's email: two channels", tid("email-channel").count() == 2)
        tid("email-settings").click()
        page.wait_for_url("**/member/me/**")
        check(f"{width} email's settings link opens the profile's list", tid("notify-list").count() == 1)
        page.goto(URL + "/lead/emails/unread/", wait_until="networkidle")
        check(f"{width} lead's email: Jamal's question", tid("email-item").count() == 1 and "asked about" in tid("email-item").inner_text())
        check(f"{width} no console errors", not errors, str(errors[:5]))
        browser.close()


run("desktop", dict(viewport={"width": 1280, "height": 800}))
run("phone", dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True))
print(f"{len(fails)} failed")
sys.exit(1 if fails else 0)
