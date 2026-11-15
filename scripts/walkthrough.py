#!/usr/bin/env python3
"""Walk through the hub in a browser as each of the seed's people, at desktop and phone width, and screenshot every
page in every state.

Usage: scripts/walkthrough.py [url] [out_dir]
  url      default: http://localhost:3000, the local stack (`npm run dev`)
  out_dir  default: /tmp/pfp-hub-walkthrough (screenshots desktop-NN-name.png, phone-NN-name.png)

Run it from the repository's root, with the local stack up. It seeds the local database anew before each width
(`npm run seed`: never point it at anything else) and signs in with links from `npm run sign-in-link`.
Fails (exit 1) on a missing element, a console error or a page error. Needs Python Playwright with Chromium.
Then scripts/color_balance.py [out_dir] measures red and blue per screenful (Spec 27).
"""

import re
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import quote
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright

URL = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000").rstrip("/")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/pfp-hub-walkthrough")
VIEWPORTS = {
    "desktop": dict(viewport={"width": 1440, "height": 900}),
    "phone": dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True),
}
MILES = re.compile(r"\d mi from you")
TODAY = datetime.now(ZoneInfo("America/Los_Angeles")).date()  # the hub's day (lib/days.ts), from which the seed's days count


def day(offset):
    """The seed's day `offset` days from today, as a date field holds it."""
    return (TODAY + timedelta(offset)).isoformat()


def label(offset):
    """And as the pages name it: "Nov 12"."""
    d = TODAY + timedelta(offset)
    return f"{d:%b} {d.day}"


def event_label(offset):
    """An event's day as the pages name it: "Thu, Dec 3"."""
    d = TODAY + timedelta(offset)
    return f"{d:%a}, {d:%b} {d.day}"


def npm(*args):
    return subprocess.run(["npm", "run", "-s", *args], capture_output=True, text=True, check=True).stdout.strip()


class Walk:
    """One person's browser at one width."""

    def __init__(self, browser, width, options, shots, errors):
        self.width = width
        self.context = browser.new_context(**options)
        self.page = self.context.new_page()
        self.shots = shots
        self.lost = False  # while an address is opened that has to answer 404
        self.page.on("console", lambda msg: errors.append(f"console: {msg.text}") if self.is_error(msg) else None)
        self.page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))

    def is_error(self, msg):
        return msg.type == "error" and not (self.lost and "status of 404" in msg.text)

    def tid(self, test_id):
        return self.page.get_by_test_id(test_id)

    def goto(self, path):
        self.page.goto(URL + path)

    def sign_in(self, who, shot=False, next=None):
        """With `next`, by a link that was sent for from the sign-in page a signed-out visitor of `next` met."""
        link = npm("sign-in-link", "--", f"{who}@seed.example")
        self.goto(link[link.index("/sign-in/link") :] + (f"&next={quote(next, safe='')}" if next else ""))
        expect(self.page.get_by_text(f"{who}@seed.example")).to_be_visible()
        if shot:
            self.shot("sign-in-link")
        self.page.get_by_role("button", name="Sign in").click()
        expect(self.tid("me")).to_be_visible()
        if next:
            expect(self.page).to_have_url(URL + next)

    def home(self):
        self.tid("home").click()
        expect(self.tid("yours")).to_be_visible()

    def open_card(self, slug):
        self.tid(f"card-{slug}").locator("h3 a").click()
        expect(self.tid("page-head")).to_be_visible()

    def shot(self, label):
        self.shots[0] += 1
        # Every page links the privacy page at its foot.
        expect(self.tid("footer-privacy")).to_have_attribute("href", "https://peopleforapause.org/privacy/")
        # No field keeps the focus: its blue frame is no part of the page's colors.
        self.page.evaluate("document.activeElement?.blur(); window.scrollTo(0, 0)")
        self.page.wait_for_timeout(200)
        self.page.screenshot(path=OUT / f"{self.width}-{self.shots[0]:02d}-{label}.png", full_page=True)

    def cards(self, section=None):
        scope = self.tid(section) if section else self.page
        return scope.locator("[data-testid^=card-]").evaluate_all("cards => cards.map((card) => card.dataset.testid)")

    def close(self):
        self.context.close()


