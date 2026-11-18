# pfp-hub, branch `v2-prototype`

A click-through prototype of version 2 of the People for a Pause volunteer hub, for the core team to look at before v2 is specced and built. Every page is built ahead of time from one module of invented data: no database, no sign-in, no server, and nothing is saved or sent. What it has to show and why: the shared vault's project `,prototype hub v2` (its Spec; "Spec N" below is that one).

Live: https://simonskade1.github.io/pfp-hub-v2-prototype/

This branch is never merged. It keeps what gives the hub its look (`app/globals.css`, the fonts, `components/ui.tsx`, `form.tsx`, `icon.tsx`, `markdown.tsx`, the frame) and has none of what a static export can't hold: the database layer, v1's routes, sign-in, emails and their tests are on `main` (the checkout beside this worktree, `../pfp-hub`; e.g. today's stream page is `../pfp-hub/components/group-view.tsx`). The real v2 copies files from here, so pages and components are written as the hub's are: server components that take their data as arguments.

## Run and publish

Needs Node 24.

```sh
npm install
npm run dev            # http://localhost:3000/pfp-hub-v2-prototype/
npm run check          # types, lint, format
npm run publish-site   # push the branch, build, publish, wait until the site serves the build
python3 scripts/check.py   # walk the published site: every page of every state, both widths
```

Before publishing, the same check on this machine: `npm run build`, then serve `out/` below the site's base path and point the check at it.

```sh
mkdir -p /tmp/site && ln -sfn "$PWD/out" /tmp/site/pfp-hub-v2-prototype && python3 -m http.server -d /tmp/site 8765 &
python3 scripts/check.py http://localhost:8765/pfp-hub-v2-prototype
```

1. **Publish** (`scripts/publish.sh`): refuses a tree with uncommitted changes, pushes `v2-prototype` to `origin`, runs `next build` (the static export lands in `out/`), and makes `out/` the one commit of the public repository `SimonSkade1/pfp-hub-v2-prototype`, whose `main` GitHub Pages serves. That repository holds the build output only and has no history: every publish replaces its one commit. The script ends when the site serves the new build (it reads `pages.json` there), usually within a minute.
   1. Two items at once: each works in a worktree of its own, on a local branch named `v2-prototype-<name>` (`git worktree add -b v2-prototype-people ../pfp-hub-v2-prototype-people origin/v2-prototype`). The script pushes that branch's head to `v2-prototype`, never forced: if the branch has moved, `git fetch && git rebase origin/v2-prototype` first. No second branch goes to GitHub. A publish replaces the whole site, so the last one has to be of the branch's head: `pages.json` at the site names the commit it serves.
   2. The check on this machine, below, with two worktrees: a folder, a port and a screenshot folder of one's own.
2. **The site's address** is the public repository's name: `basePath` in `next.config.ts`. The pages carry `noindex` (`app/layout.tsx`).
3. Set up once, on 2026-11-18: `gh repo create SimonSkade1/pfp-hub-v2-prototype --public`, a first publish, then `gh api -X POST repos/SimonSkade1/pfp-hub-v2-prototype/pages -f 'source[branch]=main' -f 'source[path]=/'`. `public/.nojekyll` keeps GitHub Pages from dropping Next's `_next/` folder.

## Limits

1. Nothing of this goes to `main`, and no pull request is opened against it. The live hub stays as it is.
2. No command here touches the hub's hosting, its database, or any service that sends email or messages; the prototype needs no secret, and no `.env` is loaded.
3. Every person is invented: names, texts, Discord names, the leads' too. Towns and ZIP codes are real.
4. Links out of the hub (Luma, Discord, Google Docs) are made up and open nothing. The one real link is the website's privacy page.

## Addresses

An address is `/<state>/<page>/` and opens the same thing for everyone. `/<state>/` is where that stage begins; `/` lists the states.

| State | Who and when | `/<state>/` opens |
| --- | --- | --- |
| `new` | Laura has signed up on the website | the welcome email; its button opens `apply` |
| `waiting` | she has applied | the page that says so |
| `accepted` | just accepted; no local team within 50 miles | the acceptance email; its button opens `projects` |
| `active` | some weeks in | `projects` |
| `month-end` | as `active`, at the end of the trial month | `projects` |
| `accepted-nearby` | Marcus, just accepted, 4 miles from Laura's community | the acceptance email |

Past acceptance every state has `projects`, `teams`, `people`, `resources` (the top bar's tabs, in this order), `me` (the volunteer's own profile, behind the initials) and `me/edit` (its form, behind Edit). Every page of Spec 10–21 is built.

Below `projects` (all built): `projects/browse` ("Browse more national projects": the projects that are listed for everyone), `projects/new` ("Create a project") and `projects/new/<template>` (the same form filled in from a template), `projects/past`, `projects/<slug>` for every project the state's volunteer may see, `projects/<slug>/<n>` for a quest's step n, and `projects/<slug>/apply` where a project is joined by application and its creator set questions. Below `people`: `people/<id>`, the profile of everyone else in the hub. Below `teams`: `teams/local` ("All local teams"), `teams/lead` ("Apply to lead a local group"), `teams/new` ("Create your local community", for whoever is in no local team), `teams/<slug>` for every team, and below a team's page what the state's volunteer can do there: `teams/<slug>/apply` where one applies and they have not, and for a member `teams/<slug>/new-project` ("Create team project"), `teams/<slug>/new-project/<template>` (the same form filled in) and, in a community, `teams/<slug>/become-a-group`. The addresses come from `lib/links.ts` (`projectPage`, `projectApplyPage`, `newProjectPage`, `stepPage`, `teamPage`, `personPage`, `EDIT_PROFILE`, `teamApplyPage`, `teamProjectPage`, `becomeGroupPage`).

## How a page is made

1. **The table**: `pagesOf(state)` in `app/pages.tsx` says which pages a state has and what stands at each: `{ teams: () => <TeamsPage view={view} /> }`. A page that depends on the world gets its entries from it (`Object.fromEntries(view.projects.map(...))`, with addresses like `projects/get-started`). Everything else follows from this table: the one route (`app/[state]/[[...page]]/page.tsx`) builds every entry, the prototype's bar switches to the same page in another state where that state has it, else to the nearest page above it (`switchTo`: from a project that only a later state has to `projects`, at last to the state's own address), and `pages.json` lists every address for the check. So a new page is one entry there, and it is in the switch and in the check.
2. **Its state and its part of the world**: the entry hands the page `view = viewOf(state)` (`world/index.ts`), or pieces of it: the volunteer (`view.me`), where they stand (`view.hub`, `view.days`, `view.monthEnd`), and what they see: `view.people` (everyone else, nearest first, with miles), `view.teams` (each with the volunteer's `role`, whether they are in it (`joined`: not with an application that only waits), its miles, lead and people), `view.projects` (each with its team and creator; a quest's `steps`, a collab's `tasks`, `members` and `docs`; and where the volunteer stands in it: `joined`, the steps `done`, the `next` one, the tasks that are `mine`; the past ones, `ended`, are among them). A page asks the view and never the state's name, so that a page is the same component in every state.
3. **The page itself** is a component in `screens/` that returns a `HubFrame` (`components/hub-frame.tsx`): `<HubFrame view={view} tab="teams" wide>`. The frame shows the tabs once `view.hub` is `accepted`, and `tab` marks the current one. Links to other pages are `at(view.state, 'teams')` (`lib/links.ts`). The two emails are pages without the hub's bar (`components/email.tsx`).
4. **Buttons** (Spec 6; `components/mock.tsx`): a button that would save something is `<Act to={at('active', 'me')} className={button.discord}>Connect Discord</Act>`. With `to` it leads to the state and page that show its result; without `to` it does nothing. Which state that is, `stateThatShows(view, shows)` says (`world/index.ts`): the state at hand if it shows the result, else the next later state of the same volunteer that does, else none. So in `accepted`, Join on Meet your representative, Mark done on Get started's first step (and "Connect Discord" there, which is what does that step) and "Create project" lead into `active`, where Laura has done these; "Take this task" and "Request to become a permanent member" lead nowhere, since no state shows them done. In Teams: "Create community" leads from `accepted` to the Asheville community in `active`; "Send application" to the Community engagement team leads to `active`, where that application waits, and to the Comms team nowhere (in `active` Laura is in it already, which is not what sending shows); Join on a community leads nowhere, since no state has that volunteer in a community they did not start. A link out of the hub is `<Out>See our events</Out>`: it looks like a link and opens nothing. Forms are no `<form>` (`FormCard`), fields can be filled in, and nothing is required, so that nobody clicking through is held up. The one exception is the application to join the hub (`components/checked-form.tsx`, a `<form>` that sends nothing): Apply leads to `waiting` only once every required field is filled in, a tag is picked and the box is ticked, and until then the browser names what is missing; whoever only clicks through takes the bar's `waiting`. What a page needs in order to be judged works in the browser: tags are picked with CSS alone (`TagPicker` in `components/form.tsx`), and so are the two fields that show only with an answer (which event, behind Yes; the questions for applicants, behind "By application"); besides the application, three things need a client component: People's filters (`components/people-filter.tsx`: it holds what is picked and shows the rows that pass, and the rows themselves are rendered by the page and handed to it), the name of a new community, which follows the town as it is typed (`components/community-fields.tsx`), and "Create from template" (`components/template-select.tsx`: picking one opens the page that has the form filled in from it).
5. **Texts** are placeholders that read like the hub's (Spec 8): short, plain, no intro or hint that the Spec does not name. A longer text (a step's how-to, a team's description) is markdown: `<Markdown state={view.state}>` (`components/markdown.tsx`), in which a link into the hub is written as the page's address within a state (`/teams`) and a link to the web opens nothing.

## The world

`world/` is the one place people, teams and projects come from; no page makes up its own.

1. `people.ts`: 17 invented people, each with their answers, when they were last active and their Discord name; the interest tags, the choices of hours and the two standings in the hub. `teams.ts`: two national teams (Comms, Community engagement; no Lobbying team for now), two local groups, two local communities, each with who is what in it (`ROLES`: a team's "Trial team member" and "Team member" are other words than the hub's "Trial member" and "Member"), what its page says to whoever may apply (`more`) and its resources where it has them; what Teams calls its local teams for whoever is in none (`LOCAL_START`, "Get started with local organizing"); and what leading a local group takes and its application asks (`LEADING`). `projects.ts`: four quests (Get started, which everyone is in; Getting started with local organizing, which nobody joins either: it comes with a local community (`enrolls`), and only whoever is in one sees it; Talk to friends about AI risk news; Meet your representative), each step with its how-to, its link to act on and its resources; eleven collabs with their tasks and members, seven of them a team's own (`team`, and not listed: joined from within the team, and talked about in the team's Discord channel), two ended (the past projects), one with questions for its applicants (`questions`); which two are recommended, and which one everyone starts in; and the templates a project can be created from (`TEMPLATES`: Flyering, Tabling, Movie night, each with its tasks and its how-to), picked in the form's first field. `resources.ts`: the Google Docs that steps, collabs and teams link, by a key (`DOCS`): a doc that several pages name is one entry; the groups of the Resources page, which name some of them, and its one tool.
2. It has two moments (`late` on a person, team or project marks what exists only in the later one). Early (`new`, `waiting`, `accepted`): Laura has done nothing yet. Later (`active`, `month-end`, `accepted-nearby`): she has started People for a Pause Asheville, which Hannah, Curtis and Priya joined, is two steps into Meet your representative and into the quest that came with her community, is a trial team member of the Comms team with a task in its Newsletter, waits on her application to the Community engagement team, has started the community's Movie night from a template, and has a project of her own that waits for approval; and Marcus, 4 miles from that community, has just been accepted.
3. `index.ts`: the states (`STATES`: who, which moment, days since acceptance, which quests they are in and which steps of each are done) and `viewOf`. Who is in a collab and whose a task is, the collab says itself. Miles are real: between the ZIP codes' centers (`lib/zip.ts`). A slug that names nothing fails the build. A person's `discord` is null in a view until they have joined our Discord, Get started's first step: of the two volunteers the states say when, everyone else has.
4. The geography is chosen so that the states show what they should: Laura (ZIP 28804) has no local team within `NEARBY_MILES` (the Greenville group is 51 miles away); the Asheville community (28801) is 4 miles from Marcus (28806), and the Greenville group 47. Check the miles again after changing a ZIP code.
5. `TODAY` is the one day it is. What the pages after the first build item show beyond this is added here: a step's how-to, a collab's tasks, resources.

