# pfp-hub, branch `messaging-prototype`

A click-through prototype of messaging in the People for a Pause volunteer hub, for the core team to look at before messaging is specced and built. Every page is built ahead of time from one module of invented data: no database, no sign-in, no server, and nothing is saved or sent. What it has to show and why: the shared vault's project `,create messaging prototype` (its Spec; "Spec N" below is that one).

Live: https://simonskade1.github.io/pfp-hub-messaging-prototype/

Cut on 2026-11-29 from `v2-prototype` (the hub v2 prototype, whose branch and site stay as they are), with `main`'s look of 2026-11-28: `app/globals.css`, `components/ui.tsx` and `icon.tsx` are `main`'s, and `components/hub-frame.tsx` is `main`'s top bar without its database (no theme switch: it keeps its choice in a cookie). Of v2's pages none is kept; the pages around Messages are added as the Spec asks for them.

## Run and publish

Needs Node 24.

```sh
npm install
npm run dev            # http://localhost:3000/pfp-hub-messaging-prototype/
npm run check          # types, lint, format
npm run publish-site   # push the branch, build, publish, wait until the site serves the build
python3 scripts/check.py   # walk the published site: every page of every state, both widths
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
| `new` | Tom Becker, just accepted, in no team: Messages empty; a DM with Keisha that starts with the rally's card |

Messages (all built): `messages` (the list), `messages/threads`, `messages/<group slug>` (a channel), `messages/<group slug>/<message id>` (a thread, for every message of a channel), `messages/dm/<person id>` (a DM, with everyone: one that has no message yet shows in no list). `/<state>/` opens `messages` too. The addresses come from `lib/links.ts`.

## How a page is made

1. **The table**: `pagesOf(state)` in `app/pages.tsx` says which pages a state has and what stands at each. From it come the one route (`app/[state]/[[...page]]/page.tsx`), the prototype's bar (`components/prototype-bar.tsx`: from a page to the same page in another state, else the nearest above it), and `pages.json`, which the check walks.
2. **Messages is one page in the browser**: `screens/messages.tsx` renders `components/messages/app.tsx`, a client component that reads the address and moves between Messages' addresses with `history.pushState` (Next keeps `usePathname` in step), so that what is sent, edited, deleted, reacted and read stays until a reload. Each address is still a page of its own, so that a link or a reload opens it. Messages fills the window below the top bar and its panes scroll (the route's `fill`, `HubFrame`'s `fill`).
3. **Links to the pages around Messages** (a person, a team, a project, a task: `personPage`, `groupPage`, `taskPage` in `lib/links.ts`) are links only where `pagesOf` has that page (`MaybeLink` in `components/messages/parts.tsx`); so are the top bar's tabs. Adding the page makes them links.
4. **What is unread** is counted by pure functions in `world/index.ts` (`unreadIn`, `unreadReplies`, `followedThreads`, `unreadTotal`), on the server for the first paint and in the browser as the member reads; the tab's count follows through `components/messages/unread.ts`.

## The world

`world/index.ts` is the one place people, groups, tasks and messages come from: 14 people (`PEOPLE`), three groups with one channel each (`GROUPS`: the Raleigh local group; the rally, a project from the protest template with its tasks, `RALLY_TASKS`; Call your senators week, a national project anyone joins with one click, so its channel takes announcements only), the messages (`MESSAGES`: a message in a thread names its first message in `thread`; `task` makes a message the start of a task's discussion; `hub` is what the hub writes itself; `card` begins a DM from "Ask a question"), and per state what that person has read (`seen`) and their email settings that differ from the default (`notify`). `viewOf(state)` gives a page the person's conversations.

## The check

`python3 scripts/check.py [url] [out_dir]` opens every address of `pages.json` at laptop (1280×800) and phone width (390×844). It fails on a page that does not answer, a console error, a request that fails, a link into the site that leads to no page, and a page without the prototype's bar or without `noindex`. It writes a screenshot of each (`/tmp/pfp-hub-messaging-prototype-shots`) and runs `scripts/color_balance.py` on them. It clicks nothing. Needs Python Playwright with Chromium, numpy and Pillow.