def newcomer(w):
    """Onboarding, then everything a volunteer who is in nothing can see and do."""
    page, tid = w.page, w.tid

    # Onboarding (Spec 6): the first visit goes there, every page sends there; all four questions are required.
    w.sign_in("new", shot=True)
    expect(tid("onboarding-form")).to_be_visible()
    w.goto("/groups")
    expect(tid("onboarding-form")).to_be_visible()
    tid("onboarding-next").click()
    expect(tid("onboarding-form")).to_be_visible()  # the browser keeps you here until all are filled in
    expect(tid("onboarding-form").locator("label, legend")).to_have_text([
        "Tell us about yourself",
        "Why do you care about AI risk?",
        "What kind of work might you want to do?",
        re.compile(r"^How many hours a week"),
        *[re.compile(r"hour")] * 5,
    ])
    for field in ("about", "why", "work"):
        expect(tid(field)).to_have_attribute("required", "")
    expect(tid("work-note")).to_contain_text("social media, local organizing")
    tid("about").fill("I'm a nurse in Ann Arbor and a mom of two.")
    tid("why").fill("AI companies are racing to build superintelligence, and nobody is stopping them.")
    tid("work").fill("Local organizing, and anything with people.")
    tid("hours").get_by_text("2–5 hours").click()
    expect(tid("privacy")).to_have_attribute("href", "https://peopleforapause.org/privacy/")
    w.shot("onboarding")
    tid("onboarding-next").click()
    expect(page).to_have_url(re.compile(r"/groups$"))  # the answers open the page that was asked for
    w.home()

    # Main page (Spec 7–10): in Getting started without a click, its next step an event; one group within 50 miles;
    # the stream without application is the last stream.
    expect(tid("yours").locator("h2")).to_have_text("Your current activities")
    assert w.cards("yours") == ["card-getting-started"], w.cards("yours")
    expect(tid("card-getting-started")).to_contain_text("Start here")
    expect(tid("card-getting-started")).to_contain_text("Up next: RSVP for the next onboarding call")
    expect(tid("card-getting-started").locator("p svg")).to_have_count(2)  # the calendars of the event and the next event
    expect(tid("card-getting-started").get_by_test_id("next-event")).to_have_text(f"Next event: {event_label(4)}")
    expect(tid("card-getting-started")).to_contain_text("0 of 4 steps done")
    assert w.cards("join-group") == ["card-detroit-area"], w.cards("join-group")
    expect(tid("card-detroit-area")).to_contain_text("34 mi from you")
    expect(tid("join-group").get_by_test_id("browse-groups")).to_be_visible()
    # The streams open for applications, the nearest day to apply by first (the revamp's Spec 2): not the closed one.
    assert w.cards("join-stream") == ["card-town-halls", "card-op-eds", "card-social-media"], w.cards("join-stream")
    expect(tid("card-town-halls")).to_contain_text(f"{label(7)} – {label(63)}")
    expect(tid("card-town-halls")).to_contain_text(f"Apply by {label(5)}")
    expect(tid("card-social-media")).to_contain_text("No application required")
    # A stream's next event, to whoever is not in it (the revamp's Spec 5); none where there is no event ahead.
    expect(tid("card-op-eds").get_by_test_id("next-event")).to_have_text(f"Next event: {event_label(10)}")
    expect(tid("card-town-halls").get_by_test_id("next-event")).to_have_count(0)
    expect(tid("join-stream").get_by_test_id("browse-streams")).to_be_visible()
    expect(tid("past-link")).to_have_count(0)  # nothing of theirs has ended
    expect(tid("do-more").locator("h2")).to_have_text("Want to do more?")  # a section like the others, its two ways as a list
    expect(tid("do-more").locator("li a")).to_have_text(["Apply to lead a local group", "Check out our volunteer vacancies"])
    expect(page.locator("article button, article form")).to_have_count(0)  # cards have no buttons
    w.shot("main-in-nothing")

    # Your profile, from your initials (Spec 17); editable.
    expect(tid("me")).to_have_text("JM")
    tid("me").click()
    expect(tid("page-head")).to_contain_text("Jordan Miller")
    expect(tid("page-head")).to_contain_text("Michigan")
    expect(tid("page-head")).to_contain_text("2–5 hours a week")
    expect(tid("profile-about")).to_contain_text("nurse in Ann Arbor")
    expect(tid("answer-why")).to_contain_text("Why you care about AI risk")
    expect(tid("answer-why")).to_contain_text("racing to build superintelligence")
    expect(tid("answer-work")).to_contain_text("What you might want to do")
    expect(tid("connect-discord")).to_have_count(0)  # in no stream or local group: no way onto Discord (Spec 23)
    w.shot("profile")
    tid("edit-profile").click()
    expect(tid("profile-form")).to_be_visible()
    page.get_by_label("Name").fill("Jo Miller-Smith")
    page.get_by_label("ZIP code").fill("60605")
    tid("hours").get_by_text("Over 10 hours").click()
    expect(tid("why")).to_have_value("AI companies are racing to build superintelligence, and nobody is stopping them.")
    tid("work").fill("Social media, maybe.")
    expect(tid("privacy")).to_be_visible()
    w.shot("profile-edit")
    tid("save-profile").click()
    expect(tid("page-head")).to_contain_text("Jo Miller-Smith")
    expect(tid("answer-why")).to_be_visible()
    expect(tid("answer-work")).to_contain_text("Social media, maybe.")
    expect(tid("page-head")).to_contain_text("Illinois")
    expect(tid("page-head")).to_contain_text("Over 10 hours a week")
    expect(tid("me")).to_have_text("JM")
    tid("edit-profile").click()  # and back to Ann Arbor, for the distances below
    page.get_by_label("ZIP code").fill("48104")
    tid("save-profile").click()
    expect(tid("page-head")).to_contain_text("Michigan")

    # The last section: Start a local group, and the vacancies (Spec 16).
    w.home()
    tid("start-a-group").click()
    expect(tid("page-head")).to_contain_text("Start a local group")
    expect(page.get_by_text("huge amount of work")).to_be_visible()
    expect(tid("apply")).to_have_text("Apply")
    expect(tid("apply")).to_have_attribute("href", "/apply/start-a-local-group")
    w.shot("vacancy")
    tid("back").click()  # Start a local group is no volunteer vacancy: back to the main page
    expect(tid("start-a-group")).to_be_visible()
    tid("vacancies-link").click()
    expect(tid("page-head")).to_contain_text("Volunteer vacancies")
    assert w.cards() == ["card-media-outreach"], w.cards()
    w.shot("vacancies")

    # All local groups, nearest first, each with its distance (Spec 9); a group's page from outside (Spec 12).
    w.home()
    tid("browse-groups").click()
    expect(tid("page-head")).to_contain_text("All local groups")
    assert w.cards() == ["card-detroit-area", "card-chicago", "card-nashville", "card-austin"], w.cards()
    expect(tid("card-austin")).to_contain_text("1,136 mi from you")
    expect(tid("badge")).to_have_count(0)
    w.shot("all-groups")
    w.open_card("chicago")
    expect(tid("page-head")).to_contain_text("Chicago, IL · 202 mi from you")
    expect(tid("page-head")).to_contain_text("Every other Tuesday, 6:30 pm")
    expect(tid("apply")).to_have_text("Apply to join")
    expect(tid("expectations")).to_contain_text("What Elena expects")
    for members_only in ("instructions", "resources", "next-meeting", "members"):
        expect(tid(members_only)).to_have_count(0)
    w.shot("group")

    # A stream from outside (Spec 11): Apply to join, description, expectations, the steps with their times.
    w.home()
    w.open_card("town-halls")
    expect(tid("apply")).to_be_visible()
    expect(tid("round")).to_have_text(f"{label(7)} – {label(63)}")
    expect(tid("apply-by")).to_have_text(f"Apply by {label(5)}")
    expect(tid("expectations")).to_contain_text("What Dana expects")
    expect(tid("steps").locator("li")).to_have_count(4)
    expect(tid("steps")).to_contain_text("1.5 hours")
    expect(tid("steps").locator("a")).to_have_count(0)
    for members_only in ("instructions", "resources", "progress"):
        expect(tid(members_only)).to_have_count(0)
    w.shot("stream")
    tid("lead").click()
    expect(tid("page-head")).to_contain_text("Dana Whitfield")
    expect(tid("page-head")).to_contain_text("Pennsylvania")
    w.shot("lead-profile")

    # All streams that have not ended (the revamp's Spec 4): the open ones first, then the closed one, which takes no
    # application; one that has ended is on none of the lists, and says so on its page.
    w.home()
    tid("browse-streams").click()
    expect(tid("page-head")).to_contain_text("All streams")
    assert w.cards() == ["card-town-halls", "card-op-eds", "card-social-media", "card-calls-to-congress"], w.cards()
    expect(tid("card-calls-to-congress")).to_contain_text("Applications closed")
    expect(tid("card-calls-to-congress").get_by_test_id("next-event")).to_have_count(0)  # its only event has passed
    expect(tid("badge")).to_have_count(0)
    w.shot("all-streams")
    w.open_card("calls-to-congress")
    expect(tid("closed")).to_have_text("Applications closed")
    expect(tid("apply")).to_have_count(0)
    expect(tid("round")).to_have_text(f"{label(-1)} – {label(27)}")
    expect(tid("apply-by")).to_have_count(0)
    expect(tid("next-event")).to_have_count(0)
    expect(tid("event-day")).to_have_text("Past event")
    w.shot("stream-closed")
    w.goto("/apply/calls-to-congress")  # the apply page leads back
    expect(page).to_have_url(re.compile(r"/s/calls-to-congress$"))
    w.goto("/s/summer-town-halls")
    expect(tid("closed")).to_have_text("Ended")
    expect(tid("discord")).to_have_count(0)
    w.shot("stream-past")

    # Getting started (Spec 13): everyone is in it, nothing to join; its steps, each marked done on its page. Its first
    # is an event: RSVP, and RSVPed once marked.
    w.home()
    w.open_card("getting-started")
    expect(tid("page-head")).to_contain_text("Start here")
    expect(tid("join")).to_have_count(0)
    expect(tid("apply")).to_have_count(0)
    expect(tid("badge")).to_have_count(0)  # nobody joined it
    expect(tid("discord")).to_have_count(0)
    expect(tid("progress")).to_have_text("0 of 4 done")
    expect(tid("step-next")).to_contain_text("RSVP for the next onboarding call")
    expect(tid("step-next")).to_contain_text("RSVP")
    expect(tid("step-next").locator("a svg")).to_have_count(1)  # the calendar
    expect(tid("step-next").get_by_test_id("event-day")).to_have_text(event_label(4))
    expect(tid("next-event")).to_have_text(f"Next event: {event_label(4)}")
    expect(tid("resources")).to_contain_text("Statement on Superintelligence")
    expect(tid("about")).not_to_have_attribute("open", "")
    w.shot("getting-started")
    tid("step-next").locator("a").click()
    expect(tid("page-head")).to_contain_text(f"Step 1 of 4 · Event · {event_label(4)} · 1 hour")
    expect(tid("step-action")).to_have_text("RSVP")
    expect(tid("step-action")).to_have_attribute("href", "https://luma.com/pfp")
    expect(tid("mark-done")).to_have_text("I’ve RSVPed")
    w.shot("step-event")
    tid("mark-done").click()
    expect(tid("done")).to_have_text("RSVPed")
    expect(tid("next-step")).to_contain_text("Next: Message your representatives")
    w.shot("step-event-done")
    tid("next-step").click()
    expect(tid("page-head")).to_contain_text("Step 2 of 4")
    expect(tid("page-head")).not_to_contain_text("Event")
    expect(tid("page-head")).to_contain_text("2 min")
    expect(tid("step-action")).to_have_attribute("href", "https://act.controlai.org/")
    expect(tid("step-action")).to_contain_text("Open act.controlai.org")
    expect(tid("mark-done")).to_have_text("Mark done")
    w.shot("step")
    tid("mark-done").click()
    expect(tid("done")).to_have_text("Done")
    expect(tid("next-step")).to_contain_text("Next: Learn why we want a pause")
    w.shot("step-done")
    tid("undo").click()
    expect(tid("mark-done")).to_be_visible()
    tid("mark-done").click()
    tid("next-step").click()
    expect(tid("page-head")).to_contain_text("Step 3 of 4")
    tid("mark-done").click()
    tid("next-step").click()
    expect(tid("page-head")).to_contain_text("Invite two friends")
    tid("mark-done").click()
    expect(tid("done")).to_be_visible()
    expect(tid("next-step")).to_have_count(0)
    tid("back").click()
    expect(tid("progress")).to_have_text("4 of 4 done")
    expect(tid("step-next")).to_have_count(0)
    expect(tid("step-done")).to_have_count(4)
    expect(tid("step-done").first).to_contain_text("RSVPed")
    expect(tid("step-done").first.get_by_test_id("event-day")).to_have_text(event_label(4))  # the day, also once RSVPed
    w.shot("getting-started-done")

    # A stream without application (Spec 13): Join in one click.
    w.home()
    w.open_card("social-media")
    expect(tid("steps").locator("li")).to_have_count(2)
    expect(tid("resources")).to_have_count(0)
    w.shot("open-stream")
    tid("join").click()
    expect(tid("progress")).to_have_text("0 of 2 done")
    expect(tid("badge")).to_have_text("Joined")
    expect(tid("step-next")).to_contain_text("Follow us")
    expect(tid("step-next")).to_contain_text("Start")
    expect(tid("resources")).to_contain_text("This week’s posts")
    w.shot("open-stream-joined")
    w.home()
    assert w.cards("yours") == ["card-getting-started", "card-social-media"], w.cards("yours")
    expect(tid("card-getting-started")).to_contain_text("All steps done")
    expect(tid("card-social-media")).to_contain_text("Up next: Follow us")
    assert w.cards("join-stream") == ["card-town-halls", "card-op-eds"], w.cards("join-stream")
    w.shot("main-in-getting-started")

    # Nothing at an address nobody has, or at a profile that is not this person's to see.
    w.lost = True
    w.goto("/s/no-such-stream")
    expect(tid("page-head")).to_contain_text("Page not found")
    w.shot("not-found")
    for path in ("/g/town-halls", "/s/town-halls/9", "/s/town-halls/x", "/p/no-such-person"):
        w.goto(path)
        expect(tid("page-head")).to_contain_text("Page not found")
    w.lost = False


