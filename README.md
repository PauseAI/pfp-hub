# pfp-hub, branch `messaging-prototype`

A click-through prototype of messaging in the People for a Pause volunteer hub, for the core team to look at before messaging is specced and built. Every page is built ahead of time from one module of invented data: no database, no sign-in, no server, and nothing is saved or sent. What it has to show and why: the shared vault's project `,create messaging prototype` (its Spec; "Spec N" below is that one).

Live: https://simonskade1.github.io/pfp-hub-messaging-prototype/

Cut on 2026-11-29 from `v2-prototype` (the hub v2 prototype, whose branch and site stay as they are), with `main`'s look of 2026-11-29 (its commit 5031448: a page's title in ink, no chip above it): `app/globals.css`, `components/ui.tsx` and `icon.tsx` are `main`'s, and `components/hub-frame.tsx` is `main`'s top bar without its database (no theme switch: it keeps its choice in a cookie). Of v2's pages none is kept. The pages around Messages are built new after `main`'s (each file names the one it follows), with what messaging adds to them and little else of the hub: no Manage, no forms, no Resources, no Discord.

## Run and publish

Needs Node 24.

```sh
npm install
npm run dev            # http://localhost:3000/pfp-hub-messaging-prototype/
npm run check          # types, lint, format
npm run publish-site   # push the branch, build, publish, wait until the site serves the build
python3 scripts/check.py   # walk the published site: every page of every state, both widths
python3 scripts/interact.py # click through what responds on the published site, both widths
python3 scripts/screens.py # the screenshots of the vault's note "messaging prototype, screens"
```

Before publishing, the same check on this machine: `npm run build`, then serve `out/` below the site's base path and point the check at it.

```sh
mkdir -p /tmp/site && ln -sfn "$PWD/out" /tmp/site/pfp-hub-messaging-prototype && python3 -m http.server -d /tmp/site 8765 &
python3 scripts/check.py http://localhost:8765/pfp-hub-messaging-prototype
```

1. **Publish** (`scripts/publish.sh`): refuses a tree with uncommitted changes, pushes `HEAD` to `messaging-prototype` on `origin` (never forced), runs `next build` (the static export lands in `out/`), and makes `out/` the one commit of the public repository `SimonSkade1/pfp-hub-messaging-prototype`, whose `main` GitHub Pages serves. The script ends when the site serves the new build (it reads `pages.json` there).
2. **The site's address** is the public repository's name: `basePath` in `next.config.ts` and `BASE_PATH` in `lib/links.ts`. The pages carry `noindex` (`app/layout.tsx`).
3. Set up once, on 2026-11-29: `gh repo create SimonSkade1/pfp-hub-messaging-prototype --public`, a first publish, then `gh api -X POST repos/SimonSkade1/pfp-hub-messaging-prototype/pages -f 'source[branch]=main' -f 'source[path]=/'`.

## Limits

1. Nothing of this goes to `main`, and no pull request is opened against it.
2. No command here touches the hub's hosting, its database, or any service that sends email or messages; no secret, no `.env`.
3. Every person is invented. Towns are real. Links out of the hub open nothing.

## Addresses

An address is `/<state>/<page>/`; `/` lists the states. The three states are three people at one moment, Sunday 2026-11-29, 7:30 PM (`NOW`), switched in the prototype's bar:

| State | Who |
| --- | --- |
| `member` | Dana Ruiz, some weeks in: the Raleigh group, the rally, the national call week, three DMs, something unread of each kind |
| `lead` | Keisha Brown, who leads the rally: her announcement, Marcus joining, Jamal's question, Delete on every message of her channel |
| `new` | Tom Becker, just accepted, in no team: Messages empty; "Ask a question" on the rally's and the Raleigh group's page; Get started with "Ask the PFP team" |

Messages (Spec 5–14, 19): `messages` (the list), `messages/threads`, `messages/<group slug>` (a channel), `messages/<group slug>/<message id>` (a thread, for every message of a channel), `messages/dm/<person id>` (a DM, with everyone: one that has no message yet shows in no list), and `messages/dm/<lead's id>/<group slug>`: that DM as "Ask a question" opens it, with the card of the team or project the next message is about (for every group the person is not in). `/<state>/` opens `messages` too.

The pages around Messages (Spec 15–18), in every state:

