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
`checks`. Whoever is in the hub has the frame's tabs on every page, and nobody else has (Spec 6). Then `story` goes
the way into the hub, saved for real: applying, an admin's Accept, the invitation's one button, a direct link signed
in and signed out, the request at the end of the trial month, taking a person out and its Undo. `people` goes People
and profiles and Resources (Spec 14.5, 16): the filters, a profile from People, Edit, an admin's view of a profile,
and an admin's Edit of Resources.
Fails (exit 1) on any of these. Needs Python Playwright with Chromium.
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

# Who is in the hub, of the states in `CAST`: they have the tabs. Everybody else has their way in, and nothing else.
OUTSIDE = {"new", "waiting", "invited", "before-switch", "rejected"}

# The pages each of the seed's people opens, by their state in `CAST`; "*" is everyone's: `/` opens Projects for
# whoever is in the hub, and leads everybody else to their way in (the application, the waiting page, the page with
# the one button). Behind the tabs are still the pages of before v2 on v2's data, until v2's own are built.
PAGES = {
    "*": ["/"],
    "new": ["/me/delete"],
    "accepted": ["/people", "/me"],
    "direct-link": ["/apply", "/me"],
    "active": [
        "/me",
        "/me/edit",
        "/teams",
        "/people",
        "/resources",
        "/s/get-started",
        "/s/get-started/2",
        "/g/asheville",
        "/g/comms",
        "/s/newsletter",
    ],
    "member": ["/s/talk-to-friends", "/s/talk-to-friends/1", "/g/greenville", "/v/start-a-local-group"],
    "team-lead": ["/manage/community-engagement"],
    "creator": ["/s/t-shirts-and-stickers", "/g/boise"],
    "group-lead": ["/manage/greenville"],
    "admin": [
        "/people",
        "/resources",
        "/resources/edit",
        "/applications",
        "/direct-links",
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


# What `/` shows to each state that the way in has something for: the test id that has to be there.
WAY_IN = {
    "new": "application",
    "before-switch": "application",
    "rejected": "application",
    "waiting": "waiting-status",
    "invited": "join-hub",
    "direct-link": "answers-callout",
    "month-end": "month-end",
    "requested": "month-requested",
}


def checks(w, state, path):
    """What a page has to show beyond the frame: an item adds its own here, by state and page."""
    # Spec 6: the tabs for whoever is in the hub, and for nobody else; before acceptance, the way out at the foot.
    expect(w.tid("tabs")).to_have_count(0 if state in OUTSIDE else 1)
    if state in OUTSIDE:
        expect(w.tid("me")).to_have_count(0)
        expect(w.tid("feedback-button")).to_have_count(0)
        if path == "/":
            expect(w.tid("sign-out")).to_be_visible()
            expect(w.tid("delete-account")).to_be_visible()
    if path == "/" and state in WAY_IN:
        expect(w.tid(WAY_IN[state])).to_be_visible()
    if path == "/" and state not in ("direct-link", "invited", *OUTSIDE):
        expect(w.tid("answers-callout")).to_have_count(0)
    if state == "before-switch" and path == "/":
        # Spec 11: the application, filled in from the onboarding's answers.
        expect(w.tid("about")).not_to_be_empty()
        expect(w.page.locator("input[name=other]")).to_have_value("Handing out flyers at the plant gate.")
    if state == "active" and path == "/":
        expect(w.tid("card-get-started")).to_be_visible()
        expect(w.tid("month-end")).to_have_count(0)
    if state == "admin" and path == "/applications":
        expect(w.tid("hub-application")).to_have_count(1)
        expect(w.tid("member-request")).to_have_count(1)
        expect(w.tid("decided-request").first).to_be_visible()
    if state == "admin" and path == "/direct-links":
        expect(w.tid("link")).to_have_count(3)
        expect(w.tid("end-link")).to_have_count(1)
        expect(w.tid("came-in")).to_contain_text("Isaac Brennan")
    if path == "/people":
        # Spec 16: everyone in the hub, nearest first, never an email address; Discord names to whoever has connected.
        expect(w.tid("person").first).to_be_visible()
        expect(w.page.get_by_text("@seed.example")).to_have_count(0)
        if state == "accepted":
            expect(w.tid("discord-name")).to_have_count(0)
        else:
            expect(w.tid("discord-name").first).to_be_visible()
        if state == "active":
            expect(w.tid("person").first.get_by_test_id("place")).to_contain_text("Asheville, NC")
    if path == "/me":
        expect(w.tid("email")).to_have_count(0)
        if state == "active":
            expect(w.tid("place")).to_have_text("Asheville, NC")
            expect(w.tid("standing")).to_have_text("Trial member")
            expect(w.tid("profile-teams")).to_contain_text("Comms team")
            expect(w.tid("profile-teams")).to_contain_text("Application sent")
        if state == "direct-link":
            expect(w.tid("profile-about")).to_have_count(0)
    if path == "/me/edit":
        # P 20: the application's questions, but not the one on events.
        expect(w.tid("interests")).to_be_visible()
        expect(w.tid("event")).to_have_count(0)
    if path == "/resources":
        expect(w.tid("resource-group").first).to_be_visible()
        expect(w.tid("edit-resources")).to_have_count(1 if state == "admin" else 0)
    if path == "/resources/edit":
        expect(w.tid("resources-text")).not_to_be_empty()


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
        expect(self.page).not_to_have_url(re.compile("/sign-in"))
        expect(self.tid("home")).to_be_visible()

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


def story(browser, width, options, shots, errors, emails):
    """The way into the hub, saved for real (Spec 6 to 11), on the seed as the pages above left it."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # Applying: a form without a tag comes back, with what was typed; complete, it waits.
    new = walk("new")
    new.goto("/people")
    expect(new.page).to_have_url(URL + "/apply")
    new.tid("about").fill("I teach music in Tulsa.")
    new.tid("why").fill("My students.")
    new.tid("experience").fill("None.")
    new.tid("hours").get_by_text("2–5 hours").click()
    new.tid("event").get_by_text("Yes").click()
    new.page.locator("input[name=which-event]").fill("The march in Tulsa")
    new.tid("commitment").check()
    new.tid("apply").click()
    expect(new.tid("notice")).to_be_visible()
    expect(new.tid("about")).to_have_value("I teach music in Tulsa.")
    new.shot("story-application-without-a-tag")
    new.tid("interests").get_by_text("Organizing events").click()
    new.tid("commitment").check()
    new.tid("apply").click()
    expect(new.tid("waiting-status")).to_be_visible()

    # An admin reads it with all it says, and accepts: a trial member, with the tabs.
    admin = walk("admin")
    admin.goto("/applications")
    application = admin.tid("hub-application").filter(has_text="Olivia Hartman")
    expect(application).to_contain_text("The march in Tulsa")
    expect(application).to_contain_text("olivia@seed.example")
    application.get_by_test_id("accept").click()
    expect(admin.tid("hub-application").filter(has_text="Olivia Hartman")).to_have_count(0)
    expect(admin.tid("decided-request").filter(has_text="Olivia Hartman")).to_contain_text("Accepted")
    new.goto("/")
    expect(new.page).to_have_url(URL + "/projects")
    expect(new.tid("tabs")).to_be_visible()
    expect(new.tid("answers-callout")).to_have_count(0)
    new.close()

    # Invited at the switch: one button, and on to the page that was asked for; then the callout.
    invited = walk("invited")
    invited.goto("/g/madison")
    expect(invited.page).to_have_url(URL + "/join?next=%2Fg%2Fmadison")
    invited.tid("join-hub").click()
    expect(invited.page).to_have_url(URL + "/g/madison")
    invited.goto("/")
    expect(invited.tid("answers-callout")).to_be_visible()
    invited.tid("answer").click()
    expect(invited.tid("commitment")).to_have_count(0)
    invited.shot("story-invited-answers")
    invited.close()

    # A direct link, signed in: one button, a trial member at once, and on to its page.
    before = walk("before-switch")
    before.goto("/join/seed-lobbying-workshop")
    before.shot("story-direct-link-signed-in")
    before.tid("join-hub").click()
    expect(before.page).to_have_url(URL + "/s/meet-your-representative")
    expect(before.tid("tabs")).to_be_visible()
    before.goto("/join/seed-lobbying-workshop")
    expect(before.page).to_have_url(URL + "/s/meet-your-representative")
    before.close()
    # Signed out: name, email, ZIP code, and the same answer for every address. One that has ended lets nobody in.
    visitor = Walk(browser, width, options, shots, errors)
    visitor.goto("/join/seed-lobbying-workshop")
    visitor.page.locator("input[name=name]").fill("Nora Feld")
    visitor.page.locator("input[name=email]").fill(f"nora-{width}@seed.example")
    visitor.page.locator("input[name=zip]").fill("29601")
    visitor.tid("join-hub").click()
    expect(visitor.tid("link-sent")).to_be_visible()
    visitor.shot("story-direct-link-sent")
    visitor.close()
    rejected = walk("rejected")
    rejected.goto("/join/seed-volunteer-form")
    expect(rejected.tid("link-ended")).to_be_visible()
    expect(rejected.tid("join-hub")).to_have_count(0)
    rejected.close()

    # The end of the trial month: the box sends the request, and an admin makes a member.
    month = walk("month-end")
    month.goto("/")
    month.tid("renew").check()
    month.tid("stay-on").click()
    expect(month.tid("month-requested")).to_be_visible()
    month.close()
    admin.goto("/applications")
    admin.tid("member-request").filter(has_text="Hannah Brandt").get_by_test_id("accept").click()
    expect(admin.tid("decided-request").filter(has_text="Hannah Brandt")).to_contain_text("Made a member")
    admin.shot("story-admin-decided")

    # An admin takes a person out of the hub, on their profile; Undo puts the decision back before the admins.
    admin.tid("decided-request").filter(has_text="Marcus Ellery").get_by_role("link", name="Marcus Ellery").click()
    admin.tid("take-out").locator("summary").click()
    admin.shot("story-admin-take-out")
    admin.tid("take-out-confirm").click()
    expect(admin.tid("taken-out")).to_be_visible()
    expect(admin.tid("take-out")).to_have_count(0)
    out = walk("accepted-nearby")
    out.goto("/people")
    expect(out.page).to_have_url(URL + "/apply")
    expect(out.tid("tabs")).to_have_count(0)
    out.close()
    admin.goto("/applications")
    admin.tid("decided-request").filter(has_text="Marcus Ellery").get_by_test_id("undo-request").click()
    expect(admin.tid("hub-application").filter(has_text="Marcus Ellery")).to_be_visible()
    admin.close()


def people(browser, width, options, shots, errors, emails):
    """People, profiles and Resources, saved for real (Spec 14.5, 16), on the seed as the pages above left it."""

    def walk(state):
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(emails[state])
        return w

    # The filters, a form the server answers, folded on a phone: whoever picked any of the interests, with the hours.
    active = walk("active")
    active.goto("/people")
    if width == "phone":
        expect(active.tid("filters")).to_be_hidden()
        active.tid("filters-toggle").click()
    active.tid("filter-interests").get_by_text("Graphic design").click()
    active.tid("filter-hours").get_by_text("2 or more").click()
    active.tid("filter").click()
    expect(active.page).to_have_url(URL + "/people?interests=design&hours=from_2_to_5")
    expect(active.tid("people-count")).to_contain_text(" of ")
    rows = active.tid("person")
    expect(rows.first).to_be_visible()
    for row in rows.all():
        expect(row.get_by_test_id("interests")).to_contain_text("Graphic design")
        expect(row).not_to_contain_text("1–2 hours")
    active.shot("story-people-filtered")
    # A row opens the profile, with the miles from the reader and no email address.
    rows.first.get_by_role("link").click()
    expect(active.page).to_have_url(re.compile(r"/people/[0-9a-f-]{36}$"))
    expect(active.tid("place")).to_contain_text("mi from you")
    expect(active.tid("email")).to_have_count(0)
    expect(active.tid("take-out")).to_have_count(0)
    active.shot("story-profile")
    # Resources' form is for admins alone (asked without the page, whose console would report the 404).
    assert active.context.request.get(URL + "/resources/edit").status == 404
    active.close()

    # Edit: the answers, saved; without a tag the rest is saved and the form comes back.
    carmen = walk("accepted")
    carmen.goto("/me/edit")
    carmen.page.locator("input[name=other]").fill("Spanish translations")
    carmen.tid("interests").get_by_text("Video").click()
    carmen.tid("save-profile").click()
    expect(carmen.page).to_have_url(URL + "/me")
    expect(carmen.tid("something-else")).to_have_text("Spanish translations")
    expect(carmen.tid("interests")).to_contain_text("Video")
    carmen.goto("/me/edit")
    picked = carmen.tid("interests").locator("label:has(input:checked)")
    while picked.count() > 0:
        picked.first.click()
    carmen.tid("experience").fill("I ran the books for a campaign.")
    carmen.tid("save-profile").click()
    expect(carmen.page).to_have_url(URL + "/me/edit?error=1")
    expect(carmen.tid("notice")).to_be_visible()
    expect(carmen.tid("experience")).to_have_value("I ran the books for a campaign.")
    expect(carmen.tid("interests").locator("input:checked")).to_have_count(3)
    carmen.shot("story-edit-without-a-tag")
    carmen.close()

    # An admin: the email address on a profile, and the way out of the hub; the old address leads there.
    admin = walk("admin")
    admin.goto("/people")
    admin.tid("person").filter(has_text="Carmen Ortiz").get_by_role("link").click()
    expect(admin.tid("email")).to_have_text("carmen@seed.example")
    expect(admin.tid("take-out")).to_be_visible()
    admin.shot("story-admin-profile")
    profile = admin.page.url[len(URL) :]
    admin.goto(profile.replace("/people/", "/p/"))
    expect(admin.page).to_have_url(URL + profile)
    # Whoever is not in the hub reads nobody's profile.
    outside = walk("rejected")
    outside.goto(profile)
    expect(outside.page).to_have_url(URL + "/apply")
    outside.close()
    # Resources: one markdown text, its headings the cards.
    admin.goto("/resources")
    admin.tid("edit-resources").click()
    text = admin.tid("resources-text")
    text.fill(text.input_value() + "\n\n### Fundraising\n\n- [Asking friends](https://example.com/docs/asking)")
    admin.tid("save").click()
    expect(admin.page).to_have_url(URL + "/resources")
    expect(admin.tid("resource-group").filter(has_text="Fundraising")).to_contain_text("Asking friends")
    admin.shot("story-admin-resources")
    admin.close()


def run(browser, width, options):
    cast = json.loads(npm("seed", "--", "--json"))
    unknown = set(PAGES) - {"*"} - {person["state"] for person in cast}
    assert not unknown, f"PAGES names states the seed has not: {unknown}"
    shots, errors = [0], []

    # Signed out: the sign-in page, where every address of the hub leads; and a direct link's page (Spec 8), one that
    # lets people in and one an admin has ended.
    signed_out = Walk(browser, width, options, shots, errors)
    signed_out.goto("/")
    expect(signed_out.page).to_have_url(URL + "/sign-in")
    signed_out.shot("signed-out")
    signed_out.goto("/join/seed-lobbying-workshop")
    expect(signed_out.tid("join-hub")).to_be_visible()
    expect(signed_out.page.get_by_text("Lobbying workshop")).to_have_count(0)
    signed_out.shot("signed-out-direct-link")
    signed_out.goto("/join/seed-volunteer-form")
    expect(signed_out.tid("link-ended")).to_be_visible()
    signed_out.shot("signed-out-direct-link-ended")
    signed_out.close()

    for person in cast:
        state = person["state"]
        w = Walk(browser, width, options, shots, errors)
        w.sign_in(person["email"])
        for path in PAGES["*"] + PAGES.get(state, []):
            w.goto(path)
            expect(w.tid("home")).to_be_visible()
            checks(w, state, path)
            w.shot(f"{state}{path.rstrip('/').replace('/', '-') or '-home'}")
        w.close()

    emails = {person["state"]: person["email"] for person in cast}
    story(browser, width, options, shots, errors, emails)
    people(browser, width, options, shots, errors, emails)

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