def far_away(w):
    """Nothing nearby; then applying (Spec 14, 16): to a stream, with its commitment ticked, to a vacancy, and to
    Start a local group, which asks its own questions."""
    page, tid = w.page, w.tid
    w.sign_in("far")
    expect(tid("none-nearby")).to_have_text("No local groups nearby.")
    expect(tid("join-group").get_by_test_id("browse-groups")).to_be_visible()
    w.shot("main-nothing-nearby")

    w.open_card("op-eds")
    tid("apply").click()
    expect(page).to_have_url(re.compile(r"/apply/op-eds$"))
    expect(tid("expectations")).to_contain_text("What Sam expects")
    expect(tid("commit")).to_be_visible()
    expect(page.get_by_text("I can commit a few hours, once")).to_be_visible()
    expect(tid("privacy")).to_be_visible()  # it asks for data
    w.shot("apply-stream")
    tid("application-text").fill("The Anchorage Daily News, about what fishing towns stand to lose.")
    tid("send-application").click()
    expect(page).to_have_url(re.compile(r"/apply/op-eds$"))  # the browser wants the box ticked
    tid("commit").check()
    tid("send-application").click()
    expect(page).to_have_url(re.compile(r"/s/op-eds$"))
    expect(tid("page-head").get_by_test_id("badge")).to_have_text("Pending")
    expect(tid("pending")).to_contain_text("Sam usually reviews applications within two days.")
    expect(tid("apply")).to_have_count(0)
    w.goto("/apply/op-eds")  # sent: the apply page leads back
    expect(page).to_have_url(re.compile(r"/s/op-eds$"))
    w.home()
    expect(tid("card-op-eds").get_by_test_id("badge")).to_have_text("Pending")

    w.goto("/v/media-outreach")
    tid("apply").click()
    expect(page.get_by_label("Why would you be a good fit?")).to_be_visible()
    expect(tid("commit")).to_have_count(0)
    w.shot("apply-vacancy")
    tid("application-text").fill("I ran the newsletter of our fishermen's union for six years.")
    tid("send-application").click()
    expect(tid("pending")).to_contain_text("We’ll get in touch by email.")

    # Questions set in Manage stand in place of the one text (Spec 14): an answer to each, but to an optional one.
    w.goto("/v/start-a-local-group")
    tid("apply").click()
    expect(tid("application-text")).to_have_count(0)
    expect(tid("answer")).to_have_count(6)
    expect(page.get_by_label("Where would your group be based? (city, town or campus)")).to_be_visible()
    tid("answer").nth(0).fill("Anchorage, AK")
    tid("answer").nth(1).fill("Nobody up here is talking about this, and somebody has to start.")
    tid("answer").nth(2).fill("Six years of our fishermen's union newsletter, and the harbor cleanup every spring.")
    tid("answer").nth(3).fill("Two friends from the union.")
    w.shot("apply-questions")
    tid("send-application").click()
    expect(page).to_have_url(re.compile(r"/apply/start-a-local-group$"))  # the browser wants the fifth answered
    tid("answer").nth(4).fill("Yes, outside the salmon season in July.")
    tid("send-application").click()  # the sixth says it is optional
    expect(page).to_have_url(re.compile(r"/v/start-a-local-group$"))
    expect(tid("pending")).to_contain_text("We’ll get in touch by email.")

    # Withdraw (rule 21), below an application that waits: it is gone, and Apply to join stands there again.
    w.goto("/s/op-eds")
    tid("withdraw").locator("summary").click()
    expect(tid("withdraw-confirm")).to_have_text("Withdraw")
    w.shot("stream-withdraw")
    tid("withdraw-confirm").click()
    expect(page).to_have_url(re.compile(r"/s/op-eds$"))
    for gone in ("pending", "badge", "withdraw"):
        expect(tid(gone)).to_have_count(0)
    expect(tid("apply")).to_be_visible()
    w.home()
    assert "card-op-eds" in w.cards("join-stream"), w.cards("join-stream")

    # Getting started and a stream without application take no application; a hidden stream is nowhere (rule 14).
    w.lost = True
    for path in ("/apply/getting-started", "/apply/social-media", "/s/campus-groups", "/apply/campus-groups"):
        w.goto(path)
        expect(tid("page-head")).to_contain_text("Page not found")
    w.lost = False


def applicant(w):
    """Applications that wait (Spec 8, 9, 14, 16), as the seed holds them; one rejected, to apply to again."""
    page, tid = w.page, w.tid
    w.sign_in("applicant")
    # A closed stream they wait on is theirs until it has ended.
    yours = ["card-getting-started", "card-detroit-area", "card-calls-to-congress", "card-town-halls"]
    assert w.cards("yours") == yours, w.cards("yours")
    expect(tid("yours").get_by_test_id("badge")).to_have_text(["Pending", "Pending", "Pending"])
    expect(tid("card-getting-started")).to_contain_text("Up next: Message your representatives")
    expect(tid("card-getting-started")).to_contain_text("1 of 4 steps done")
    expect(tid("join-group")).to_have_count(0)  # waits on a group: the section goes, the link stays
    expect(tid("yours").get_by_test_id("browse-groups")).to_be_visible()
    assert w.cards("join-stream") == ["card-op-eds", "card-social-media"], w.cards("join-stream")  # rejected: again
    w.shot("main-pending")

    w.open_card("town-halls")
    expect(tid("page-head").get_by_test_id("badge")).to_have_text("Pending")
    expect(tid("pending")).to_have_text(
        re.compile(r"Application sent\s*Dana usually reviews applications within two days\.\s*Withdraw application\s*Withdraw$")
    )
    expect(tid("withdraw-confirm")).to_be_hidden()  # behind "Withdraw application"
    expect(tid("apply")).to_have_count(0)
    expect(tid("instructions")).to_have_count(0)
    w.shot("stream-pending")

    w.home()
    tid("browse-groups").click()
    expect(tid("page-head")).to_contain_text("All local groups")
    expect(tid("card-detroit-area").get_by_test_id("badge")).to_have_text("Pending")
    expect(tid("badge")).to_have_count(1)
    w.shot("all-groups-pending")
    w.open_card("detroit-area")
    expect(tid("pending")).to_contain_text("Maya usually reviews")
    expect(tid("members")).to_have_count(0)

    w.goto("/vacancies")
    expect(tid("card-media-outreach").get_by_test_id("badge")).to_have_text("Sent")
    w.shot("vacancies-sent")
    w.open_card("media-outreach")
    expect(tid("pending")).to_contain_text("We’ll get in touch by email.")
    expect(tid("apply")).to_have_count(0)
    w.shot("vacancy-sent")

    w.goto("/s/op-eds")  # rejected: Apply to join stands there again
    expect(tid("apply")).to_be_visible()
    expect(tid("badge")).to_have_count(0)