| Address | What messaging adds |
| --- | --- |
| `projects`, `teams` | nothing: the way to the pages below |
| `teams/raleigh`, `projects/raleigh-rally`, `projects/call-your-senators` | for a member the channel's last three messages with "Open channel"; for anyone else "Ask a question" beside the way in, where there is a lead; "Message" (an icon) beside each member; on the rally a count on each task that has a discussion, for its members |
| `projects/raleigh-rally/tasks/<task>` | for the project's members "Discussion (n)" at the foot: the thread as the channel has it, with the box to answer; a task without one gets its first message there |
| `projects/get-started`, `projects/get-started/5` | the step "Ask the PFP team" where the step that connected Discord stood; the only step with a page |
| `people`, `people/<id>` | "Message" on every row and beside a profile's name |
| `me` | "Email me about": every channel with its choice (the one in the channel's header), and the direct messages, which always come |

The emails (Spec 13), as pages without the hub's frame, for whoever got one: `member/emails/unread` and `lead/emails/unread` (what had been unread for ten minutes), `lead/emails/digest` (the daily digest). The site's root lists them.

The addresses come from `lib/links.ts`.

## How a page is made

1. **The table**: `pagesOf(state)` in `app/pages.tsx` says which pages a state has and what stands at each. From it come the one route (`app/[state]/[[...page]]/page.tsx`), the prototype's bar (`components/prototype-bar.tsx`: from a page to the same page in another state, else the nearest above it), and `pages.json`, which the check walks.
2. **Messages is one page in the browser**: `screens/messages.tsx` renders `components/messages/app.tsx`, a client component that reads the address and moves between Messages' addresses with `history.pushState` (Next keeps `usePathname` in step). Each address is still a page of its own, so that a link or a reload opens it; a thread that began since the page was loaded has none. Messages fills the window below the top bar and its panes scroll (the route's `fill`, `HubFrame`'s `fill`).
3. **What was sent, changed, read and set** since the page was loaded is kept in the browser's memory, per state (`components/messages/store.ts`, `useMessaging`). Everything that shows messages reads it: Messages, the count beside its tab, a channel on its group's page (`channel-preview.tsx`), a task's discussion and the counts in the list of tasks (`discussion.tsx`), the profile's list (`notify.tsx`). So a reply written on a task's page is in the channel's thread, and a choice made in a channel's header is on the profile, until a reload.
4. **A page around Messages** is a server component in `screens/` that gets the view and puts those client pieces where they belong. A button that would save something outside messaging (Join, Take this task, Mark done) does nothing. The top bar's tab is a link where `pagesOf` has its page: Resources has none.
5. **What is unread** is counted by pure functions in `world/index.ts` (`unreadIn`, `unreadReplies`, `followedThreads`, `unreadTotal`), on the server for the first paint and in the browser as the member reads.

## The world

`world/index.ts` is the one place people, groups, tasks and messages come from: 14 people (`PEOPLE`, and what People and a profile say of them, `PROFILES`), three groups with one channel each (`GROUPS`: the Raleigh local group; the rally, its project, from the protest template with its tasks, `RALLY_TASKS`; Call your senators week, a national project anyone joins with one click, so its channel takes announcements only), Get started with its steps (`GET_STARTED`), the messages (`MESSAGES`: a message in a thread names its first message in `thread`; `task` makes a message the start of a task's discussion; `hub` is what the hub writes itself; `card` names the team or project a message from "Ask a question" is about), and per state what that person has read (`seen`), their email settings that differ from the default (`notify`) and when the hub last emailed them (`emailed`, `digest`). `viewOf(state)` gives a page the person's conversations.

Which email a message goes into (Spec 13) is `emailOf`: `soon`, the one email once it has been unread for ten minutes (a DM, an announcement, a mention, a reply in a thread the member wrote in or was mentioned in, an overdue task of their own), or `digest` (whatever else a channel set to "Everything" gets), or none. `unreadEmail` and `digestEmail` pick a state's last email of each kind from the messages by that rule, so the email pages show what the conversations hold.

Weekdays are 2026's: Nov 29 is a Sunday, the rally's Dec 13 too.

## The check

`python3 scripts/check.py [url] [out_dir]` opens every address of `pages.json` at laptop (1280×800) and phone width (390×844). It fails on a page that does not answer, a console error, a request that fails, a link into the site that leads to no page, and a page without the prototype's bar or without `noindex`. It writes a screenshot of each (`/tmp/pfp-hub-messaging-prototype-shots`) and runs `scripts/color_balance.py` on them: red and blue within 3 to 1 in every screenful of the hub's pages (not in the emails, which look as the hub's emails do on `main`, a red line on top and blue buttons, nor on the site's root). A page that the network drops while it loads, or of which the host answers a request with 5xx, is opened again, up to three times. It clicks nothing. Needs Python Playwright with Chromium, numpy and Pillow.

`python3 scripts/interact.py [url]` clicks through what responds (Spec 3) at both widths, as all three people: it sends, mentions, edits and deletes, opens a thread, changes the email setting, follows what was written from Messages to a project's page, a task's discussion and the profile's list and back, then "Ask a question", "Message", Get started's step, an announcement and the emails' buttons. It names the world's people and counts its messages, so it changes when the world does.

`python3 scripts/screens.py [url] [out_dir]` shoots the screens of the vault's note "messaging prototype, screens" at both widths, some after a click (a message's menu, the email setting, a task's discussion opened): its list `SCREENS` is the note's. Copy its output into the vault's `other-files/messaging prototype 2026-11-29/`.