## The check

`python3 scripts/check.py [url] [out_dir]` (Spec 9) opens every address of `pages.json` at the published site, at desktop (1440×900) and phone width (390×844). It fails on a page that does not answer, a console error, a request that fails, a link into the site that leads to no page, and a page without the prototype's bar or without `noindex`. It writes a full-page screenshot of each (`/tmp/pfp-hub-v2-prototype-shots`, `desktop-NNN-state-page.png`) and then runs `scripts/color_balance.py` on them: red and blue have to be in balance on every screenful (who gets which color: `app/globals.css`). It clicks nothing: a button's target is a link, so it is checked as one. Look at the screenshots too. Needs Python Playwright with Chromium, numpy and Pillow.

## Layout

- `app/`: the root page (the states), the one route, `pages.tsx` (the table), `pages.json`, the look (`globals.css`, fonts).
- `screens/`: the pages. `components/`: what they are built from. `world/`: the invented data. `lib/`: addresses, wording of names and miles, ZIP codes. `scripts/`: publish and check.
- Made to be used again: `ProjectCard` (`components/project-card.tsx`: a project's card wherever projects are listed, `standing` adds "Joined"), `ProjectForm` (`components/project-form.tsx`: the form of "Create a project", with "Create from template" as its first field, `template` for the one it is filled in from and `to` for where Create leads), and in `components/mock.tsx` `DocList` (Google Docs as links) and `DiscordBar` (the channel of a team or of a listed project; a team's project shows its team's); in `components/ui.tsx` `Callout` (what the hub asks at this moment, below a page's head), `Stamp` (what a thing is: Quest or Collab, a team's kind), `Folded` (a team's description, folded away for its members), `PersonList` (people by name, each with a note), `Badge` and `FootLink` (the way to apply for more, at the foot of a page); in `components/team-card.tsx` `TeamCard`, `RoleBadge` (what the volunteer is in a team), `JoinTeam` (Join for a community, "Apply to join" for the others) and `NearbyTeam` (a local team near the volunteer with its kind as a stamp and its way in: on Projects and on Teams). The applications to a team, to a project whose creator set questions, to lead a local group and of a community to become a group share one frame (`screens/application.tsx`).