def member(w):
    """What acceptance opens (Spec 8, 11, 12): the member parts follow the membership alone."""
    page, tid = w.page, w.tid
    w.sign_in("member")
    expect(tid("announcement")).to_be_visible()
    expect(tid("announcement-link")).to_have_count(0)
    expect(tid("edit-announcement")).to_have_count(0)
    assert w.cards("yours") == ["card-getting-started", "card-detroit-area", "card-town-halls"], w.cards("yours")
    expect(tid("card-detroit-area")).to_contain_text("Next meeting: Thu Nov 12, 7 pm · Royal Oak Public Library")
    expect(tid("card-town-halls")).to_contain_text("Up next: Prepare your question")
    expect(tid("card-town-halls")).to_contain_text("1 of 4 steps done")
    expect(tid("card-getting-started")).to_contain_text("All steps done")
    expect(tid("yours").get_by_test_id("badge")).to_have_count(0)
    expect(tid("join-group")).to_have_count(0)
    assert w.cards("join-stream") == ["card-op-eds", "card-social-media"], w.cards("join-stream")
    expect(tid("yours").get_by_test_id("past-link")).to_have_text("Your past activities")  # Summer town halls is over
    w.shot("main-member")

    # The feedback button (bottom right of every page): a short form above it, answered in place.
    expect(tid("feedback-form")).not_to_be_visible()
    tid("feedback-button").click()
    expect(tid("feedback-form")).to_be_visible()
    w.shot("feedback-open")
    tid("feedback-text").fill("The map on the group page does not load for me.")
    tid("feedback-send").click()
    expect(tid("feedback-sent")).to_have_text("Thanks! We’ll read it.")
    expect(tid("yours")).to_be_visible()  # the page stays as it was
    w.shot("feedback-sent")
    page.keyboard.press("Escape")
    expect(tid("feedback")).not_to_be_visible()
    tid("feedback-button").click()
    expect(tid("feedback-text")).to_have_value("")  # a new form each time
    page.keyboard.press("Escape")

    w.open_card("town-halls")
    expect(tid("page-head").get_by_test_id("badge")).to_have_text("Joined")
    expect(tid("apply")).to_have_count(0)
    # Discord: one blurple bar at the top, for members only (Simon, 11-12).
    expect(tid("page-head").get_by_test_id("discord")).to_contain_text("Town halls on Discord")
    expect(tid("connect-discord")).to_have_count(1)
    expect(tid("discord").get_by_test_id("connect-discord")).to_have_attribute(
        "href", "/api/discord/connect?back=%2Fs%2Ftown-halls"
    )
    expect(tid("discord").get_by_test_id("discord-consent")).to_contain_text("add you to PFP’s server")
    expect(tid("instructions")).to_contain_text("Start a thread in our channel")
    expect(tid("resources")).to_contain_text("Question bank")
    expect(tid("progress")).to_have_text("1 of 4 done")
    expect(tid("step-done")).to_contain_text("Find a town hall near you")
    expect(tid("step-next")).to_contain_text("Prepare your question")
    order = [tid(part).bounding_box()["y"] for part in ("discord", "about", "steps", "instructions", "resources")]
    assert order == sorted(order), order  # the steps first, the instructions and the resources below
    expect(tid("leave").locator("summary")).to_have_text("Leave stream")  # at the foot (rule 21)
    expect(tid("leave-confirm")).to_be_hidden()
    w.shot("stream-member")
    tid("about").locator("summary").click()
    expect(tid("about")).to_contain_text("where elected officials face their voters")
    expect(tid("about").get_by_test_id("expectations")).to_be_visible()
    w.shot("stream-member-about")
    tid("step-done").locator("a").click()
    expect(tid("done")).to_be_visible()
    expect(tid("next-step")).to_contain_text("Next: Prepare your question")
    w.shot("step-of-a-stream-done")
    tid("next-step").click()
    expect(tid("page-head")).to_contain_text("Step 2 of 4")
    expect(tid("step-action")).to_have_count(0)
    expect(tid("mark-done")).to_be_visible()
    w.shot("step-without-action")

    w.home()
    w.open_card("detroit-area")
    expect(tid("page-head").get_by_test_id("badge")).to_have_text("Joined")
    expect(tid("next-meeting")).to_contain_text("Thu Nov 12, 7 pm · Royal Oak Public Library")
    expect(tid("luma")).to_have_attribute("href", "https://lu.ma/pfp-detroit-area")
    expect(tid("luma")).to_contain_text("lu.ma/pfp-detroit-area")
    expect(tid("members").locator("li")).to_have_count(5)
    expect(tid("members")).to_contain_text("Maya Johnson · lead")
    expect(tid("instructions")).to_have_count(0)  # a local group has none (Spec 12)
    w.shot("group-member")
    tid("members").get_by_role("link", name="Chris Patel").click()
    expect(tid("page-head")).to_contain_text("Chris Patel")
    expect(tid("profile-about")).to_contain_text("Engineer in Royal Oak")
    expect(tid("answer-why")).to_contain_text("Why Chris cares about AI risk")
    expect(tid("answer-work")).to_have_count(0)  # not answered
    w.shot("member-profile")

    # Somebody they share no group with has no profile for them; their own address is /me.
    w.goto("/s/op-eds")
    href = tid("lead").get_attribute("href")
    w.goto("/me")
    expect(tid("page-head")).to_contain_text("Morgan Lee")
    expect(tid("sign-out")).to_be_visible()
    expect(tid("page-head").get_by_test_id("connect-discord")).to_have_attribute("href", "/api/discord/connect?back=%2Fme")
    expect(tid("discord-consent")).to_contain_text("add you to PFP’s server")
    expect(tid("profile-discord")).to_have_count(0)
    w.shot("profile-connect-discord")
    w.goto("/me?discord=failed")
    expect(tid("discord-notice")).to_have_text("Discord could not be connected. Try again.")
    w.goto(href)
    expect(tid("page-head")).to_contain_text("Sam Okafor")  # a lead's profile is anyone's to read

    # Their past activities (the revamp's Spec 4): the stream that has ended, whose page stays as it was for them.
    w.home()
    tid("past-link").click()
    expect(tid("page-head")).to_contain_text("Your past activities")
    assert w.cards() == ["card-summer-town-halls"], w.cards()
    expect(tid("card-summer-town-halls")).to_contain_text(f"{label(-120)} – {label(-30)}")
    expect(tid("card-summer-town-halls")).to_contain_text("Ended")
    expect(tid("card-summer-town-halls").get_by_test_id("badge")).to_have_text("Joined")
    w.shot("past-activities")
    w.open_card("summer-town-halls")
    expect(tid("page-head").get_by_test_id("badge")).to_have_text("Joined")
    expect(tid("closed")).to_have_count(0)
    expect(tid("discord")).to_contain_text("Summer town halls on Discord")
    expect(tid("progress")).to_have_text("2 of 3 done")
    expect(tid("instructions")).to_contain_text("which town hall you went to")
    w.shot("stream-past-member")

    # Leave (rule 21), at the foot of a group's page: out of the local group, which the main page offers again.
    w.goto("/g/detroit-area")
    tid("leave").locator("summary").click()
    expect(tid("leave").locator("summary")).to_have_text("Leave group")
    expect(tid("leave-lead")).to_have_count(0)
    w.shot("group-leave")
    tid("leave-confirm").click()
    expect(page).to_have_url(re.compile(r"/g/detroit-area$"))
    for gone in ("badge", "members", "next-meeting", "leave"):
        expect(tid(gone)).to_have_count(0)
    expect(tid("apply")).to_have_text("Apply to join")
    w.shot("group-left")
    w.home()
    assert w.cards("yours") == ["card-getting-started", "card-town-halls"], w.cards("yours")
    assert w.cards("join-group") == ["card-detroit-area"], w.cards("join-group")


