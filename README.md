# pfp-hub, branch `v2`

People for a Pause volunteer hub, version 2: a Next.js app with Prisma on Postgres and Better Auth. What it has to do and why: the shared vault's project `,create hub v2` (its Spec; "Spec N" below), built from the prototype of `,prototype hub v2` (https://simonskade1.github.io/pfp-hub-v2-prototype/, branch `v2-prototype`). How we code here, and how v2's data is laid out: `CLAUDE.md`.

> **Status, 2026-11-19:** being built, not published. On this branch so far: v2's data (the schema of the whole of v2, the migration that takes over a database of the live hub in place, with its test), the seed of the prototype's invented world, one command that brings it up (`npm run local`), the way in (below): nobody sees anything of the hub before a human let them in; Projects (below), the page the hub opens on, with a project's page, its steps or tasks, and the form that creates one; Teams (below), with a team's page, local communities that anyone creates, and the applications to a team, to become a local group and to lead one; and People with the profiles and Resources (below). Manage and the admins' pages are still those of the live hub, running on v2's data; v2's own replace them. The live hub is `main`, launched 2026-11-12 and untouched by this branch: the sections from Environment on describe it, and hold for v2 once it is published (Publishing, below).

## Limits

Until v2 is published (Spec 1):

1. Nothing goes to `main`, and no pull request is opened against it. `v2` is pushed, never force-pushed.
2. No command touches Railway, Netlify, the production database, B2, Resend, MailerLite or the volunteers' Discord server, and nobody loads `~/.config/pfp-hub/.env`. v2 needs no secret: without `RESEND_API_KEY` emails are printed to the server's log, without the `DISCORD_*` values Discord is off, and the tests run Discord against a fake.
3. Every person in the seed and in the tests is invented.

## Run it locally

Needs Node 24 and Docker.

```sh
npm install
npm run local             # the seeded hub, and a sign-in link for each of its people
```