def lead(w):
    """A lead who is no member: their stream is theirs, its member parts open, nothing to apply to. And Manage
    (Spec 18): the lead changes what their stream's pages show, and its steps; nothing of anybody else's."""
    page, tid = w.page, w.tid
    # "Review it" in the email about an application, opened signed out: signing in leads on to Manage.
    w.sign_in("lead", next="/manage/town-halls")
    expect(tid("manage-form")).to_be_visible()
    w.home()
    assert w.cards("yours") == ["card-getting-started", "card-town-halls"], w.cards("yours")
    expect(tid("card-town-halls").get_by_test_id("waiting")).to_have_text("3 to review")
    expect(tid("card-town-halls")).to_contain_text(f"{label(7)} – {label(63)}")
    expect(tid("past-link")).to_be_visible()
    expect(tid("add-to-hub")).to_have_count(0)
    expect(tid("applications-link")).to_have_count(0)  # the hub's applications are the admins'; a lead's are on their card
    w.shot("main-lead")
    # A lead's account stays until someone else leads their streams, also one that has ended (rule 20).
    tid("me").click()
    tid("delete-account").click()
    expect(tid("delete-kept")).to_have_text(
        "You lead Summer town halls and Town halls. Before you can delete your account, someone else has to take "
        "over. Write to us with the Feedback button in the corner of this page."
    )
    expect(tid("delete-confirm")).to_have_count(0)
    w.shot("delete-account-lead")
    w.home()
    w.open_card("town-halls")
    expect(tid("apply")).to_have_count(0)
    expect(tid("badge")).to_have_count(0)
    expect(tid("instructions")).to_be_visible()
    expect(tid("progress")).to_have_count(0)
    expect(tid("steps").locator("a")).to_have_count(4)
    expect(tid("manage")).to_have_text("Manage 3")
    w.shot("stream-lead")
    tid("leave").locator("summary").click()  # the lead leaves once someone else leads it (rule 21)
    expect(tid("leave-confirm")).to_have_count(0)
    expect(tid("leave-lead")).to_have_text(
        "You lead Town halls. Before you can leave, someone else has to take over. Write to us with the Feedback "
        "button in the corner of this page."
    )
    w.shot("stream-lead-leave")
    tid("steps").locator("a").first.click()
    expect(tid("page-head")).to_contain_text("Step 1 of 4")
    expect(tid("mark-done")).to_have_count(0)  # no member, no progress
    expect(tid("step-action")).to_be_visible()
    expect(tid("edit")).to_have_text("Edit")
    w.shot("step-lead")

    # Manage: the members and the steps; nothing of what only admins set.
    tid("back").click()
    tid("manage").click()
    expect(tid("page-head")).to_contain_text("Manage")
    expect(tid("page-head")).to_contain_text("Town halls")
    expect(tid("manage-members").locator("li")).to_contain_text(["Morgan Lee"])
    expect(tid("admin")).to_have_count(0)
    expect(tid("manage-step")).to_have_count(4)
    expect(tid("manage-step").first.get_by_test_id("move-up")).to_be_disabled()
    expect(tid("manage-step").last.get_by_test_id("move-down")).to_be_disabled()
    w.shot("manage-stream")

    # The applications (Spec 17, 18): those that wait, oldest first, with what the lead reviews; Accept, Reject,
    # and Undo of a decision. Each saves what was typed first.
    expect(tid("application")).to_have_count(3)
    expect(tid("application").first).to_contain_text("Alex Rivera")
    expect(tid("application").first).to_contain_text("Michigan · 2–5 hours a week")
    expect(tid("application").first).to_contain_text("I’m signed up for the workshop on Nov 10.")
    expect(tid("application").first).to_contain_text("Pharmacist and parent in Dearborn")
    expect(tid("application").first.get_by_test_id("answer-why")).to_contain_text("Why Alex cares about AI risk")
    expect(tid("application").first.get_by_test_id("answer-work")).to_contain_text("Talking to my representatives")
    expect(tid("decided-application")).to_have_count(1)
    expect(tid("decided-application")).to_contain_text("Morgan Lee")
    expect(tid("decided-application")).to_contain_text("Accepted by Dana Whitfield")
    w.shot("manage-applications")
    page.get_by_label("Commitment").fill("About 3 hours a month")
    tid("application").filter(has_text="Maria Gonzalez").get_by_test_id("accept").click()
    expect(page).to_have_url(re.compile(r"/manage/town-halls#applications$"))
    expect(page.get_by_label("Commitment")).to_have_value("About 3 hours a month")  # saved by Accept
    tid("application").filter(has_text="Kevin Doyle").get_by_test_id("reject").click()
    expect(tid("application")).to_have_count(1)
    expect(tid("decided-application")).to_have_count(3)
    expect(tid("decided-application").first).to_contain_text("Kevin Doyle")
    expect(tid("decided-application").first).to_contain_text("Rejected by Dana Whitfield")
    expect(tid("manage-members").locator("li")).to_contain_text(["Maria Gonzalez", "Morgan Lee"])
    w.shot("manage-decided")
    tid("decided-application").first.get_by_test_id("undo-decision").click()
    expect(tid("application")).to_have_count(2)
    expect(tid("application").last).to_contain_text("Kevin Doyle")
    # Remove beside a member (rule 19) opens its button, a button of the form too: they are out, with their decided
    # application, and nobody is emailed.
    maria = tid("manage-member").filter(has_text="Maria Gonzalez")
    maria.get_by_test_id("remove-member").locator("summary").click()
    expect(maria.get_by_test_id("remove-member-confirm")).to_have_text("Remove Maria Gonzalez")
    page.get_by_label("Commitment").fill("About 4 hours a month")
    w.shot("manage-remove-member")
    maria.get_by_test_id("remove-member-confirm").click()
    expect(page).to_have_url(re.compile(r"/manage/town-halls#members$"))
    expect(page.get_by_label("Commitment")).to_have_value("About 4 hours a month")  # saved by Remove
    expect(tid("manage-member")).to_have_count(1)
    expect(tid("manage-member")).to_contain_text("Morgan Lee")
    expect(tid("decided-application").filter(has_text="Maria Gonzalez")).to_have_count(0)
    tid("back").click()
    expect(tid("manage")).to_have_text("Manage 2")
    tid("manage").click()

    # The content, on the same page: saved, it is on the group's page, its markdown rendered.
    expect(page.get_by_label("Name")).to_have_value("Town halls")
    expect(page.get_by_label("Expectations")).to_have_value(re.compile("town hall workshops"))
    expect(page.get_by_label("ZIP code")).to_have_count(0)  # a stream has none
    expect(tid("markdown")).to_have_attribute("href", "https://commonmark.org/help/")
    expect(page.locator("main form")).to_have_count(1)  # one form: no button loses what is typed
    w.shot("manage-content")
    page.get_by_label("Commitment").fill("About 5 hours a month")
    page.get_by_label("Description").fill("We ask **one question** at every town hall.\n\n- At the microphone\n  - Or in writing")
    page.get_by_label("Commitment").press("Enter")  # Enter in a field is Save
    expect(tid("saved")).to_be_visible()
    w.shot("manage-saved")
    tid("back").click()
    expect(tid("page-head")).to_contain_text("About 5 hours a month")
    tid("about").locator("summary").click()
    expect(tid("about").locator("strong")).to_have_text("one question")
    expect(tid("about").locator("ul ul li")).to_have_text("Or in writing")
    expect(tid("expectations")).to_contain_text("What Dana expects")  # what the form held unchanged stays

    # The stream's days (the revamp's Spec 3), in Content: the last not before the first; an empty apply-by day is the
    # first day.
    tid("manage").click()
    expect(page.get_by_label("First day")).to_have_value(day(7))
    expect(page.get_by_label("Last day")).to_have_value(day(63))
    expect(page.get_by_label("Apply by")).to_have_value(day(5))
    page.get_by_label("Last day").fill(day(6))
    tid("save").click()
    expect(tid("notice")).to_have_text("Check the name, and that the last day is not before the first.")
    expect(page.get_by_label("Last day")).to_have_value(day(63))  # nothing was saved
    page.get_by_label("Last day").fill(day(70))
    page.get_by_label("Apply by").fill("")
    w.shot("manage-days")
    tid("save").click()
    expect(tid("saved")).to_be_visible()
    tid("back").click()
    expect(tid("round")).to_have_text(f"{label(7)} – {label(70)}")
    expect(tid("apply-by")).to_have_text(f"Apply by {label(7)}")

    # The steps: a new one goes to the end of the list, the arrows move it; each button saves what was typed.
    tid("manage").click()
    page.get_by_label("Commitment").fill("About 6 hours a month")
    tid("add-step").click()
    expect(tid("page-head")).to_contain_text("New step")
    expect(tid("remove")).to_have_count(0)
    page.get_by_label("Title").fill("Thank the staff")
    page.get_by_label("Minutes").fill("5")
    page.get_by_label("Link of its button").fill("https://example.org/thanks")
    page.get_by_label("How-to").fill("1. Find the office’s address.\n2. Send a **short** note.")
    w.shot("manage-step-new")
    tid("save-step").click()
    expect(tid("manage-step")).to_have_count(5)
    expect(page).to_have_url(re.compile(r"/manage/town-halls#steps$"))
    expect(tid("manage-step").last).to_contain_text("Thank the staff")
    expect(tid("manage-step").last).to_contain_text("5 min")
    tid("manage-step").last.get_by_test_id("move-up").click()
    expect(tid("manage-step").nth(3)).to_contain_text("Thank the staff")
    expect(tid("manage-step").last).to_contain_text("Report back")
    tid("manage-step").nth(3).get_by_test_id("move-down").click()
    expect(tid("manage-step").last).to_contain_text("Thank the staff")
    expect(page.get_by_label("Commitment")).to_have_value("About 6 hours a month")  # saved by "Add a step"
    page.get_by_label("Commitment").fill("About 5 hours a month")
    tid("manage-step").first.get_by_test_id("move-down").click()
    expect(tid("manage-step").first).to_contain_text("Prepare your question")
    expect(tid("manage-step").nth(1)).to_contain_text("Find a town hall near you")
    expect(page.get_by_label("Commitment")).to_have_value("About 5 hours a month")  # saved by the arrow
    w.shot("manage-steps-moved")

    # A step that was changed is shown on its page, here made an event (Spec 11); from there, Edit; and out of the
    # list again.
    tid("manage-step").last.get_by_test_id("open-step").click()
    expect(tid("page-head")).to_contain_text("Step 5 of 5")
    expect(page.get_by_label("Minutes")).to_have_value("5")
    expect(tid("is-event")).not_to_be_checked()
    expect(page.get_by_label("Day of the event")).to_be_hidden()  # an event's day, shown once the box is ticked
    page.get_by_label("Title").fill("Thank the office")
    w.shot("manage-step")
    tid("is-event").check()
    expect(page.get_by_label("Day of the event")).to_be_visible()
    page.get_by_label("Day of the event").fill(day(2))
    w.shot("manage-step-day")
    tid("save-step").click()
    expect(page).to_have_url(re.compile(r"/s/town-halls/5$"))
    expect(tid("page-head")).to_contain_text("Thank the office")
    expect(tid("page-head")).to_contain_text(f"Step 5 of 5 · Event · {event_label(2)} · 5 min")
    expect(tid("step-action")).to_have_text("RSVP")
    expect(page.locator(".prose strong")).to_have_text("short")
    tid("back").click()
    expect(tid("steps").locator("li").last.locator("a svg")).to_have_count(1)  # the calendar
    expect(tid("next-event")).to_have_text(f"Next event: {event_label(2)}")
    tid("steps").locator("li").last.locator("a").click()
    tid("edit").click()
    expect(page.get_by_label("Title")).to_have_value("Thank the office")
    expect(tid("is-event")).to_be_checked()
    expect(page.get_by_label("Day of the event")).to_have_value(day(2))
    tid("remove").locator("summary").click()
    expect(tid("remove-what")).to_have_text("“Thank the office”, with who has marked it done.")
    w.shot("manage-step-remove")
    tid("remove-confirm").click()
    expect(tid("manage-step")).to_have_count(4)
    expect(tid("manage-steps")).not_to_contain_text("Thank the office")

    # Nothing of a group that is not theirs, and nothing of what admins do.
    w.lost = True
    for path in ("/manage/op-eds", "/manage/op-eds/step", "/manage/detroit-area", "/manage", "/manage?kind=stream", "/manage/no-such-group"):
        w.goto(path)
        expect(tid("page-head")).to_contain_text("Page not found")
    w.lost = False
    w.goto("/s/op-eds")
    expect(tid("page-head")).to_contain_text("Op-eds and letters")
    expect(tid("manage")).to_have_count(0)

    # Their past activities: the stream they led, with its Manage, where its texts are to copy into the next round.
    w.home()
    tid("past-link").click()
    expect(tid("page-head")).to_contain_text("Your past activities")
    assert w.cards() == ["card-summer-town-halls"], w.cards()
    w.open_card("summer-town-halls")
    expect(tid("closed")).to_have_text("Ended")
    tid("manage").click()
    expect(page.get_by_label("Last day")).to_have_value(day(-30))
    expect(page.get_by_label("Description")).to_have_value(re.compile("August recess"))
    w.shot("manage-past")

    # In every stream that is open: "Join a stream" says there is none, and keeps the way to all streams.
    w.goto("/s/social-media")
    tid("join").click()
    w.goto("/apply/op-eds")
    tid("application-text").fill("The Philadelphia Inquirer, on what the town halls taught us.")
    tid("commit").check()
    tid("send-application").click()
    expect(tid("pending")).to_be_visible()
    w.home()
    expect(tid("no-streams")).to_have_text("No streams to join right now.")
    expect(tid("join-stream").get_by_test_id("browse-streams")).to_be_visible()
    w.shot("main-no-streams")
    tid("browse-streams").click()
    expect(tid("card-op-eds").get_by_test_id("badge")).to_have_text("Pending")
    expect(tid("card-social-media").get_by_test_id("badge")).to_have_text("Joined")


def admin(w):
    """An admin without a ZIP code: no distances, nothing nearby; reads every group's member parts, joins a stream at
    once, has connected Discord. And what admins alone do (Spec 15): add a stream, a local group and a vacancy, each
    by its form, name a lead, change an address, tie a Discord channel, set the announcement, remove."""
    page, tid = w.page, w.tid
    w.sign_in("admin")
    expect(tid("none-nearby")).to_be_visible()
    expect(tid("add-to-hub")).to_have_text("Add to the hub")
    expect(tid("announcement-link")).to_have_count(0)  # behind "Add to the hub"
    expect(tid("card-campus-groups").get_by_test_id("hidden")).to_have_text("Hidden")
    expect(tid("past-link")).to_be_visible()  # every stream that has ended is an admin's past activity
    w.shot("main-admin")
    tid("past-link").click()
    expect(tid("page-head")).to_contain_text("Your past activities")
    assert w.cards() == ["card-summer-town-halls"], w.cards()
    expect(tid("badge")).to_have_count(0)
    w.home()

    # What came in through the feedback button, newest first, with who sent it and from where.
    tid("feedback-link").click()
    expect(tid("page-head")).to_contain_text("Feedback")
    expect(tid("feedback-item").first).to_contain_text("The map on the group page does not load for me.")
    expect(tid("feedback-item").first).to_contain_text("member@seed.example")
    w.shot("feedback-list")
    w.home()

    # Every application that waits, in one place (Spec 18): by what was applied to, each with the way to its review.
    expect(tid("applications-link")).to_contain_text("Applications")
    expect(tid("applications-link").get_by_test_id("waiting")).to_be_visible()
    tid("applications-link").click()
    expect(tid("page-head")).to_contain_text("Applications")
    for name in ("Start a local group", "Media outreach", "Town halls", "Detroit area"):
        expect(tid("waiting-in").filter(has_text=name)).to_have_count(1)
    start = tid("waiting-in").filter(has_text="Start a local group")
    expect(start).to_contain_text("Casey Brooks Alaska · applied")
    expect(start.get_by_test_id("review")).to_have_text("Review 1")
    w.shot("applications")
    start.get_by_test_id("review").click()
    expect(page).to_have_url(re.compile(r"/manage/start-a-local-group#applications$"))

    # The answers reach whoever reviews, each under its question (Spec 14, 18); an optional one left empty too.
    expect(tid("application")).to_have_count(1)
    expect(tid("application-answer")).to_have_count(6)
    expect(tid("application-answer").nth(0)).to_have_text("Where would your group be based? (city, town or campus)Anchorage, AK")
    expect(tid("application-answer").nth(5)).to_contain_text("(optional)–")
    expect(page.get_by_label("Application questions")).to_have_value(re.compile(r"^Where would your group be based\?"))
    expect(tid("questions-note")).to_contain_text("One to a line.")
    w.shot("manage-answers")
    tid("accept").click()  # a call follows: what they wrote stays to be read, behind "Application"
    expect(tid("application")).to_have_count(0)
    tid("decided-written").locator("summary").click()
    expect(tid("decided-written").get_by_test_id("application-answer")).to_have_count(6)
    w.shot("manage-decided-answers")
    w.home()

    # Discord (Spec 17, 23): an admin may connect without being a member; this one has. Their profile names the
    # account. A stream they are no member of shows nothing of Discord, and "About" open.
    tid("me").click()
    expect(tid("profile-discord")).to_have_text("Discord: pat_morgan")
    expect(tid("connect-discord")).to_have_count(0)
    expect(tid("discord-consent")).to_have_count(0)
    w.shot("profile-discord")
    tid("delete-account").click()  # an admin's account stays until the flag is gone (rule 20)
    expect(tid("delete-kept")).to_have_text(re.compile(r"^You’re an admin of the hub\. To delete your account"))
    expect(tid("delete-confirm")).to_have_count(0)
    w.goto("/s/town-halls")
    expect(tid("discord")).to_have_count(0)
    expect(tid("about").locator("summary")).to_have_count(0)
    expect(tid("about")).to_contain_text("We ask one question at every town hall.")

    # "Join stream": an admin is in at once, without an application; then Discord is the call to action.
    expect(tid("join")).to_have_text("Join stream")
    expect(tid("apply")).to_have_count(0)
    w.shot("stream-admin")
    tid("join").click()
    expect(tid("page-head").get_by_test_id("badge")).to_have_text("Joined")
    expect(tid("page-head").get_by_test_id("open-discord")).to_have_text("Open channel")
    expect(tid("open-discord")).to_have_attribute("href", re.compile(r"/100000000000000001$"))
    expect(tid("about").locator("summary")).to_be_visible()
    expect(tid("join")).to_have_count(0)
    expect(tid("progress")).to_have_text("0 of 4 done")
    expect(tid("leave").locator("summary")).to_have_text("Leave stream")
    w.shot("stream-admin-joined")
    tid("manage").click()
    expect(tid("manage-members").locator("li")).to_contain_text(["Morgan Lee", "Pat Morgan · Discord"])
    expect(tid("channel-now")).to_have_attribute("href", re.compile(r"/100000000000000001$"))
    expect(tid("channel-now")).to_have_text("this channel")  # by its name, "#town-halls", where Discord says it
    expect(tid("discordChannel-note")).to_contain_text("Fill this in only to use a channel that exists already instead")
    expect(page.get_by_label("Discord channel")).to_have_value("")
    w.shot("manage-channel")

    # A vacancy's applications are the core team's: Accept sends the call email and makes nobody a member.
    w.goto("/v/media-outreach")
    expect(tid("manage")).to_have_text("Manage 2")
    tid("manage").click()
    expect(tid("application")).to_have_count(2)
    expect(tid("manage-members")).to_have_count(0)
    tid("application").filter(has_text="Casey Brooks").get_by_test_id("accept").click()
    expect(tid("decided-application")).to_contain_text("Accepted by Pat Morgan")
    w.shot("manage-vacancy-applications")

    # A hidden stream: its lead and admins see it, marked; the box in Admin hides it and shows it again.
    w.goto("/s/campus-groups")
    expect(tid("page-head").get_by_test_id("hidden")).to_be_visible()
    expect(tid("apply")).to_have_count(0)
    expect(tid("join")).to_have_text("Join stream")
    w.shot("stream-hidden")
    tid("manage").click()
    expect(tid("hide")).to_be_checked()
    tid("hide").uncheck()
    tid("save").click()
    expect(tid("saved")).to_be_visible()
    expect(tid("page-head").get_by_test_id("hidden")).to_have_count(0)
    tid("hide").check()
    tid("save").click()
    expect(tid("page-head").get_by_test_id("hidden")).to_be_visible()
    w.home()

    # Getting started's Manage (rule 11): nobody to list, no Hide, no Remove; its steps, the event marked.
    w.goto("/s/getting-started")
    expect(tid("badge")).to_have_count(0)
    expect(tid("join")).to_have_count(0)
    tid("manage").click()
    for absent in ("manage-members", "applications", "hide", "remove"):
        expect(tid(absent)).to_have_count(0)
    expect(page.get_by_label("Address", exact=True)).to_have_value("getting-started")
    expect(page.get_by_label("Lead’s email")).to_have_count(0)
    expect(tid("manage-step")).to_have_count(4)
    expect(tid("open-step").first.locator("svg")).to_have_count(1)
    expect(tid("open-step").nth(1).locator("svg")).to_have_count(0)
    expect(tid("step-facts").first).to_have_text(f"{event_label(4)} · 1 hour")
    w.shot("manage-getting-started")
    tid("open-step").first.click()
    expect(tid("is-event")).to_be_checked()
    expect(page.get_by_label("Link of its button")).to_have_value("https://luma.com/pfp")
    expect(page.get_by_label("Day of the event")).to_have_value(day(4))
    w.shot("manage-step-event")

    # Once its day has passed (the revamp's Spec 5): "Past event", neither RSVP nor Mark done, nobody's next step, and
    # no next event; its Manage says so too.
    page.get_by_label("Day of the event").fill(day(-1))
    tid("save-step").click()
    expect(tid("page-head")).to_contain_text("Step 1 of 4 · Past event · 1 hour")
    expect(tid("page-head")).not_to_contain_text(event_label(-1))
    for absent in ("step-action", "mark-done", "step-actions"):
        expect(tid(absent)).to_have_count(0)
    w.shot("step-event-past")
    tid("back").click()
    expect(tid("next-event")).to_have_count(0)
    expect(tid("steps").locator("li").first.get_by_test_id("event-day")).to_have_text("Past event")
    expect(tid("step-next")).to_contain_text("Message your representatives")
    w.shot("getting-started-event-past")
    w.home()
    expect(tid("card-getting-started")).to_contain_text("Up next: Message your representatives")
    expect(tid("card-getting-started").get_by_test_id("next-event")).to_have_count(0)
    w.goto("/manage/getting-started")
    expect(tid("step-facts").first).to_have_text("Past event · 1 hour")
    w.home()

    tid("browse-groups").click()
    expect(tid("page-head")).to_contain_text("All local groups")
    assert w.cards() == ["card-austin", "card-chicago", "card-detroit-area", "card-nashville"], w.cards()
    expect(w.page.get_by_text(MILES)).to_have_count(0)
    w.shot("all-groups-without-zip")
    w.open_card("detroit-area")
    expect(tid("join")).to_have_text("Join group")  # an admin joins a local group at once too
    expect(tid("apply")).to_have_count(0)
    w.shot("group-admin")
    expect(tid("members").locator("li")).to_have_count(4)  # Morgan left
    expect(tid("page-head")).not_to_contain_text("mi from you")

    # Manage on every page: its members, what admins set, and a local group's own fields.
    tid("manage").click()
    expect(tid("manage-members").locator("li")).to_have_count(4)
    expect(tid("manage-members")).to_contain_text("Maya Johnson · lead")
    expect(tid("manage-steps")).to_have_count(0)  # a local group has no steps
    expect(page.get_by_label("Lead’s email")).to_have_value("maya.johnson@seed.example")
    expect(page.get_by_label("Address", exact=True)).to_have_value("detroit-area")
    expect(tid("discordChannel-note")).to_contain_text("None yet: the bot makes a role and a private channel when you save.")
    tid("remove").locator("summary").click()
    expect(tid("remove-what")).to_have_text("Detroit area, with its members and applications.")
    expect(page.get_by_label("Instructions")).to_have_count(0)  # a local group has none (Spec 12)
    w.shot("manage-group")
    expect(page.get_by_label("Meeting rhythm")).to_have_value("Every other Thursday, 7 pm")
    expect(page.get_by_label("ZIP code")).to_have_value("48067")
    expect(page.get_by_label("Luma link")).to_have_value("https://lu.ma/pfp-detroit-area")
    w.shot("manage-content-group")
    page.get_by_label("Next meeting").fill("Thu Nov 26, 7 pm · Zoom")
    page.get_by_label("Luma link").fill("https://lu.ma/pfp-detroit-zoom")
    tid("save").click()
    expect(tid("saved")).to_be_visible()
    tid("back").click()
    expect(tid("next-meeting")).to_contain_text("Thu Nov 26, 7 pm · Zoom")
    expect(tid("luma")).to_have_attribute("href", "https://lu.ma/pfp-detroit-zoom")

    # "Add to the hub": the kinds, each opening its form, and the announcement bar.
    w.home()
    expect(tid("announcement")).to_contain_text("March for an AI Treaty")
    expect(tid("edit-announcement")).to_have_attribute("href", "/announcement")  # for admins, in the bar itself
    tid("add-to-hub").click()
    expect(tid("page-head")).to_contain_text("Add to the hub")
    expect(page.locator("main a[data-testid^=add-]")).to_have_text(["Stream", "Local group", "Vacancy"])
    w.shot("add")

    # The announcement bar: the seed's, changed, taken down, and set again for the pages after.
    tid("announcement-link").click()
    expect(page.get_by_label("Link")).to_have_value("https://luma.com/pfp")
    expect(tid("back")).to_have_attribute("href", "/manage")
    w.shot("announcement")
    page.get_by_label("Text").fill("Town hall on Thursday")
    page.get_by_label("Link").fill("")
    tid("save").click()
    expect(tid("saved")).to_be_visible()
    expect(tid("announcement")).to_have_text("Town hall on Thursday")
    expect(tid("announcement").locator("a")).to_have_count(0)
    tid("take-down").click()
    expect(tid("announcement")).to_have_count(0)
    expect(tid("take-down")).to_have_count(0)
    w.shot("announcement-none")
    page.get_by_label("Text").fill("March for an AI Treaty, Saturday")
    page.get_by_label("Link").fill("https://luma.com/pfp")
    page.get_by_label("Last day").fill("2099-12-31")
    tid("save").click()
    expect(tid("announcement").locator("a")).to_have_attribute("href", "https://luma.com/pfp")

    # A stream: its form, with the admin as its lead; nothing is there before "Create stream", and then its page.
    w.home()
    tid("add-to-hub").click()
    tid("add-stream").click()
    expect(page).to_have_url(re.compile(r"/manage\?kind=stream$"))
    expect(tid("page-head")).to_contain_text("New stream")
    expect(page.get_by_label("Lead’s email")).to_have_value("admin@seed.example")
    expect(tid("discordChannel-note")).to_contain_text("The bot makes a role and a private channel named after the stream")
    expect(page.locator("main form")).to_have_count(1)
    for absent in ("applications", "manage-members", "manage-steps", "remove"):
        expect(tid(absent)).to_have_count(0)
    expect(page.get_by_label("Address", exact=True)).to_have_count(0)  # it comes from the name
    page.get_by_label("Name").fill("Phone banking")
    page.get_by_label("Commitment").fill("An evening a week")
    page.get_by_label("Description").fill("We call voters before the **primaries**.")
    w.shot("add-stream")
    # Ticked, the form loses what a stream without application has not.
    tid("open").check()
    for gone in ("Lead’s email", "Discord channel", "Application questions", "Expectations"):
        expect(page.get_by_label(gone)).to_be_hidden()
    expect(page.get_by_label("Instructions")).to_be_visible()
    w.shot("add-stream-open")
    tid("open").uncheck()
    expect(page.get_by_label("Lead’s email")).to_be_visible()
    tid("back").click()  # leaving the form leaves nothing behind
    expect(tid("page-head")).to_contain_text("Add to the hub")
    w.home()
    expect(tid("card-phone-banking")).to_have_count(0)
    w.goto("/manage?kind=stream")
    page.get_by_label("Name").fill("Phone banking")
    page.get_by_label("Commitment").fill("An evening a week")
    tid("create").click()
    expect(page).to_have_url(re.compile(r"/s/phone-banking$"))
    expect(tid("page-head")).to_contain_text("An evening a week")
    expect(tid("lead")).to_have_text("Pat Morgan")
    expect(tid("page-head").get_by_test_id("badge")).to_have_text("Joined")
    expect(tid("page-head").get_by_test_id("open-discord")).to_have_text("Open Discord")  # a lead who has connected; no channel yet
    expect(tid("about").locator("summary")).to_be_visible()
    w.shot("stream-created")
    tid("leave").locator("summary").click()
    expect(tid("leave-lead")).to_have_text("You lead Phone banking. To leave, name another lead in Manage first.")
    tid("manage").click()
    expect(tid("manage-members").locator("li")).to_contain_text(["Pat Morgan · lead"])
    expect(tid("manage-step")).to_have_count(0)
    expect(page.get_by_label("Lead’s email")).to_have_value("admin@seed.example")
    expect(page.get_by_label("Address", exact=True)).to_have_value("phone-banking")
    w.shot("manage-new")

    # Its lead, by their address: nobody the hub has not heard of; whoever it is becomes a member. Why a value was
    # not taken stands in Admin, where the page opens.
    page.get_by_label("Lead’s email").fill("nobody@seed.example")
    tid("save").click()
    expect(tid("admin").get_by_test_id("notice")).to_have_text("Nobody has signed up with that email.")
    expect(tid("admin").get_by_test_id("notice")).to_be_in_viewport()
    w.shot("manage-unknown-lead")
    page.get_by_label("Lead’s email").fill("Member@seed.example")
    page.get_by_label("Address", exact=True).fill("town-halls")
    tid("save").click()
    expect(tid("notice")).to_have_text("Another page has that address.")
    page.get_by_label("Lead’s email").fill("")
    tid("save").click()
    expect(tid("saved")).to_have_count(0)  # the browser keeps the form: a stream has a lead
    page.get_by_label("Lead’s email").fill("Member@seed.example")
    page.get_by_label("Address", exact=True).fill("phones")
    tid("save").click()
    expect(page).to_have_url(re.compile(r"/manage/phones\?saved=1$"))
    tid("back").click()
    expect(page).to_have_url(re.compile(r"/s/phones$"))
    expect(tid("page-head")).to_contain_text("Phone banking")
    expect(tid("lead")).to_have_text("Morgan Lee")
    tid("manage").click()
    expect(tid("manage-members").locator("li")).to_contain_text(["Morgan Lee · lead", "Pat Morgan"])
    # Remove (rule 19): none beside the lead; the admin, who led it before, removes themselves.
    expect(tid("manage-member").filter(has_text="Morgan Lee").get_by_test_id("remove-member")).to_have_count(0)
    pat = tid("manage-member").filter(has_text="Pat Morgan")
    pat.get_by_test_id("remove-member").locator("summary").click()
    expect(pat.get_by_test_id("remove-member-confirm")).to_have_text("Remove Pat Morgan")
    w.shot("manage-remove-self")
    pat.get_by_test_id("remove-member-confirm").click()
    expect(page).to_have_url(re.compile(r"/manage/phones#members$"))
    expect(tid("manage-member")).to_have_count(1)

    # The Discord channel: the field takes the link or the id of a channel that exists, and says why not.
    page.get_by_label("Discord channel").fill("phone-banking")
    tid("save").click()
    expect(tid("admin").get_by_test_id("notice")).to_have_text("That is no channel’s link or ID. In Discord, right-click the channel and choose Copy Link.")
    expect(page.get_by_label("Discord channel")).to_have_value("")
    w.shot("manage-channel-refused")
    page.get_by_label("Discord channel").fill("https://discord.com/channels/100000000000000000/100000000000000009")
    page.get_by_label("Lead’s email").fill("nobody@seed.example")
    tid("save").click()  # each value that was not taken (without a Discord server, none answers)
    expect(tid("admin").get_by_test_id("notice")).to_have_text(["Nobody has signed up with that email.", "Discord did not answer. Try again."])
    w.home()
    # Out of Phone banking, the admin finds it to join again.
    assert w.cards("join-stream") == ["card-campus-groups", "card-op-eds", "card-phones", "card-social-media"], w.cards("join-stream")
    assert w.cards("yours") == ["card-getting-started", "card-town-halls"], w.cards("yours")

    # A lead nobody has signed up as: the stream is there all the same, led by the admin, and its Manage says so.
    w.goto("/manage?kind=stream")
    page.get_by_label("Name").fill("Letters")
    page.get_by_label("Lead’s email").fill("nobody@seed.example")
    tid("create").click()
    expect(page).to_have_url(re.compile(r"/manage/letters\?error=new-lead#admin$"))
    expect(tid("admin").get_by_test_id("notice")).to_have_text("Nobody has signed up with the lead’s email you gave: you lead the stream until you name somebody who has.")
    expect(page.get_by_label("Lead’s email")).to_have_value("admin@seed.example")
    w.shot("manage-created-unknown-lead")

    # A local group needs its ZIP code, and a lead, the admin unless they name another; with it, it is on the list of
    # all local groups.
    w.home()
    tid("add-to-hub").click()
    tid("add-local_group").click()
    expect(tid("page-head")).to_contain_text("New local group")
    expect(page.get_by_label("Lead’s email")).to_have_value("admin@seed.example")
    expect(page.get_by_label("Instructions")).to_have_count(0)
    page.get_by_label("Name").fill("Ann Arbor")
    page.get_by_label("Place").fill("Ann Arbor, MI")
    tid("create").click()
    expect(page).to_have_url(re.compile(r"/manage\?kind=local_group$"))  # the browser keeps the form until the ZIP code is there
    page.get_by_label("ZIP code").fill("48104")
    page.get_by_label("Meeting rhythm").fill("First Monday of the month, 7 pm")
    w.shot("add-group")
    tid("create").click()
    expect(page).to_have_url(re.compile(r"/g/ann-arbor$"))
    expect(tid("page-head")).to_contain_text("First Monday of the month, 7 pm")
    expect(tid("lead")).to_have_text("Pat Morgan")
    expect(tid("badge")).to_have_text("Joined")
    w.goto("/groups")
    expect(tid("card-ann-arbor")).to_contain_text("Ann Arbor, MI")

    # A vacancy has neither members nor steps nor a lead nor a channel.
    w.home()
    tid("add-to-hub").click()
    tid("add-vacancy").click()
    expect(tid("page-head")).to_contain_text("New vacancy")
    for absent in ("ZIP code", "Expectations", "Instructions", "Lead’s email", "Discord channel"):
        expect(page.get_by_label(absent)).to_have_count(0)
    page.get_by_label("Name").fill("Volunteer onboarding")
    page.get_by_label("Commitment").fill("10+ hours a week")
    page.get_by_label("Description").fill("Welcome new volunteers on a call.")
    page.get_by_label("Application questions").fill("What have you run before?\n\nA link to your calendar (optional)")
    tid("hide").check()
    w.shot("add-vacancy")
    tid("create").click()
    expect(page).to_have_url(re.compile(r"/v/volunteer-onboarding$"))
    expect(tid("page-head").get_by_test_id("hidden")).to_be_visible()  # hidden from its first moment
    tid("manage").click()
    for absent in ("manage-members", "manage-steps"):
        expect(tid(absent)).to_have_count(0)
    expect(page.get_by_label("Lead’s email")).to_have_count(0)
    tid("hide").uncheck()
    tid("save").click()
    expect(tid("saved")).to_be_visible()
    w.shot("manage-vacancy")
    w.goto("/apply/volunteer-onboarding")  # the questions typed into the form are what its apply page asks
    expect(tid("answer")).to_have_count(2)
    expect(page.get_by_label("What have you run before?")).to_have_attribute("required", "")
    expect(page.get_by_label("A link to your calendar (optional)")).not_to_have_attribute("required", "")
    w.goto("/vacancies")
    assert w.cards() == ["card-media-outreach", "card-volunteer-onboarding"], w.cards()

    # And out of the hub again, each to the list it was on.
    for path, back, gone in (
        ("/manage/volunteer-onboarding", r"/vacancies$", "card-volunteer-onboarding"),
        ("/manage/ann-arbor", r"/groups$", "card-ann-arbor"),
        ("/manage/phones", r"/$", "card-phones"),
        ("/manage/letters", r"/$", "card-letters"),
        ("/manage/media-outreach", r"/vacancies$", "card-media-outreach"),
    ):
        w.goto(path)
        tid("remove").locator("summary").click()
        tid("remove-confirm").click()
        expect(page).to_have_url(re.compile(back))
        expect(tid(gone)).to_have_count(0)
    # The last vacancy is gone: the list says what to expect (Start a local group is none of them).
    expect(tid("no-vacancies")).to_have_text("We’re currently planning which vacancies to open. Please check back in a week or so.")
    w.shot("vacancies-none")
    w.lost = True
    w.goto("/s/phones")
    expect(tid("page-head")).to_contain_text("Page not found")
    w.lost = False