1. `npm run local` is the one command (Spec 22): it writes `.env` from `.env.example` if there is none, starts the local Postgres (`docker compose`), brings it to the latest migration, fills it with the invented world (3), prints a sign-in link for each of the people to look at it as, and starts the hub at `BETTER_AUTH_URL` (http://localhost:3000). Each link signs in once, in the browser that opens it: a private window per person shows several side by side. Whoever is not in the hub lands on their way in: the application (`new`, `rejected`, and `before-switch` with the form filled in), the waiting page (`waiting`), the page with the one button (`invited`). `npm run local -- --keep` leaves the database as it is, with what was changed by hand, and prints fresh links. Emails are not sent: the server prints each one to this terminal, link included.
2. By hand: `cp .env.example .env`, `docker compose up -d` (Postgres on 127.0.0.1:5442 for development and :5443 for the tests), `npm run migrate`, `npm run dev`. A sign-in link: `npm run sign-in-link -- you@example.com --create --admin`. Signing up as the website does: `curl -X POST http://localhost:3000/api/join -F name=Test -F email=test@example.com -F zip=52240`; without Netlify's signature that is 5 requests a day (Who a limit counts, 3), and restarting the server starts the count again.
3. The seed (`npm run seed`; `scripts/world.ts`, `scripts/seeding.ts`) is the prototype's invented world in v2's tables: 25 people, six teams (two local communities, two local groups, two national teams), four quests and fifteen collabs (seven of them a team's, two ended, three templates, one hidden), the application to lead a local group, one of every request waiting, three direct links, the Resources page. It lists whom to sign in as (`CAST`): one for each of the prototype's six states (`new`, `waiting`, `accepted`, `active`, `month-end`, `accepted-nearby`), and for what the prototype does not show: someone who came in by a direct link, someone invited at the switch, someone whose application to a local group waits since before it, someone rejected, someone whose request to become a member waits, a member, a team's lead, a local group's lead, a project's and a community's creator, an admin. Each is in their state whether or not a page shows it yet. It replaces every project, team, request and direct link of the database, and refuses one that is not on this machine.
4. Content of your own: sign in as an admin (`renee@seed.example`) and use "Add to the hub" on the main page (Manage, below).
5. A second worktree beside this one (two items at once: `CLAUDE.md`, rule 7) needs a stack of its own: in its `.env`, `DB_PORT` and `TEST_DB_PORT` (which `docker compose` reads), the same ports in `DATABASE_URL` and `TEST_DATABASE_URL` (which the tests read from `.env` too), and a port of its own in `BETTER_AUTH_URL`. `docker compose` names the containers and the volume after the worktree's folder, so each worktree has its own databases. The worktree `pfp-hub-v2` has 5452, 5453 and 3200, clear of the checkout of `main`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run local [-- --keep]` | The seeded hub on this machine, with a sign-in link for each of its people (Run it locally, 1). |
| `npm run check` | Everything CI checks: Prisma client, types, lint, formatting, tests. Every item ends with it passing. |
| `npm test` | The tests (vitest): the access rules, `join`, sign-in, the switch (below), and the seed (that everyone to sign in as is in their state). Needs `docker compose up -d`; rebuilds and empties the database in `TEST_DATABASE_URL` (of the environment, else of `.env`), which must be named `…_test`, and makes a second one beside it, `pfp_hub_switch_test`. |
| `npm run smoke` | The Docker smoke test: builds the image as Railway does, starts it against a throwaway Postgres in Docker and drives it over HTTP: migrations at start, `/api/health`, a signup, a whole sign-in, an admin adding to the hub, a first visit. Needs only Docker and Node. Every item ends with it passing. |
| `npm run new-migration <name>` | After editing `prisma/schema.prisma`: writes `prisma/migrations/<time>_<name>/migration.sql`, the step from the local database to the schema. Review it (what it drops, it drops with its data: move that first, by hand), then `npm run migrate` and `npm run generate`; `npm test` runs it on a database of the live hub (The switch). |
| `npm run migrate` | Applies the migrations (`prisma migrate deploy`); the container runs it at every start. |
| `npm run generate` | Regenerates the Prisma client into `generated/` (not in git). |
| `npm run sign-in-link -- <email> [--create] [--admin] [--name "Full Name"]` | Prints a link that signs that person in: valid 14 days, once. `--create` adds the person if the address is unknown (signed up: they apply), `--admin` makes them an admin, and with that a member of the hub. |
| `npm run mirror-newsletter` | Mirrors everyone who signed up to MailerLite's group "People for a Pause" (Newsletter, below). Safe to repeat. Against production: `DATABASE_URL="$DATABASE_PUBLIC_URL"` and `MAILERLITE_API_KEY` from `~/.config/pfp-hub/.env`. |
| `npm run welcome-everyone -- [--dry-run] [--max <n>] [--only <email>,…]` | Sends the welcome email to everyone who has not had it (Welcome email, below). Safe to stop and repeat. |
| `npm run discord-sync` | Gives everything that carries one the Discord role and channel it lacks, and everyone who connected Discord the roles of what they are in (Discord, below). Safe to repeat. Against production: `DATABASE_URL="$DATABASE_PUBLIC_URL"` and the `DISCORD_*` values from `~/.config/pfp-hub/.env`. |
| `npm run delete-person -- <email> [--dry-run]` | Deletes a person who asked the team for it: from the hub, MailerLite and the hub's Discord roles (Deleting a person, below). `--dry-run` only says what it would do. Safe to repeat. |
| `npm run seed` | Replaces every project, team, request and direct link of the local database with the invented world and adds the people to see it as (Run it locally, 3). Local stack only. |
| `npm run format` | Prettier, over everything. |
| `npm run generate-zip-states` | Rebuilds `lib/zip3-states.json` (ZIP to state) from the Census Bureau's file. |
| `npm run generate-zip-centroids` | Rebuilds `lib/zip-centroids.json` (where each ZIP code area lies, for distances) from the Census Bureau's gazetteer. Needs `unzip`. |
| `npm run generate-zip-towns` | Rebuilds `lib/zip-towns.json` (the town each ZIP code area is known by, which People and a profile show) from the Census Bureau's files that relate ZIP code areas to places (People and Resources, 2). |

## Layout

`app/` pages, server actions and route handlers · `components/` what pages are built from · `data/` the data-access module, the only code that queries the database · `lib/` the other server code · `emails/` email templates · `prisma/` schema and migrations · `scripts/` the commands above · `test/` the test harness · `proxy.ts` runs before every page: it names the address that was asked for, sends the Content-Security-Policy and keeps sessions sliding. More in `CLAUDE.md`.

What is served: the way in and the frame's four tabs, Projects, Teams, People and Resources (below), at the prototype's addresses, and for Manage and the admins' pages still those of the live hub, on v2's data, with the live hub's words (a "stream" is a project, a "local group" any team). The old addresses lead to the new pages (Spec 13.6, 21): a stream's, a local group's and a profile's. Every page below `/sign-in` is for whoever is in the hub, but the three of the way in and `/me/delete`: anybody else is sent to their way in.

| Address | What |
| --- | --- |
| `/api/join`, `/api/health` | The website's form; the health check. |
| `/api/newsletter/webhook` | MailerLite's webhook `subscriber.unsubscribed` (Newsletter, below); `POST`, signed. |
| `/api/discord/connect?back=<page>`, `/api/discord/callback` | "Connect Discord": on to Discord's consent screen, and back (Discord, below). |
| `/api/cron/backup` | The hourly backup (Backups, below); `POST` with `CRON_SECRET`. |
| `/api/csp-report` | Where browsers report what the Content-Security-Policy blocks (Content security policy, below); `POST`. |
| `/sign-in`, `/sign-in/link?token=…` | Asking for a sign-in link, with "Not signed up yet? Sign up" to the website's form below it (the answer is "Check your inbox." for any address); where a link lands (its button signs in). A page below sends a signed-out visitor to `/sign-in?next=<page>`: the link that is mailed carries `next`, and its button leads there, not to the main page. `next` is a page of the hub or it is ignored: no link sends anybody to another site this way. |
| `/apply` | The way in for whoever has signed up: the application to join the hub, and once it is sent the waiting page (The way in, below). For whoever is in the hub without the application's answers: the same questions, from the callout on Projects. |
| `/join`, `/join/<token>` | The way in without an application: for whoever is invited, the page with its one button; a direct link's page (The way in, 4, 5). |
| `/`, `/projects` | `/` opens Projects (below): your projects, the recommended ones to join, "Create a project" and "Past projects"; above them what the way in asks (the request at the end of the trial month, the application's answers of whoever came in without them), and the local team nearby for whoever is in none (Teams, 3). |
| `/projects/browse`, `/projects/past` | "All national projects": every project that is listed for everyone and has not ended, the recommended first. "Past projects": what has ended, of the listed ones and your own. |
| `/projects/new`, `/projects/new?template=<slug>` | "Create a project": the form, empty or filled in from a template. |
| `/projects/<slug>`, `/projects/<slug>/<n>`, `/projects/<slug>/apply` | A project: a quest (Get started among them) with its steps, or a collab with its tasks and members; a quest's n-th step; the apply page of one that is joined by application. |
| `/s/<slug>`, `/s/<slug>/<n>`, `/streams`, `/past` | The addresses of before v2: they lead to `/projects/<slug>`, `/projects/<slug>/<n>`, `/projects/browse` and `/projects/past` (Spec 13.6). |
| `/teams`, `/teams/local` | Teams (below): your teams, the local teams within 50 miles, the national teams, and "Apply to lead a local group". "All local teams": every community and group, nearest first. |
| `/teams/new` | "Create your local community": the town, and a description. For whoever is in no local team. |
| `/teams/<slug>`, `/teams/<slug>/apply` | A team: a local community, a local group, a national team, with its projects and who is in it; the apply page of one that is joined by application. |
| `/teams/<slug>/new-project`, `…?template=<slug>` | "Create team project", for whoever is in the team: the form of "Create a project", empty or filled in from a template. |
| `/teams/<slug>/become-a-group` | A community's application to become a local group, which any of its members sends. |
| `/teams/lead` | "Apply to lead a local group": the application that was "Start a local group" (the vacancy at `start-a-local-group`), and once it is sent what became of it. |
| `/g/<slug>`, `/groups`, `/v/start-a-local-group`, `/vacancies` | The addresses of before v2: they lead to `/teams/<slug>`, `/teams/local`, `/teams/lead` and `/teams` (Spec 13.4, 13.6). Another vacancy has no page any more. |
| `/people`, `/people/<id>` | People: everyone in the hub, nearest first, with two filters (People and Resources, below); somebody's profile, where an admin also has their address and "Take out of the hub". `/p/<id>`, a profile's address of before v2, leads there. |
| `/resources`, `/resources/edit` | Resources, one text for everyone; its form, for admins, from Edit on the page. |
| `/me`, `/me/edit`, `/me/delete` | Your profile, its form, deleting your account (Deleting a person, below; also before acceptance). |
| `/manage/<slug>`, `/manage/<slug>/step`, `/manage/<slug>/step?id=<id>` | Manage, for a group's lead and for admins: its applications, its members, its content, a quest's steps and what admins set, one form; the form of a new step, and of an existing one. |
| `/manage`, `/manage?kind=<kind>` | "Add to the hub", for admins: what can be added (a quest, a local group, a vacancy) and the way to the announcement bar; with a kind, the form of a new one, which "Create …" adds. As before v2. |
| `/announcement` | The announcement bar, for admins, from "Add to the hub": a text, a link, the last day (Pacific time) it shows below the top bar of every page; Take down ends it at once. |
| `/applications` | Everything that waits for a decision, for admins, from "Applications" on Projects: the applications to the hub and the requests to become a member, decided there, with Undo for 30 days; then every application to a project, a team or the vacancy, by what was applied to, each with the way to its Manage. |
| `/direct-links` | Direct links, for admins, from "Add to the hub": the form that makes one, and every link with its address to copy, who came in through it, and End. |
| `/feedback` | What people sent with the feedback button (bottom right of every page behind sign-in), for admins, from "Feedback" on the main page: newest first, with who sent it, when and from which page. Each person sends at most 5 in 24 hours; every one emails the admins, up to 20 emails a day hub-wide. |

## The way in

Who is in the hub, and how the core team runs it without code (Spec 6 to 11). A person has signed up, has applied, is a trial member or is a member; trial members and members have the same rights, and nobody else sees anything of a person, a team or a project (`CLAUDE.md`, The way in; rules 22 to 28 of `data/rules.ts`).

1. **Signing up** is the website's form, as before. The welcome email now has two buttons: "Apply to join the volunteer hub", a personal link that signs in and opens the application, and "See our events".
2. **Applying** (`/apply`): the application's questions are the profile. Name and ZIP code came with the signup. A form that comes back (no tag picked) keeps what was typed. Sent, the page says "Your application is in", and what was sent can be neither read nor changed. Both pages have Sign out and Delete account at their foot, and no tab.
3. **Deciding**: every admin gets an email for each application (up to 50 a day), and "Applications" on Projects counts it. The list shows each with all it says and the applicant's address, and Accept and Reject. Accept makes a trial member and emails them a link that signs in (valid 14 days, like the welcome email's). Reject emails that they may apply again; their form is then filled in with what they sent. "Decided" lists the decisions of the last 30 days, each with Undo: the application waits again, nobody is emailed, and whoever had been accepted is out of the hub again (6). What a rejected applicant wrote is deleted 30 days after the rejection, with the record of it: their answers, and what they wrote applying to a project or a team before the switch. The server does that once an hour.
4. **Invited**: whoever a lead had accepted into a stream or a local group before the switch, or who leads one, gets one page with one button on their next visit, "Join the volunteer hub", and is a trial member with it. So does whoever a lead accepts later from an application that waited at the switch. An admin's Undo of that acceptance takes the invitation back.
5. **A direct link** lets in whoever a human has vetted already, without an application: the attendees of a workshop, say. An admin makes one at "Add to the hub", "Direct link": a label (for the admins only), the page it leads on to (a project or a team; none: Projects) and its last day, 30 days on unless changed. The list shows its address to copy and send, who came in through it, and End, after which it lets nobody in. Whoever opens it signed in has one button and is a trial member at once. Whoever is signed out gives name, email and ZIP code, is answered "Check your inbox." (for a new address and a known one alike), and gets one email whose link signs in and lets them in: only whoever proves the address gets in. A new address is recorded like a signup on the website, newsletter included, but gets no welcome email. One address may send that form 60 times a day. The link's page names nothing of the hub.
6. **Whoever came in without applying** (4, 5) has "Tell us about yourself" above Projects until they have answered the application's questions.
7. **The trial month** ends 30 days after someone got in. From then Projects shows them "Your first month is over. Do you want to become a permanent member?" with a box to tick and "Send request". The request is in the admins' list with Accept and Decline; each emails them. Accept makes a member; after Decline they stay a trial member and the box is back. Nobody is emailed to ask, and nothing happens to whoever never sends it.
8. **Taking a person out of the hub**: an admin, at the foot of the person's profile. Their memberships and applications end, their open tasks are open again, their Discord roles are taken away, and they are signed up again; nobody is emailed. It is on record like a rejection: what they wrote is deleted after 30 days (3), and Undo in "Decided" puts their application back before the admins. Not for an admin or the lead of a group: someone else takes over first.
9. **Discord**: everyone in the hub may connect (their profile), nobody else.

## Projects

What a volunteer and a project's creator do on the tab Projects (Spec 12, 14.2 to 14.7; P 14 to 16; rules 29 to 38 of `data/rules.ts`). How it is built: `CLAUDE.md`, Projects.

1. **Projects**, the page the hub opens on: "Your projects" as cards (what you are in, wait on, created or lead, or have a task in, until it has ended), Get started first, with "Start here" until its steps are done; a card names your next step or your task. Then the recommended projects you are not in, in the order the admins gave them, with "Browse more national projects" to all that are listed; "Create a project"; "Past projects".
2. **A project is a quest or a collab.** Whoever opens one reads all of it before joining: a quest's steps with their how-tos and resources, a collab's tasks with whose each is and its members, its resources. Joining adds Mark done, "Take this task", and the Discord channel: the project's own where it is listed for everyone, its team's on a team's project, none on an unlisted one (Spec 17).
3. **Getting in**: Join with one click, or "Apply to join" with the creator's questions (or one text), as its creator set; an application that waits has Withdraw, a member Leave at the foot. A team's project is joined from within the team: whoever is not in it has "Join the team first". Whoever leaves gives their open tasks back; a done task stays theirs.
4. **Two quests nobody joins**: everyone in the hub is in Get started; whoever is in a local community is in the quest that comes with one ("Getting started with local organizing" in the seed), which nobody else sees, and which shows once an admin has given it steps.
5. **A step** (Spec 14.2) has its how-to, its resources, and a button: a link out of the hub, a page of the hub (`/teams`), or "Connect Discord", which is what does that step (where Discord is off, as on a laptop, it is marked done like any other). An event has RSVP and "I’ve RSVPed", and is over after its day; a workshop, an event with its recording's link, has "Watch the recording" beside RSVP and can be done after its day too. A step that asks for a report shows its question with a field, and "Send report" marks it done; whoever sent it reads it there again. Who else reads the reports: Manage, once it is built.
6. **A collab's tasks**: a member takes one that is open, and marks their own done, or not done again. Adding tasks and giving them to somebody is Manage's, once it is built: until then a collab has the tasks its template brought.
7. **Creating a project**: "Create a project" on Projects. "Create from template" with "Use template" fills in the form and names the tasks (or steps) and resources the template brings; then a name, Quest or Collab (a template's kind stays), a description, "Anyone can join" or "By application" with the questions for applicants, and "List it for everyone". Whoever creates it is in it and manages it: Manage is on its page.
8. **Unlisted until an admin lists it** (Spec 14.3): a new project stands in no list. Its creator has "Invite people" on its page, which gives its address to copy: anyone in the hub who has it opens the project, and joins as its creator set. With "List it for everyone" ticked, or later by "List it for everyone" at the foot of the page, the request waits for the admins ("Waiting for approval"), who each get an email. Deciding it comes with the admins' screens. A team's project is never listed: it stands on its team's page.
9. **A template** (Spec 14.4) is a project an admin marked Template (in the database, until Manage has the box): it stands in no list, nobody but admins opens its page, nobody joins it, and "Create from template" copies its kind, time, resources and steps or tasks.
10. **Ending**: "End project" at the foot of the page, for whoever manages it: "Set to Done" or "Set to Cancelled". It moves to Past projects, where it still opens with all it had; it takes nobody, and its tasks stay as they are. There is no way back in the hub.
11. **Who manages a project** (Spec 14.1): its creator, its team's lead, a lead an admin named (every stream of before v2 has one), and admins. They get Manage, the applications to decide, and "End project".

## Teams

What a volunteer does on the tab Teams (Spec 12, 14.1, 14.7, 14.8, 15; P 14.4, 17 to 19; rules 39 to 43 of `data/rules.ts`). How it is built: `CLAUDE.md`, Teams.

1. **Three kinds of team.** A local community: anyone in the hub creates one, anyone joins it with one click, and it has no lead. A local group: recognized by PFP, with a lead, joined by application. A national team: with a lead, joined by application. A team's projects stand on its page, never among the national projects.
2. **Teams**, the tab: "Your teams", each with what you are there (Lead, Team member, Trial team member, Application sent). The local teams within 50 miles that you have no part in, nearest first, each with its kind, miles, members and its way in on it (Join, or "Apply to join"), the nearest's in red; where there is none, "Create your local community" is the main button, and "All local teams" leads to every one, nearest first. For whoever is in no local team this part is titled "Get started with local organizing" and stands first; for whoever is in one, "Join a local team", after their teams, and without the way to create one. Then the national teams you have no part in. No team stands twice. At the foot, "Apply to lead a local group".
3. **Above Projects** (P 14.4): whoever is in no local team and has one within 50 miles sees the nearest there, "Near you", with its way in. Its button is the red one unless the hub asks something above it (the end of the trial month, the application's answers).
4. **A team's page**, the same for everyone in the hub: its kind, town and miles, lead and size; the description, open for whoever is not in it, with Join or "Apply to join" beside the title, and folded behind "About …" for whoever is; for those the Discord channel and the team's resources; its projects, all of them, those that have ended last, each joined from within the team; for whoever is in the team "Create team project", the form of "Create a project" with its templates; and who is in it: the lead, the team members, the trial team members. A member of a local community has the quest that comes with one first among its projects. At the foot, Leave.
5. **Getting in**: a community with one click, a member at once. A local group or a national team by application: one text ("Why would you like to join?"), or its questions where its lead set some (Manage, 10); the page then says "Application sent" and how soon its lead usually answers, with Withdraw below. Its lead accepts in Manage, and whoever is accepted is a **trial team member**, with a team member's rights (the Discord channel, the resources, the team's projects); "Make team member" comes with Manage. A lead who is named and an admin who joins are team members at once.
6. **Creating a local community**: "Create your local community" on Teams, for whoever is in no local team. The form asks the town, filled in with the person's own unless a local team of that town exists, and a description if they like. The community is named "People for a Pause <town>", gets the town as its address (`/teams/asheville`; a second one `asheville-2`), and its miles are counted from its creator's ZIP code. Its creator is in it and manages it: Manage is on its page (the content, and Remove beside a member). The bot makes its Discord role and private channel.
7. **Becoming a local group** (Spec 15): any member of a community sends "Apply to become a local group" from the foot of its page: who would lead, one of its members, and what the community has done so far. It waits for the admins, who each get an email, and the page says so to its members in the link's place; after a refusal it can be sent again. Deciding it comes with the admins' screens: Accept will make it a local group with the lead it named.
8. **Leading a local group**: "Apply to lead a local group" opens the application that was "Start a local group": what leading takes (the vacancy's description) and its questions, both set in its Manage. Sent, the page says so in the form's place, with Withdraw; the answer comes by email. An admin's Accept emails "let's set up a call" and changes nothing in the hub.
9. **Leave and Withdraw**: a member has "Leave team" at the foot of the page, an application that waits "Withdraw application" below it; each opens the button that does it. Whoever leaves a team is out of its projects too, and their open tasks there are open again. A lead hands the team over first; a community's creator leaves like anyone, and still manages it.
10. **Who manages a team** (Spec 14.1): its lead; a local community, which has none, its creator; and admins. They get Manage, with the number of applications that wait on its button and on the team's card.

## People and Resources

Spec 14.5, 16; P 20, 21. Who sees whom: rule 6 of `data/rules.ts`.

1. **People** (`/people`) lists everyone in the hub but the reader, trial members and members alike, nearest first: name, "Trial member" or "Member", town and state with the miles, hours a week, when they were last active, the Discord name (to whoever has connected Discord, and to admins), the interests. Never an email address. Filters: interests (whoever has any of those picked) and at least so many hours a week; a form the server answers, folded behind "Filters" on a phone. Whoever is invited and has not clicked yet is on no list (The way in, 4).
2. **Where someone lives** is the town of their ZIP code and its state, "Asheville, NC" (`placeOf` in `lib/zip.ts`): the Census place (a city, town, village or CDP) of the ZIP code's state where most of the ZIP code area's people lived in 2010, or for an area the 2010 file does not know the place that covers most of its land in 2020; without its kind ("Asheville city" is "Asheville"), and a few names as people say them (Boise, Honolulu, Nashville). 28,934 of the 33,791 areas have one; the others (the country between towns, a post office's boxes) show the state alone. `npm run generate-zip-towns` makes the file anew.
3. **"Last active"** is the day of someone's last visit signed in, of the hub's day ("Active today", "Active 3 days ago", "Active 2 weeks ago"); nobody has one before their first visit after the switch.
4. **A profile** (`/people/<id>`; one's own at `/me`, behind the initials) is everyone in the hub's for everyone in the hub. It shows the facts of People, the answers (about, why, the interests with "Something else", the experience; not whether someone has been to an event, which is for whoever reviews an application) and the teams the person is in, with their role there; one's own also the applications to teams that wait. For admins it shows the email address, and "Take out of the hub" (The way in, 8). Whoever is outside the hub, someone invited or an application of before the switch, shows as before v2: to the members of a team they are in, to the lead of a group they are in or applied to, and anybody's if they lead a group.
5. **Edit** (`/me/edit`): name, ZIP code and the application's questions but the one on events. Without a tag picked, the rest is saved, the tags stay as they were, and the form comes back asking for one.
6. **Resources** (`/resources`) is one markdown text, which an admin changes with Edit on the page (`/resources/edit`). Each heading (`#`, `##` or `###`) opens a card of the page's grid, with what follows it up to the next heading; what stands before the first heading stands above the cards. Its links are underlined in ink, not blue.

## Manage

How the content gets into the hub: no seed and no script, the core team types it in. This is the live hub's Manage, on v2's data, until v2's is built (Spec 14.1, 18, 19); it opens for whoever manages a project (Projects, 11) as for a group's lead. Below, in the live hub's words: a "stream" is a project (a quest; one "without application" is one that anybody joins), a "local group" any team, and "Spec" is v1's (`CLAUDE.md`).

1. An admin is whoever has `is_admin` on their row: `npm run sign-in-link -- <email> --admin` sets it (with `--create` for somebody who has not signed up), and makes them a member of the hub (`standing`), as the switch does with every admin. There is no page for it.
2. Admins have "Add to the hub" on the main page: it lists what can be added, a quest, a local group or a vacancy, and leads to the announcement bar, which also has Edit beside its text, for admins, while it shows. A kind opens its form, which is Manage's for that kind (the content, and Admin). A stream's form begins with "People can join without applying": ticked, it hides the lead, the Discord channel, "Where", the expectations and the questions, and the quest is one that anybody joins (`by_application` false): with one click ("No application required" on its card), and it has no lead and no applications. A project an admin adds is listed for everyone, as every stream was. The box is there only when a stream is created. Nothing exists until the button at its foot, "Create stream" (or local group, vacancy): that adds it at an address taken from the name ("Town halls" is `/s/town-halls`) and opens its page; whoever leaves the form before leaves nothing behind. Its steps are added in its Manage afterwards. A stream and a local group have a lead from the start: the form names the admin who fills it in, who may name somebody else who has signed up. If nobody has signed up with the address they gave, the group is created with the admin as its lead, and its Manage says so.
3. Manage is behind the Manage button on every such page, for its lead and for admins, one page and one form with Save at its foot: the members, each with Remove; the content (each kind its own fields: `fieldsOf` in `lib/manage.ts`), then what members get; for a stream, with or without application, and for Getting started the steps, as a list to add to, reorder and open; for admins also the lead (by email address: somebody who has signed up, and a member from then on; a stream's and a local group's cannot be left empty), the page's address, and "Remove from the hub", which deletes the group with its steps, members and applications. Every button of the form saves what was typed before doing its own part. A step's form is behind its line in the list and behind Edit on the step's own page. A form writes only the fields that were changed in it, so that it takes back nothing somebody else saved while it stood open. Why a value of Admin was not taken (a lead nobody has signed up as, an address that is taken, a Discord channel) stands in Admin, where the page then opens.
4. The texts (description, expectations, instructions, resources, a step's how-to) are markdown: no HTML, no images, nothing after a code block's language; a link goes to the web, to a page of the hub (`/s/getting-started`) or to an email address. The other fields are one line each; a step's and a local group's link is an `https://` address. A local group needs its ZIP code: distances are measured from it.
5. Applications (Spec 14, 18): whoever applies is told on the group's page what follows, and the group's lead gets an email; a vacancy's and a lead-less group's go to every admin, who decide them. Manage lists those that wait, each with what the applicant wrote, with Accept and Reject, and the decided ones with Undo, which makes one wait again and emails nobody; what a decided applicant wrote stays behind "Application" in their line, until they leave or are removed (14, 15). An application that waits, its applicant can withdraw (15). Accept emails the applicant the way in; for a vacancy it emails "let's set up a call", with replies going to the admin who accepted, and makes nobody a member. Reject emails that they can apply again. The count of those that wait stands on Manage's button and on the lead's card. Admins have "Applications" on the main page, with the count of all that wait in the hub: one list of them by what was applied to (Start a local group and the vacancies too), each with "Review", which opens its Manage at the applications.
6. Discord channel (Admin, streams and local groups): the form names the channel the group has. The bot makes a role and a private channel when the group is created, so the field stays empty; it is only for using a channel that exists already instead, by its link or id (Discord, below, 4).
7. Hide from volunteers (Admin, in Manage): the group is gone for everybody but its lead and admins, who see it marked Hidden, and takes no applications. For a stream or group that is not ready yet.
8. "Apply to lead a local group", at the foot of Teams, opens the vacancy at the address `start-a-local-group` (Teams, 8): the vacancy keeps that address, and the link is there only while it exists and is not hidden. The other vacancies have no page: the switch hid them (The switch, 2), and what waits in them is decided here, from "Applications".
9. An admin who is no member of a project or a team that others apply to has Join on its page: a member at once, without an application (and out again by Leave, 15, or by Remove beside their name in its Manage).
10. What an apply page asks: "Application questions" in Manage's Content (and in the form that adds a stream, a local group or a vacancy), one question to a line, set by the lead or an admin. The apply page then shows a field for each, in that order, in place of its one text field ("Why would you like to join?", for a vacancy "Why would you be a good fit?"), which it keeps while the field is empty; a stream's commitment box stays either way. Every question must be answered but one with "(optional)" in it, capitals or not: "A link to your LinkedIn (optional)". Every answer is several lines of plain text; there are no other kinds of field. The answers are kept with the questions as they stood (`application_answers`), so changing the questions later changes no application that was sent. An answer goes with its question by the question's words: whoever has the apply page open while a question is reworded is asked to answer again, and loses what they typed.
11. Get started (the quest with `enrolls = everyone`; Getting started before v2, at `/s/getting-started` on a database that was switched): everyone who is signed in is in it, without a click and without a row in `memberships`, and nobody leaves it. It is first among their current activities on the main page, with its next step. Its Manage, for admins, has its content, its steps and its address: no members (whoever is in it shows to nobody), no Hide and no Remove. It is never added: there is one, and "Add to the hub" offers none.
12. Events (Spec 11): a step's form has the box "Event", for a step whose link is a Luma event, and once it is ticked the field "Day of the event" (a day of Pacific time, like a stream's days; no time: that goes into the title or the how-to, e.g. "(8 pm ET)"). Wherever steps show, the step's page, the steps of a page, "Up next" on a card and Manage's list, it has a red calendar before its title; its page says "Event" and its day above the title, its button reads "RSVP" and Mark done "I’ve RSVPed", and done it is "RSVPed". Its day stands below its title in the list of steps and in Manage's. The nearest day of a stream's events that has not passed is its next event: "Next event: Thu, Dec 3" on its card and first in its page's head, to everybody, members or not (Getting started's too). After its day an event says "Past event" in place of its day, offers neither RSVP nor Mark done, and is nobody's "Up next"; who had RSVPed keeps it. Its lead then gives it the next one's day and link (who had RSVPed stays RSVPed) or removes it. An event without a day is as before: no next event, never past.
13. A project that has ended (`ended`: `done` or `cancelled`) takes nobody: its page says how it ended beside its name; it is off Projects for everybody, its members and lead too, and among the past projects; its page, steps, tasks and Discord channel stay as they are, and the applications that wait can still be decided. "End project" is at the foot of its page (Projects, 10); before v2 a stream ended with its last day, and the switch made those past projects (The switch, 2).
14. Remove, beside a member of a stream (with or without application) or a local group in Manage, opens a button that removes them: their membership is deleted, as if they had never applied or joined, with what they wrote; the member parts of the page and the Discord role go with it, and nobody is emailed. They may apply, or join, again; the steps they had marked done stay marked. A lead removes anyone but themselves, an admin anyone, themselves included. Beside the lead there is no Remove: to take a lead out, an admin names another lead first (the old one stays a member), then removes them. Undo, under Decided, makes an accepted application wait again instead.
15. Leave and Withdraw (rule 21), on the group's page, not in Manage: a member of a project or a team has "Leave project" ("Leave team") at the foot of its page, and an application that waits, to lead a local group too, has "Withdraw application" below it; each opens the button that does it. The membership goes as with Remove (14), with what they wrote: its lead no longer sees it, nobody is emailed, and they may apply, or join, again. A lead's Leave only says how someone else takes over first: an admin names another lead in Admin, and the old one then leaves like any member; a lead who is no admin is asked to write to the team.

## The look check

Red and blue have to be in balance on every screenful, at desktop and phone width (Spec 21). With the local stack up (`npm run local` or `npm run dev`; with the four `DISCORD_*` set to any values, Discord's buttons show):

```sh
python3 scripts/walkthrough.py        # seeds anew, signs in as each of the seed's people, screenshots their pages
python3 scripts/color_balance.py      # fails where one color has over 3 times the other's pixels in a screenful
```

The walkthrough (Spec 22) holds what holds for any page: it signs in as each of the seed's people (`CAST`), at desktop and phone width, opens each of their pages (`PAGES` in the script, by the person's state; `*` is everyone's), and fails on a page that does not answer, lacks the frame or the link to the privacy page, or raises a console error. What one page has to show stands in its `checks`: the tabs for whoever is in the hub and for nobody else, and what the way in shows each state. Its `story` then goes the way in, saved for real: an application that comes back and is sent, an admin's Accept, the invitation's button, a direct link signed in and signed out, the request at the end of the trial month, taking a person out and its Undo; and `people` goes People and Resources: the filters, a profile from People, Edit with and without a tag, an admin's view of a profile and the old address that leads there, an admin's Edit of Resources. And `projects` goes through Projects: joining a quest, a step marked done, a report, an application with its creator's questions and its Withdraw, Leave, a project from a template with a task taken and done, its request to be listed, "End project", and a stream's old address. `teams`, which runs first, goes through Teams: the local team nearby joined with one click from Projects, and left; a community created, a project of it from a template, its application to become a local group; an application to a team, withdrawn and sent again; the application to lead a local group; a local group's lead accepting an application, which makes a trial team member; and the old addresses of teams. An item that builds a page adds it to `PAGES` for whoever has it, and what it has to show to `checks`. The screenshots land in `/tmp/pfp-hub-walkthrough` (`desktop-NNN-state-page.png`, `phone-NNN-state-page.png`): look at them. It takes the hub's address from `.env` (`BETTER_AUTH_URL`) unless one is given, and needs Python Playwright with Chromium, the color check numpy and Pillow. Neither runs in CI. Before v2 the walkthrough went through every page of the live hub by hand (`main` has it): those pages are replaced, so their steps went.

## The switch

How a database of the live hub becomes v2's (Spec 11, 13): `prisma migrate deploy`, which the container runs at every start, applies the migration `hub_v2` and whatever follows it. `CLAUDE.md`, The data, has the table of what each kind became.

1. It is one migration, written by hand, and it does not go back: after it the live hub's code cannot run on the database. The way back is a dump taken before it (Backups, 4).
2. What it changes of what is there, besides the kinds: a stream's three days are dropped (one whose last day had passed in the hub's day becomes a past project, `ended = done`; one that was closed for applications takes them again); a local group's meeting line and Luma link are dropped as columns and stand first in its `resources`, as "Next meeting: …" and the link, for its members; Getting started is named "Get started" if it still had its name; every vacancy but `start-a-local-group` is hidden; admins get `standing = member`, whoever a lead accepted into a stream or a local group, or leads one, `invited`, everyone else `signed_up`. It adds one row: the quest that comes with a local community, without steps, at `local-organizing` or the next free address. Nothing else is written, and no row is deleted.
3. Its test, `prisma/switch.test.ts`, is in `npm test`: it builds a database at `main`'s last migration (`MAIN` in the test), loads `test/fixtures/main-database.sql` into it, applies the migrations since, and holds the result against Spec 11 and 13: every row of every table is still there with all the test does not name as changed (`CHANGED`, `GONE`), the schema is reached with nothing left over, and each person and group is where it belongs. A migration that an item adds runs there too: if it changes what was there, it says so in the test.
4. The fixture is a database of `main` at `1795811`, filled by main's own code: its seed, then signups through `join`, a sign-in with its session, the onboarding, a stream without application that somebody joined, applications with answers, decisions, an admin who joined, a lead named in Manage, feedback, a welcome, an unsubscribe (`test/fixtures/make-main-fixture.ts.txt`). To make it anew, when `main` has got a migration or a new kind of row: in a checkout of `main`, with a scratch database in `DATABASE_URL`, run `npx prisma migrate deploy`, `npm run seed`, then that script (copied to `scripts/`, as a `.ts`, with `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET` set to anything); dump it with `pg_dump --data-only --column-inserts --no-owner --exclude-table=_prisma_migrations`, take the two `\restrict` lines out, and set `MAIN` in the test to main's last migration.

## Publishing

Not done, and not this branch's to do (Spec 27): the list of what publishing v2 takes, with what building it has shown so far. Each item adds what it learns.

1. **The merge and the switch.**
   1. Merging `v2` into `main` deploys it, and the container's start runs the migrations: there is no separate step for the switch, and no way back but a dump (The switch, 1). So first take a dump (Backups, 2), restore it locally (Moving to other hosting, 4) and run `DATABASE_URL=<that database> npx prisma migrate deploy` on it; then look at what came of it: `select standing, count(*) from users group by 1` (how many are invited, how many will have to apply), `select kind, by_application, listed, ended, hidden, count(*) from groups group by 1, 2, 3, 4, 5`, and `DATABASE_URL=<that database> npm run dev` with `npm run sign-in-link -- <an address in it>` to click through as someone who is in it.
   2. If `main` has moved since `1795811`, bring it into `v2` first; if it got a migration, make the fixture anew (The switch, 4).
   3. Discord and the emails are to be tried for real: on this branch Discord runs against a fake in the tests and is off locally, and emails are printed. With the switch, a project that is listed for everyone carries a Discord role and channel (Spec 17), so the first Save of Manage by an admin, or `npm run discord-sync`, makes a role and a private channel for every stream without application of before, which had none.
2. **The content**, which the core team types in: the national teams, the quests' steps, the templates, the Resources page, Get started's steps, the emails' texts. The switch leaves the quest that comes with a local community without steps: it shows once an admin has given it some.
3. **The privacy page**, which changes before members see each other, and whether seeing each other is 18+.
4. **Who reviews applications.**
5. **An address where the core team can open v2 before it is live.** Until then: `npm run local` on a laptop.
   1. Locally Discord is off, so no page shows "Connect Discord": with the four `DISCORD_*` set to anything it shows, but leads to Discord itself.
6. **Whether the old volunteer form's answers go into profiles.** The profile's columns are in `CLAUDE.md`, The data, 1.
7. **The email to the workshop and session attendees** needs a direct link, so it waits for the switch: then an admin makes one at "Add to the hub", "Direct link" (The way in, 5), and the email carries its address.
9. **The way in**, as built (The way in, above), to settle before the switch:
   1. With the switch the welcome email changes for every later signup (two buttons, to the application and to the events), and whoever was welcomed before and never opened the hub gets the application from their old link too. The hourly catch-up sends the new email to whoever was not welcomed yet.
   2. The events' address is https://luma.com/pfp (`EVENTS_URL` in `lib/links.ts`), taken from the website: in the welcome email and on the waiting page.
   3. The texts to approve (Spec 20): the welcome email's new paragraph (`emails/welcome.tsx`), the emails of `emails/hub.tsx` (a new application and a new request, to the admins; accepted, rejected, made a member, declined), and the sign-in email worded for a direct link (`emails/sign-in.tsx`, `invited`). On the pages: the line on who sees what (`WhoSees` in `components/way-in.tsx`), which has to agree with the privacy page (3).
   4. At the switch everyone who is let in without applying lacks the application's answers on interests, experience and events: every admin and everyone invited sees "Tell us about yourself" on Projects until they answer.
   5. Whoever is invited and has not clicked yet is still a member of their group from before: its members see them in its list as before, and they are on no list of the whole hub.
   6. The server deletes what rejected applicants wrote once an hour, from its start: no cron service is needed, and a deploy runs it at once.
   7. Every admin is emailed for each application to the hub and each request to become a member, up to 50 a day of each: who reviews (4) may want them to go to fewer people.
8. **Decisions the switch makes for what is there** (The switch, 2), to confirm before it runs on production: a local group's meeting line and Luma link go into what its members read, not into its description (Spec 13.3 names the description; today only members read the two); a stream that was closed for applications takes them again; the vacancies that are hidden keep their applications until the admins have decided them.
10. **People and profiles**, as built (People and Resources, above), to settle with the privacy page (3):
    1. Everyone in the hub sees of everyone in it: name, town and miles, every answer of the application but the one on events (the hours and interests among them), "last active", the teams, and, if they have connected Discord themselves, the Discord name. The line on who sees what (`WhoSees`) names name, town, Discord name and the answers: "last active" and the teams are not in it.
    2. An email address only admins see, on a profile.
    3. The towns are the Census Bureau's places, which are not always the name on someone's mail: an area between two places shows the one where most of its people lived in 2010 (North Asheville, 28804, is Asheville rather than Woodfin), and some show a CDP (29615, Greenville's east side, is Wade Hampton).
11. **Projects**, as built (Projects, above), to settle before the switch:
   1. A stream's old address answers 308 to its new one (`/s/<slug>` to `/projects/<slug>`), for good: links in emails that were sent and in the texts of steps keep working, and a text that links `/s/getting-started` need not be changed.
   2. What a stream kept for its members: its resources are read by everyone in the hub from the switch on (P 15.3: a project is read whole before joining); its instructions and its Discord channel stay its members'. A stream whose resources hold what only members should read needs them moved into its instructions before.
   3. Get started's first step is done by connecting Discord only once its step has `connects_discord`, which no form sets yet: until Manage's step form has it, by SQL. The same for a workshop's recording, a step's report question, and a step's own resources and button label.
   4. The recommended projects and their order (`recommended`), what is listed, and the templates are set in the database until Manage has them: the switch lists every stream and recommends none, so "Join national projects" on Projects is empty until then, with the way to all of them below it.
   5. The email "New request to list a project" goes to every admin (up to 50 a day), its text a placeholder (`emails/hub.tsx`).
   6. The quest that comes with a local community shows to their members once it has a step: the content (2) decides when.
12. **Teams**, as built (Teams, above), to settle before the switch:
   1. A local group's old address answers 308 to its new one (`/g/<slug>` to `/teams/<slug>`), for good, like a stream's; `/groups`, `/vacancies` and `/v/start-a-local-group` lead to "All local teams", Teams and the application to lead a local group. A vacancy's old page (`/v/<slug>`) is gone: 404.
   2. Whoever a lead accepts into a local group or a national team from the switch on is a trial team member, and stays one until Manage has "Make team member"; whoever was a member before is a team member. The words show on Teams, on the team's page, and on the person's profile.
   3. A team's page lists who is in it to everyone in the hub, by name with what they are there. Before v2 only a group's members saw each other; the privacy page (3) has to say so. Members who are not in the hub yet (invited, 9.5) show to the team's own people alone.
   4. A local group's meeting line (`commitment`: "how often it meets") is still a field of its Manage and shows on no page of v2: a team has none (Spec 13.3). Its line and Luma link of before stand first in what its members read (8).
   5. Anyone in the hub creates a local community, without a human in between, and it stands on Teams for everyone within 50 miles at once, with a Discord role and a private channel of its own. Nothing ends one: an admin removes it in its Manage.
   6. The email "New application to become a local group" goes to every admin (up to 50 a day), its text a placeholder (`emails/hub.tsx`). Nothing in the hub decides such an application yet.
   7. "Apply to lead a local group" shows only while the vacancy at `start-a-local-group` exists and is not hidden: on production it does.

## Environment

The names are Railway's service variables. Locally they come from `.env`; real secrets never go into git or the vault (`~/.config/pfp-hub/.env`, chmod 600).

| Variable | Needed | What |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres. On Railway `${{Postgres.DATABASE_URL}}`. |
| `BETTER_AUTH_URL` | yes | The hub's public address, e.g. `https://hub.peopleforapause.org`: sign-in links are built from it, and `https` makes the session cookie `Secure`. Change it when the address changes; everyone signs in again. |
| `BETTER_AUTH_SECRET` | yes | Signs the session cookie: `openssl rand -base64 32`. Changing it signs everyone out. |
| `RESEND_API_KEY` | no | Sends the emails. Without it none is sent; the server says so at start. |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | set it | Names the server actions behind every form: `openssl rand -base64 32`, set once and never changed. Next reads it when the image is built (it is declared as a build argument in the `Dockerfile`). With the same key in every build, a form that was opened before a deploy can still be saved after it. Without it each build makes its own key, and every deploy breaks the forms open at that moment: Save answers "This page couldn’t load", and what was typed is gone (measured on two images of the same code, 2026-11-10). |
| `CRON_SECRET` | for backups | `POST /api/cron/backup` takes `Authorization: Bearer <CRON_SECRET>` and refuses everything while it is unset. The cron service `backup` holds the same value. |
| `B2_KEY_ID`, `B2_APP_KEY`, `B2_BUCKET` | for backups | Backblaze B2: an application key restricted to the bucket, and the bucket's name. Without all three the backup only dumps and uploads nothing. |
| `HUB_LIVE` | set it | `true`: `join` sends each new signup the welcome email, and the server catches up once an hour (Welcome email). Set since the launch of 2026-11-12. Without it the hub records signups as always and sends no welcome email. |
| `MAILERLITE_API_KEY` | set it | Mirrors every new signup to MailerLite. Without it nothing is mirrored; the server says so at start. |
| `MAILERLITE_WEBHOOK_SECRET` | set it | The secret MailerLite shows for the hub's webhook; `/api/newsletter/webhook` refuses everything while it is unset. |
| `JOIN_SIGNING_SECRET` | set it | Netlify signs every signup that the website's proxy sends on with it (Who a limit counts, 2). The Netlify site `peopleforapause` holds the same value under the same name (a secret variable, scope Runtime, in the contexts production, deploy previews and branch deploys): change both together. Without it no signature holds, and every signup counts as a caller without Netlify; the server says so at start. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID` | set them | The Discord application "PFP Hub Bot" (team "People for a Pause"), its bot, and the volunteer server. Without all four Discord is off: no page offers it, and the server says so at start. The application's OAuth2 redirects must hold `$BETTER_AUTH_URL/api/discord/callback`. |
| `RAILWAY_GIT_COMMIT_SHA` | set by Railway | The commit the image was built from: `/api/health` reports it. Declared as a build argument in the `Dockerfile`. |
| `TEST_DATABASE_URL` | tests | The database `npm test` empties; default `postgresql://postgres:postgres@localhost:5443/pfp_hub_test`. |

In production the server refuses to start without the three needed ones, and says at start which of the other two is missing.

## Deploy

Railway builds the `Dockerfile` from `main` once CI is green on the commit. The container applies the migrations, then starts the server on `$PORT`. `/api/health` answers `{"ok":true,"commit":"<sha>"}` while the database is reachable.

How Railway builds and runs the service is set in the service's settings in Railway, not in a file in the repo (Railway stops reading `railway.toml` on 2026-12-01; its replacement, `.railway/railway.ts`, would own the whole project and its variables): the `Dockerfile`; the health check `/api/health`, within 300 s (a new deploy goes live only once it answers, else the running one stays); restart on failure, up to 10 times; and 10 s of draining for the old container. A deployment's manifest shows them (`railway api`, `deployment(id) { meta }`). To deploy `main` again by hand: `railway deployment redeploy --service hub --from-source`. Without `--from-source` the CLI built with Railpack instead and skipped the health check (2026-11-12). A rollback runs the old image, but `/api/health` then reports `"commit":null` until the next deploy from GitHub.

A sign-in link for production, from this checkout:

```sh
set -a; . ~/.config/pfp-hub/.env; set +a
DATABASE_URL="$DATABASE_PUBLIC_URL" BETTER_AUTH_URL=https://<the hub's address> \
  npm run sign-in-link -- you@example.org --create --admin --name "Your Name"
```

## Backups

1. Hourly: the Railway service `backup` (image `alpine:3.22`, which calls the route with `wget`, cron `0 * * * *`) posts to `/api/cron/backup` with `CRON_SECRET`, so that at most an hour of changes is lost. The route (`lib/backup.ts`, after Catalyse's backup job) runs `pg_dump --format=custom`, uploads the dump to the bucket in `B2_BUCKET` as `backups/pfp-hub-<time>.dump` (an upload that fails, as B2's occasional 503 "no tomes available" does, is tried again with a new upload URL, up to 5 times) and deletes every dump there older than 30 days, so that whom the hub deletes is gone from the backups within 30 days. The cron service's log shows each answer (`{"ok":true,"dumpKb":…,"uploaded":…,"expired":…}`).
2. By hand: `curl -X POST -H "Authorization: Bearer $CRON_SECRET" "$HUB_URL/api/cron/backup"` (both in `~/.config/pfp-hub/.env`), or `railway cron` on the service `backup`.
3. Besides: Railway's volume backups of the Postgres service, daily (kept 6 days) and weekly (kept 27 days), restorable in Railway's dashboard (Postgres → Backups).
4. Restore a dump: `pg_restore --clean --if-exists --no-owner -d "$DATABASE_PUBLIC_URL" <file>.dump` with a `pg_restore` of the server's major version (18). The newest from B2, and a try on a local copy: Moving to other hosting, 4. Tried on 2026-11-16: the newest dump, restored locally, had production's row counts, and the hub ran on it.
5. The bucket `pfp-hub-backups` (private, encrypted by B2, EU Central in Amsterdam) is in PFP's own Backblaze account (Simon's login, since 2026-11-16). Its key `pfp-hub-backup` (Read and Write, this bucket only) is `B2_KEY_ID` and `B2_APP_KEY` on the service hub and in `~/.config/pfp-hub/.env`. A dump was 69 KB (2026-11-16), 30 days of them about 50 MB; B2's first 10 GB are free.

## Newsletter

The newsletter is MailerLite (Spec 25), a mirror of `users`: `lib/newsletter.ts`.

1. Each new signup is added to the group "People for a Pause" (email; fields `name`, `state`, `z_i_p`) after `join` has answered, so MailerLite can neither fail nor slow a signup; a signup with a known address sends nothing. A failure is logged as `[newsletter] a signup could not be mirrored`: then run `npm run mirror-newsletter`.
2. Measured on the account (2026-11-10): a subscriber added through the API is active at once and gets no confirmation email, and the account has no automation. If you add an automation on joining the group, it fires for every signup. Someone who unsubscribed in MailerLite cannot be added again through the API, whatever it sends (422 "This subscriber is unsubscribed and cannot be imported"); the mirror sets their flag instead. Only they can resubscribe, through a MailerLite form.
3. An unsubscribe in MailerLite reaches the hub through the webhook `subscriber.unsubscribed` (MailerLite → Integrations → Webhooks; it signs each request with HMAC-SHA256 of the body in the header `Signature`) and sets `newsletter_unsubscribed_at` (proven on production on 2026-11-11: a TEST subscriber set to unsubscribed through MailerLite's API had the flag within a second). The route reads at most 1 MB of whatever is posted to it, before it checks the signature. A resubscribe in MailerLite does not clear it. The webhook points at `$HUB_URL/api/newsletter/webhook` (MailerLite id `203755672439882859`): change its address when the hub's address changes. A refused signature is logged as `[newsletter] webhook signature refused`. Unsubscribes the webhook missed are caught up by `npm run mirror-newsletter` (MailerLite refuses those addresses, and the mirror sets their flag).
4. The group "Journalists" is never touched. Send newsletters to the group, never to all subscribers.

## Welcome email

The welcome email (Spec 5; `emails/welcome.tsx`, `lib/welcome.ts`) goes to everyone who signed up, once: from "People for a Pause", signed "The People for a Pause team", with a sign-in link valid 14 days, greeting by first name only where `greetingNameOf` accepts it. Its text is the core team's, word for word (Simon's document of 2026-11-12): it names nothing the hub holds, so the hub's content can change without it. With v2 its link opens the application, and a second button leads to our events (The way in, 1): that paragraph is a placeholder until the core team approves it (Publishing, 9).

1. Never twice: `welcomed_at` is set before the mail leaves (taken back if Resend refuses it), under one lock for all claims, and Resend gets the idempotency key `welcome/<user id>`. One mail per inbox: of `jane@…` and `jane+pfp@…` only the first gets it. Nobody who unsubscribed from the newsletter gets it.
2. At most 300 an hour, hub-wide (`WELCOME_CAP_PER_HOUR` in `data/welcome.ts`; counted from `welcomed_at`, every send included): the form takes any address, and the limits on signups hold back one caller, not somebody with many addresses (Who a limit counts, 3), so this bounds what anybody can make the hub send. Whoever is over it is left unwelcomed until the catch-up (3). It is set where signups in honest numbers never get, so when it is reached somebody should look: the first time in a day, every admin gets the email "The hub has reached its cap of welcome emails", which says how many wait (`tellAdminsOfTheCap` in `lib/welcome.ts`, logged as `[welcome] the hourly cap is reached`; the day is counted in the server's memory, so a deploy may bring a second one). Then look at the newest signups: `select created_at, email, name, zip, source from users order by created_at desc limit 100` on production, or the newest subscribers of MailerLite's group. If they are made up, remove `HUB_LIVE` on Railway: the hub goes on recording signups and mails nobody until it is set again.
3. New signups: `join` sends it after its response while `HUB_LIVE=true`. An address the hub has gets a sign-in link instead, "Welcome back to People for a Pause", which says it is already signed up (`deliverSignInLink`: valid an hour, within the sign-in page's limit per inbox), so that whoever signs up again is let in. Over the cap it logs `[join] the hourly cap of welcome emails is reached`, a failure `[join] the welcome email could not be sent`. While `HUB_LIVE=true` the server also runs the catch-up once an hour (`instrumentation.ts`, logged as `[welcome] catch-up`): `welcomeEveryone`, the run below, sends to everyone left over, up to the cap.
4. Everyone before, once at the launch (and to catch up failures): `npm run welcome-everyone -- --dry-run` counts, without it sends, oldest signup first, a mail every 1.2 s (Resend allowed 10 requests a second, measured 2026-11-11); stops after 5 failures in a row and at the cap. An address whose mail could not be sent goes to the back of the line (`welcome_failed_at`), whoever failed last at the very end: the next run, and the hourly catch-up, reach everybody else first, and addresses that fail every time stop a run only at its end, where they are tried again. `--max <n>` stops after n mails; `--only a@x,b@y` sends to these only. Resend is on Pro since 2026-11-11 (50,000 mails a month, no daily limit): a send answers with the header `x-resend-monthly-quota`, the mails used so far, and with `x-resend-daily-quota` only on the Free plan (100 a day), which is how to tell the plan with a key that only sends. Stop it whenever; run it again and it goes on where it stopped. Against production: as the sign-in link in Deploy, with `RESEND_API_KEY` set.

## Discord

Discord is PFP's volunteer server, and the hub is the only way in: `lib/discord.ts`. This is the live hub's Discord with one change: what carries a role and a channel (2). That everyone in the hub may connect, and what else Spec 17 says, comes with v2's pages.

1. A member of what carries a role (2) gets "Connect Discord" on its page (one blurple bar at its top; whoever is no member sees nothing of Discord there) and on their profile. So does an admin, who may connect without being a member of anything, on their profile. Nobody else gets onto the server through the hub. It goes through Discord's consent screen (`identify`, `guilds.join`), which one line below the button announces (`DiscordConsent` in `components/discord.tsx`: keep it true to the scopes); back in the hub, the person's Discord id and name are stored and the bot adds them to the server with the roles of every stream and local group they are a member of (one who is on the server already just gets the roles). Then the bar offers "Open channel", to the group's channel, and the profile names the Discord account. Discord never signs anybody in, and the hub keeps no Discord token.
2. Every team (a local community, a local group, a national team) and every project that is listed for everyone has a role and a channel (Spec 17; `carriesDiscord` in `lib/kinds.ts`). A team's project is talked about in its team's channel and has none; an unlisted project, a quest nobody joins (Get started) and a vacancy have none. Creating one in the hub makes both: the role named like the group, a text channel named like its address, which `@everyone` does not see and the role does. A Save of Manage by an admin makes what a group lacks.
3. The roles follow the memberships: Accept gives the role, Undo, Remove and Leave take it away, a lead gets it when they are named, an admin with "Join stream" or "Join group", and a group removed from the hub deletes its role (its channel stays, for the server's admins only). The bot only adds and removes the roles the hub made; roles given on Discord by hand stay. Someone who left the server is not added back until they connect again. Whoever connects another Discord account than the one they had keeps the hub's roles on the new one only: the first loses them, and stays on the server without them.
4. An existing channel (Town halls, Op-eds): in Manage, Admin, "Discord channel" (or in the form that creates the group), paste the channel's link (right-click the channel → Copy Link) or its id, and Save. The channel's name is not enough, and the form says so; above the field it names the channel the group has now. The bot makes it private to the group's role, and deletes the channel the hub had made for the group if nobody wrote in it. Who used to see the channel and is not a member in the hub loses it: give them the role on Discord by hand, or have them join through the hub. Or open the channel to everyone again: on Discord, delete the `@everyone` overwrite the bot set (the channel → Edit Channel → Permissions; through the API, `DELETE /channels/<channel>/permissions/<server id>`). The bot sets the overwrites only at the moment a channel is tied and never again, so the channel stays open and stays the group's channel in the hub; tying it anew hides it again. `#write-to-newspapers` is open like this since 2026-11-12.
5. On the server, the bot's role "PFP Hub Bot" must stay above every role the hub made (Server Settings → Roles: new roles land below it; don't drag one above it) and keep its permissions (Manage Roles, Manage Channels, View Channels, Create Invite: `268436497`). Roles above it, such as Admin, it cannot give or take, and it never needs to.
6. When Discord fails an action, the server logs `[discord] …` and the action stands; `npm run discord-sync` catches up. The server makes a group's role and channel one run at a time, so that an Add and a Save right after it do not each make one (they did, on 2026-11-11); the script is a process of its own, so run it when no admin is adding groups.

## Deleting a person

A person deletes their own account in the hub: "Delete account" on their profile, then "Delete my account" on `/me/delete`. That does what the command below does (3 and 4 hold for it too), with the same refusals (5), and signs them out. If Discord or MailerLite fails, the account stays and the page asks them to try again; the server's log says `[delete-account] Discord or MailerLite failed`. Each deletion leaves a line `[delete-account] <time> deleted: …` in the server's log on Railway, naming only ids.

The privacy page (https://peopleforapause.org/privacy/) also offers deletion on request, through the website's contact form, for whoever does not use the hub (and for an admin or a lead). The command does it: `scripts/delete-person.ts`.

1. It needs the production values in `~/.config/pfp-hub/.env`, which only Simon's machine has. Without them, ask Simon, or ask Claude in his session: "delete the person `<email>` from the hub".
2. In a terminal, in this repository's folder, first look what it would do, then do it:

   ```sh
   set -a; . ~/.config/pfp-hub/.env; set +a
   DATABASE_URL="$DATABASE_PUBLIC_URL" npm run delete-person -- someone@example.org --dry-run
   DATABASE_URL="$DATABASE_PUBLIC_URL" npm run delete-person -- someone@example.org
   ```

   Use the address they signed up with; capitals don't matter. It prints what it found and does: in the hub, at MailerLite, on Discord. It ends with a line `[delete-person] <time> deleted: …` naming only ids, no address or name: keep that line where the request is answered if you want a record. Then answer the person.
3. What it reaches:
   1. The hub: their row in `users`, and with it their applications and memberships, steps done, their own requests, sessions and sign-in links. Where they decided on someone's application, the decision stays, without their name; a task of theirs is open again, and what they created or sent for a group stays, without their name.
   2. MailerLite: their subscriber, in every group (also "Journalists"), by **Forget**: MailerLite erases all their data within 30 days. (Delete would keep it.) Also someone who is only in MailerLite, not in the hub.
   3. Discord: it takes away the hub's roles, so they no longer see the channels of streams and groups. They stay on the server; kick them there by hand if they ask for that.
4. What it does not reach:
   1. Backups: Railway's volume backups keep a copy for up to 27 days (Backups, 3), the B2 dumps for 30 days (Backups, 1). Then they are gone by themselves.
   2. Emails already sent stay in their inbox, and in Resend's log of sent emails.
   3. Their Discord messages stay; they can delete them themselves, and the server's admins can.
   4. Their message through the contact form (Formspree), and anything somebody copied out of the hub.
   5. If they sign up again, they are a new person.
5. It refuses:
   1. An admin. Take the flag away first: Railway → project `pfp-hub` → Postgres → Data → `users`, their row, `is_admin` to false. Then run it again.
   2. A lead of a stream or local group, naming the groups: name another lead in Manage first.
6. If Discord or MailerLite fails, it stops before it deletes the row in the hub: run it again, and it goes on where it stopped. A run for an address nobody has changes nothing.

## Who a limit counts

The limits are in `lib/join.ts` and `lib/sign-in.ts`; the counts live in the server's memory (`lib/rate-limit.ts`) and start again on every deploy, a day's counts too: after a deploy every caller has a full allowance. Each limit remembers 50,000 callers. One that has more forgets whoever has been quiet longest and refuses nobody for it (logged as `[rate-limit] … is full`): a count kept for a day must not shut new callers out for a day.

1. A caller is the first address in `X-Forwarded-For`, which Railway's edge writes itself (measured 2026-11-10: a forged header did not reset the count). An IPv6 address counts as its /48: one holder can have all of a /48, which is 65,536 networks of the size a home gets, and a free tunnel hands one out. Railway's edge takes IPv4 only, so IPv6 callers are visitors of the website's `*.netlify.app` addresses (2). To check on production: post the sign-in page's form 31 times within ten minutes for an address nobody has, each time with another made-up `X-Forwarded-For` header. The 31st has to be refused (a redirect to `/sign-in?error=rate-limited`); if it is not, the header can be forged and `lib/client-ip.ts` has to read another one.
2. The website's form reaches `/api/join` through Netlify's proxy, so its caller is Netlify for every visitor: one of Netlify's many addresses (37 for 110 requests on 2026-11-11). Netlify signs what it sends on: `signed = "JOIN_SIGNING_SECRET"` on the redirect in the website's `netlify.toml` puts a JWS into `X-Nf-Sign` (HMAC-SHA256 with the secret that the Netlify site and the hub both hold; made for each request, valid 5 minutes), which `lib/netlify.ts` checks. On a signed request `join` counts the visitor, whom Netlify names in `X-Nf-Client-Connection-Ip`: 60 requests a day (any 24 hours), and no limit that the visitors share. A person signs up once, and a lecture hall behind one address still can; the 61st request of a day from one address is refused, and the form says "Something went wrong. Please try again." Every request counts, whatever becomes of it, also one for an address the hub already has: an allowance that such a request left alone would tell whether an address is known (`CLAUDE.md`, rule 8). Netlify writes both headers itself, over whatever a visitor sent under their names, and no `Connection` header made it leave one out (measured 2026-11-11, when the limit was 100 in ten minutes: of 100 requests through the website, each naming another visitor, the 95th was refused as the same visitor's hundred-and-first). Signed requests that name no visitor, of which there has been none, share one visitor's allowance: should Netlify ever stop naming the visitor, that is 60 signups a day for everybody together, and the log says `[netlify] a signed request names no visitor`. A deploy preview of the website signs with the same secret and counts like the website.
3. A request without a signature that holds did not come from the website's form: it gets 5 requests a day for the address it connected from, whatever visitor it names. The limits hold back one caller, not a crowd: whoever has many addresses has an allowance for each (5 a day without Netlify, 60 a day through the website). What a crowd can make the hub mail is bounded by the cap on welcome emails, and the admins hear when it is reached (Welcome email, 2).
4. The server logs `through Netlify` or `not through Netlify` with every signup, `rate-limited by visitor` or `rate-limited by peer` with every refused request, and `[netlify] signature refused: …` with every signature that does not hold, which anybody can send. Whether the website's own requests are signed: post the website's form once and look for `[join] created, through Netlify`. If that says `not through Netlify`, the secret differs between Netlify and Railway, or Netlify signs differently. The website's visitors then count as callers without Netlify, 5 requests a day for each of Netlify's addresses (it used 37 for 110 requests): a quiet day's signups still get through, many of a busy day's are refused, and `rate-limited by peer` shows those. Give both sides the same value again (Environment).
5. The alarm: the first time in a day that a caller without a signature that holds is refused (`rate-limited by peer`), or that a request carries a signature that does not hold, every admin gets the email "The hub may be refusing the website’s signups" (`alarm` in `lib/join.ts`; the day is counted in memory, so a deploy may bring a second one). Either can be a stranger trying the hub. To check: sign up once through peopleforapause.org/join and look in the hub's log on Railway for `[join] created, through Netlify`; then for `[netlify] signature refused: …` around the refusals. `through Netlify`: nothing is wrong with the website, somebody tried the hub. `not through Netlify`: do as 4 says.

## Content security policy

Every page comes with a Content-Security-Policy (`lib/csp.ts`; `proxy.ts` sends it): scripts, styles, fonts and images come from the hub itself, forms post to the hub, and nothing frames it. A script runs only with the nonce of its page, which Next puts on its own scripts, or loaded by one that has it. A script that got into a page's HTML any other way does not run, and neither does an `onclick="…"` or a `javascript:` link.

1. Browsers enforce it since 2026-11-12, 14:45 CET, after an hour and a half in which they only reported (`Content-Security-Policy-Report-Only`, which blocks nothing) and reported nothing of the hub's own. Nor did they in the five days after: none of the 73 reports up to 2026-11-17 was the hub's (2). `CSP_HEADER` in `lib/csp.ts` names the header: to try a changed policy on production first, or if the policy ever blocks something the hub needs, make it the report-only one again.
2. A browser posts what it blocks to `/api/csp-report`, and the server logs a line for each: `[csp] enforce: script-src-elem blocked inline on https://hub.peopleforapause.org/s/getting-started (script …; <browser>)`, with `report` while the policy only reports. Read them with `railway logs --service hub --filter csp --lines 200`: that is the running deployment's; `railway logs <deployment id> --service hub --filter csp --lines 1000` reads an earlier one, and `railway deployment list --service hub` names them. Whose a line is, `script` says. The hub's is an address of the hub (`https://hub.peopleforapause.org/…`, the page itself if its HTML is at fault). `chrome-extension`, `moz-extension`, `safari-web-extension`, `webkit-extension://…` and `user-script` are a visitor's extensions. `about` (so far line 1029, on `/sign-in` and `/sign-in/link`) is Microsoft's mail scanner, which opens the links in the hub's emails seconds after they leave, from Microsoft's addresses, in a browser that adds scripts of its own. `unknown` is a stylesheet's doing, and the hub's asks for its own two fonts only: a font from another site (`fonts.gstatic.com`, `cdn.scite.ai`) or a `data` image is an extension's too. What to act on is a line whose `script` is the hub's, or that names an address of the hub as blocked. The lines leave out every address's query (a sign-in link's token is in one), and a caller's first 20 reports of an hour are logged.
3. What a change has to keep to: `CLAUDE.md`, Layout. A page that needs something from another site gets that site into the policy, by name and for that kind of thing only.
4. To try a change against the policy, run the walkthrough against a production build: in development the policy allows more, since Next's tooling evaluates code and writes styles into the page. `npm run build`, then `BETTER_AUTH_URL=http://localhost:3100 npx next start -p 3100` with the four `DISCORD_*` as in The look check, then `python3 scripts/walkthrough.py http://localhost:3100`. The walkthrough fails on whatever the policy blocks (a console error), and each is a `[csp]` line in that server's output. While browsers only report, look at those lines: Chromium then says nothing the walkthrough would fail on.

## Dependencies

`npm audit` is quiet since 2026-11-17, with two packages that the hub's own dependencies bring along replaced by `overrides` in `package.json`. Nothing a request sends reaches either: they merge the hub's own settings, when an email's text is made and when Prisma's command line starts. Take an entry out once the dependency above it has caught up, and see that `npm audit` stays quiet about it.

1. `@react-email/render` 2.2.0, where `@react-email/components` pins 2.0.6: it makes an email's text with `html-to-text` 10, which no longer uses `deepmerge` (GHSA-gcqx-w48m-w2h4; no release of `deepmerge` fixes it). Every email of the hub came out the same with both, HTML and text (2026-11-12). Out once `@react-email/components` asks for 2.2.0 or later itself.
2. `deepmerge-ts` 8, where `@prisma/config` pins 7.1.5 (GHSA-ggr8-5vv4-36mx): Prisma's command line merges its configuration with it. Out with Prisma 7.10.1 or later, which is a migration of its own.

## Production

The hub runs on Railway (workspace `PauseAI`, project `pfp-hub`, environment `production`): the service `hub` (this repository's `main`, deployed once CI is green), `Postgres`, and the cron service `backup` (Backups). Address: https://hub.peopleforapause.org (`BETTER_AUTH_URL` since 2026-11-11); the Railway address https://hub-production-0884.up.railway.app still answers, and the website's proxy points there. The website (`PauseAI/P4P`) proxies its form to `/api/join` in its `netlify.toml`. Values for working against production (`DATABASE_PUBLIC_URL`, `HUB_URL`, the secrets) are in `~/.config/pfp-hub/.env`.

The repository is private since 2026-11-10 (Who a limit counts described a weakness of the signup limits, which Netlify's signature closed on 2026-11-11; whether it becomes public again is undecided). On GitHub Free that means: Actions minutes come from the org's shared 2,000 a month (CI takes about 2 minutes a run); the ruleset on `main` (no deletion, no force push) is no longer enforced, so nothing but rule 7 of `CLAUDE.md` keeps pushes off `main`; no code scanning and no secret scanning.

Signups before 2026-11-10 went to a Supabase project; its rows were copied into `users` on 2026-11-10 (an export lies beside the `.env`).

## Moving to other hosting

How to bring the hub, and the website if it moves too, up on other accounts (a Railway project, a Netlify site and a GitHub org of PFP's own) from what Simon's machine holds: the checkouts of both repositories, `~/.config/pfp-hub/.env` and the dumps in B2 (Backups). Nothing below needs the old project. Keep the address `https://hub.peopleforapause.org` and the secrets in `.env` (on 2026-11-15 each was the value on Railway): then everyone stays signed in, the links in emails already sent keep working, and Discord's OAuth redirect, MailerLite's webhook and Resend's sender need no change. Outside the new accounts only the hub's two DNS records (8), the website's proxy (9) and the privacy page (10) change. In this order:

1. **Code**: this repository and `PauseAI/P4P` (the website). Push each checkout to a repository of the new org: `git fetch origin` while GitHub answers, then `git push <new remote> origin/main:refs/heads/main`. CI needs no secret.
2. **A last dump**, if the old hub still answers: Backups 2. Then, if you can, `railway down --service hub` in the old project, so that nothing is written there after the dump; the website's signups fail until 9. Otherwise the newest hourly dump is it, and what was written since is lost: its signups are still the newest subscribers of MailerLite's group "People for a Pause", who can be asked to sign up again.
3. **The project**, with the CLI logged in to the new account, in this folder. Every service goes to EU West (Amsterdam, `europe-west4-drams3a`) as before, since the privacy page names the Netherlands; if `railway environment config --json` shows a service in a second region (`multiRegionConfig`), scale that one to 0 (`<region>=0`).

   ```sh
   railway init --name pfp-hub --workspace "<workspace>"
   railway add --database postgres         # the service Postgres: postgres-ssl:18 with a volume
   railway service scale --service Postgres eu-west=1
   railway tcp-proxy create --port 5432 --service Postgres
   # The database's public address: for 4, and as DATABASE_PUBLIC_URL in .env.
   railway variable list --service Postgres --json \
     | jq -r '"postgresql://\(.PGUSER):\(.PGPASSWORD)@\(.RAILWAY_TCP_PROXY_DOMAIN):\(.RAILWAY_TCP_PROXY_PORT)/\(.PGDATABASE)"'
   ```

4. **The database from the newest dump**: download it, then restore it into the new database (its address from 3) with a `pg_restore` of the server's major version. `pg_restore` says nothing when it succeeds; into a database that has the schema already it replaces it (tried on 2026-11-15).

   ```sh
   set -a; . ~/.config/pfp-hub/.env; set +a
   mkdir -p /tmp/pfp-restore && cd /tmp/pfp-restore
   AUTH=$(curl -fsS -u "$B2_KEY_ID:$B2_APP_KEY" https://api.backblazeb2.com/b2api/v2/b2_authorize_account)
   TOKEN=$(jq -r .authorizationToken <<<"$AUTH"); API=$(jq -r .apiUrl <<<"$AUTH"); DL=$(jq -r .downloadUrl <<<"$AUTH")
   BUCKET_ID=$(curl -fsS -H "Authorization: $TOKEN" -H 'Content-Type: application/json' "$API/b2api/v2/b2_list_buckets" \
     -d "$(jq -nc --arg a "$(jq -r .accountId <<<"$AUTH")" --arg b "$B2_BUCKET" '{accountId: $a, bucketName: $b}')" \
     | jq -er '.buckets[0].bucketId')
   NAME=$(curl -fsS -H "Authorization: $TOKEN" -H 'Content-Type: application/json' "$API/b2api/v2/b2_list_file_names" \
     -d "$(jq -nc --arg b "$BUCKET_ID" '{bucketId: $b, prefix: "backups/", maxFileCount: 10000}')" \
     | jq -er '.files | max_by(.uploadTimestamp) | .fileName')
   echo "$NAME"   # backups/pfp-hub-<UTC time>.dump: is it the time you expect?
   curl -fsS -H "Authorization: $TOKEN" -o latest.dump "$DL/file/$B2_BUCKET/$NAME"
   docker run --rm --network host -v "$PWD":/backup postgres:18 \
     pg_restore --clean --if-exists --no-owner -d "<the database's address>" /backup/latest.dump
   ```

   Then `rm -rf /tmp/pfp-restore`: a dump holds everyone's details. Without `.env`: in the Backblaze account, Application Keys → a new key for the bucket, Read and Write (the backup lists, writes and deletes; a restore reads); or Browse Files → `backups/` → the newest → Download.

   To try a dump without touching production, restore it into a local Postgres and run the hub on it, in a shell that has not loaded `.env` (with its keys the local hub would mail people and change their Discord roles):

   ```sh
   docker run -d --name pfp-restore -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=railway -p 127.0.0.1:5444:5432 postgres:18
   until docker exec pfp-restore pg_isready -h 127.0.0.1 -U postgres -q; do sleep 1; done
   # the docker run … pg_restore above, with -d postgresql://postgres:postgres@127.0.0.1:5444/railway; then, in this folder:
   export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5444/railway \
     BETTER_AUTH_URL=http://localhost:3000 BETTER_AUTH_SECRET=restore-test
   npx prisma migrate deploy     # "No pending migrations to apply."
   npm run sign-in-link -- <an admin's address>
   npm run dev
   docker rm -f pfp-restore      # afterwards, with /tmp/pfp-restore
   ```

5. **The service hub**, with its variables (6) before its first deploy; its settings are those of Deploy.

   ```sh
   railway add --service hub
   railway service scale --service hub eu-west=1
   # Settings through Railway's API: `railway environment edit` answered "No changes to apply"
   # to a new cron schedule on 2026-11-16 and changed nothing.
   settings() {  # settings <service> '<ServiceInstanceUpdateInput as JSON>'
     local p; p=$(railway status --json)
     railway api 'mutation($s:String!,$e:String!,$i:ServiceInstanceUpdateInput!){ serviceInstanceUpdate(serviceId:$s, environmentId:$e, input:$i) }' \
       --raw-var s="$(jq -r --arg n "$1" '.services.edges[].node | select(.name == $n) | .id' <<<"$p")" \
       --raw-var e="$(jq -r '.environments.edges[0].node.id' <<<"$p")" --var i="$2"
   }
   settings hub '{"builder":"DOCKERFILE","dockerfilePath":"Dockerfile","healthcheckPath":"/api/health","healthcheckTimeout":300,"restartPolicyType":"ON_FAILURE","restartPolicyMaxRetries":10,"drainingSeconds":10}'
   # the variables (6), then:
   railway service source connect --repo <org>/pfp-hub --branch main --service hub
   railway environment edit --service-config hub source.checkSuites true   # deploys once CI is green: check that it took
   railway domain --service hub --port 3000                         # a *.up.railway.app address, for 9
   railway domain hub.peopleforapause.org --service hub --port 3000  # prints the records for 8
   ```

   Check every setting with `railway environment config --json`. Without GitHub: `railway up --service hub --ci` from this checkout; `/api/health` then reports `"commit":null`. The container migrates at start, which on the restored database does nothing.
6. **The variables of hub**:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
   | `PORT`, `BETTER_AUTH_URL`, `HUB_LIVE` | `3000`, `https://hub.peopleforapause.org`, `true` |
   | `BETTER_AUTH_SECRET`, `CRON_SECRET`, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, `JOIN_SIGNING_SECRET` | `.env`. If lost, new ones (`openssl rand -base64 32`, `JOIN_SIGNING_SECRET` `openssl rand -hex 32`): a new `BETTER_AUTH_SECRET` signs everyone out, a new `JOIN_SIGNING_SECRET` goes to the Netlify site too (9). |
   | `RESEND_API_KEY`, `MAILERLITE_API_KEY` | `.env`; if lost, a new key at Resend (API Keys, sending access) or MailerLite (Integrations → API). |
   | `MAILERLITE_WEBHOOK_SECRET` | `.env`; if lost, MailerLite → Integrations → Webhooks → "pfp-hub unsubscribe" (Newsletter 3) shows it. |
   | `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID` | `.env`; if lost, the Discord developer portal, application "PFP Hub Bot" (team "People for a Pause"): OAuth2 for the id and a new secret, Bot → Reset Token; the server's id is `1553801101848092752`. |
   | `B2_KEY_ID`, `B2_APP_KEY`, `B2_BUCKET` | `.env` (Backups). |

   Set them without printing a value:

   ```sh
   set -a; . ~/.config/pfp-hub/.env; set +a
   for k in BETTER_AUTH_SECRET CRON_SECRET NEXT_SERVER_ACTIONS_ENCRYPTION_KEY JOIN_SIGNING_SECRET RESEND_API_KEY \
     MAILERLITE_API_KEY MAILERLITE_WEBHOOK_SECRET DISCORD_CLIENT_ID DISCORD_CLIENT_SECRET DISCORD_BOT_TOKEN DISCORD_GUILD_ID B2_KEY_ID B2_APP_KEY B2_BUCKET; do
     printf %s "${!k}" | railway variable set "$k" --stdin --service hub --skip-deploys
   done
   railway variable set 'DATABASE_URL=${{Postgres.DATABASE_URL}}' PORT=3000 \
     BETTER_AUTH_URL=https://hub.peopleforapause.org HUB_LIVE=true --service hub --skip-deploys
   ```

7. **The service backup**:

   ```sh
   railway add --service backup --image alpine:3.22 \
     --variables 'CRON_SECRET=${{hub.CRON_SECRET}}' --variables 'HUB_URL=https://${{hub.RAILWAY_PUBLIC_DOMAIN}}'
   railway service scale --service backup eu-west=1
   START=$(cat <<'SH'
   sh -c 'wget -qO- -T 300 --post-data= --header "Authorization: Bearer $CRON_SECRET" "$HUB_URL/api/cron/backup"'
   SH
   )
   settings backup "$(jq -nc --arg c "$START" '{startCommand: $c, cronSchedule: "0 * * * *", restartPolicyType: "NEVER"}')"   # settings: 5
   railway cron list --service backup   # "Schedule: 0 * * * *"
   ```

8. **DNS**, at Namecheap (both domains on its BasicDNS, `dns1`/`dns2.registrar-servers.com`). The records on 2026-11-15:
   1. The hub: on peopleforapause.org, CNAME `hub` → `rq0l00yb.up.railway.app.` and TXT `_railway-verify.hub` (`railway-verify=…`). A move changes both, to what `railway domain hub.peopleforapause.org` printed (5); nothing else changes for the hub.
   2. The website, on both domains: A `@` → `75.2.60.5` and `99.83.231.61` (Netlify's load balancer, the same for every site) and CNAME `www` → `peopleforapause.netlify.app.`. A new Netlify site changes the two `www` records to its own `<name>.netlify.app.`.
   3. Mail, unchanged by a move: on peopleforapause.org MX `eforward1`–`5.registrar-servers.com` (Namecheap's forwarding of hello@ and press@) and TXT `v=spf1 include:_spf.mlsend.com include:spf.efwd.registrar-servers.com ~all`; on pfpai.org MX `mx1`/`mx2.privateemail.com` (the team's mailboxes) and TXT `v=spf1 include:_spf.mlsend.com include:spf.privateemail.com ~all`; on both a TXT `mailerlite-domain-verification=…` and `_dmarc` `v=DMARC1; p=none;`.
   4. Resend, on both domains: TXT `resend._domainkey` (DKIM) and CNAME `send` → `send.forge.rmta.net.` (the hub sends from peopleforapause.org). They belong to the Resend account, not to the hosting: only a new Resend account brings new ones.
9. **The website.** Its proxy in `netlify.toml` (P4P) sends `/api/join` to `https://hub-production-0884.up.railway.app/api/join`, the old project's address: point it at the new one (5) either way, since while the old project runs, the website's signups land there. If the website moves too: a Netlify site from `<org>/P4P` (the build is in `netlify.toml`: `npm run build`, publish `dist`; Node from `.nvmrc`; the adapter makes `/api/next-event` a function), or `netlify deploy --build --prod` from the checkout without GitHub. Its one variable: `JOIN_SIGNING_SECRET`, the hub's value, secret, scope Runtime, in every deploy context (`signed` on the proxy needs it; Who a limit counts, 2). Its domains: `peopleforapause.org` (primary), `www.peopleforapause.org`, `pfpai.org`, `www.pfpai.org`; while a domain is still on another team's site, Netlify asks for a TXT record `netlify-challenge` first. Then 8.2. To check: sign up once on peopleforapause.org/join; the hub's log says `[join] created, through Netlify` (Who a limit counts, 4).
10. **The privacy page** (`src/content/pages/privacy.md` in P4P, "The services we use"): Railway's line says the account belongs to PauseAI Global and that its administrators can access the database. Say whose account it is now, and the region if it changed; the same for any other service that changed hands; then the date at its top.
11. **Checks**: `https://hub.peopleforapause.org/api/health` reports the commit; a sign-in link (Deploy) signs you in; 9's signup arrives; after `railway cron run --service backup --yes` the cron's log shows `"uploaded":"backups/…"`. Then update Production, above.
12. **If the old project keeps running**, it keeps the keys: give the new project a new B2 application key and delete the old one (Backblaze → Application Keys), else the old hub's hourly dumps land in the bucket and the newest dump is no longer the hub's. Then new keys for Resend, MailerLite and the Discord bot, and the old ones revoked.

Without the DNS of peopleforapause.org the hub can run on another address, but whatever names it changes: `BETTER_AUTH_URL` (everyone signs in again, and the links in emails already sent stop working), the Discord application's OAuth2 redirect `<address>/api/discord/callback`, MailerLite's webhook (Newsletter 3) and the website's proxy.