def leaver(w):
    """Last, since it deletes a person: Jordan, the newcomer, deletes their account from their profile (rule 20), after
    a step that says what goes. Signed out, and nobody with their address is left."""
    page, tid = w.page, w.tid
    w.sign_in("new")
    tid("me").click()
    tid("delete-account").click()
    expect(tid("page-head")).to_contain_text("Delete your account")
    expect(tid("delete-form")).to_contain_text("It also takes you off our newsletter.")
    expect(tid("delete-discord")).to_have_count(0)  # never connected
    w.shot("delete-account")
    page.get_by_role("link", name="Cancel").click()
    expect(page).to_have_url(URL + "/me")
    tid("delete-account").click()
    tid("delete-confirm").click()
    expect(page).to_have_url(URL + "/sign-in?deleted=1")
    expect(tid("sign-in-status")).to_have_text("Your account has been deleted.")
    expect(tid("sign-up")).to_have_count(0)
    w.shot("account-deleted")
    w.goto("/me")
    expect(page.get_by_role("button", name="Email me a sign-in link")).to_be_visible()  # the cookie is gone
    gone = subprocess.run(["npm", "run", "-s", "sign-in-link", "--", "new@seed.example"], capture_output=True, text=True)
    assert gone.returncode != 0, "new@seed.example is still in the hub"


def run(browser, width, options):
    npm("seed")
    shots, errors = [0], []

    signed_out = Walk(browser, width, options, shots, errors)
    signed_out.goto("/")
    expect(signed_out.page.get_by_role("button", name="Email me a sign-in link")).to_be_visible()
    # Whoever has not signed up finds the website's form, below the form and below its answer,
    # which is the same for an address nobody has (Spec 5).
    expect(signed_out.tid("sign-up").locator("a")).to_have_attribute("href", "https://peopleforapause.org/join/")
    signed_out.shot("sign-in")
    signed_out.page.get_by_label("Email").fill("nobody@seed.example")
    signed_out.page.get_by_role("button", name="Email me a sign-in link").click()
    expect(signed_out.tid("sign-in-status")).to_have_text("Check your inbox.")
    expect(signed_out.tid("sign-up")).to_be_visible()
    signed_out.shot("sign-in-sent")
    # A link into the hub meets the sign-in page, which keeps where it pointed; never another site.
    signed_out.goto("/manage/town-halls")
    expect(signed_out.page).to_have_url(URL + "/sign-in?next=%2Fmanage%2Ftown-halls")
    expect(signed_out.page.locator("input[name=next]")).to_have_value("/manage/town-halls")
    signed_out.goto("/sign-in?next=https%3A%2F%2Fexample.org%2F")
    expect(signed_out.page.locator("input[name=next]")).to_have_value("/")
    signed_out.close()

    for walk in (newcomer, far_away, applicant, member, lead, admin, leaver):
        w = Walk(browser, width, options, shots, errors)
        walk(w)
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
