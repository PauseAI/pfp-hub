# pfp-hub

People for a Pause volunteer hub: a Next.js app with Prisma on Postgres and Better Auth, one Docker service on Railway. What it has to do and why: the shared vault's project `,create onboarding flow for PFP` (its Spec). How we code here: `CLAUDE.md`.

> **Status, 2026-11-10:** built: the platform (schema, access rules, `/api/join`, sign-in), the pages a volunteer sees, and Manage (leads and admins enter the content; admins add and remove streams, local groups and vacancies). Not yet: applying and its review ("Apply to join" and "Apply" stand on their pages and do nothing), Discord. The website's signups still go to the Supabase function (last section) until the hub is live on Railway.

## Run it locally

Needs Node 24 and Docker.

```sh
npm install
cp .env.example .env
docker compose up -d      # Postgres on 127.0.0.1:5442 (development) and :5443 (tests)
npm run migrate           # bring the development database to the latest migration
npm run dev               # http://localhost:3000
```

1. Sign in: `npm run sign-in-link -- you@example.com --create --admin` prints a link. Without `RESEND_API_KEY` no email is sent; the dev server prints each one to its log instead, link included.
2. Sign up as the website does: `curl -X POST http://localhost:3000/api/join -F name=Test -F email=test@example.com -F zip=52240`.
3. Something to look at: `npm run seed` fills the local database with made-up streams, local groups, vacancies and people, and lists whom to sign in as (`npm run sign-in-link -- member@seed.example`): one who has not answered the onboarding, one with nothing nearby, an applicant who waits, a member, a lead, an admin. Until applying exists it is the only way to members and applications. It refuses a database that is not on this machine.
4. Content of your own: sign in as an admin (1, or `admin@seed.example`) and use "Add to the hub" on the main page (Manage, below).

## Commands

| Command | What it does |
| --- | --- |
| `npm run check` | Everything CI checks: Prisma client, types, lint, formatting, tests. Run before a pull request. |
| `npm test` | The tests (vitest): the access rules, `join`, sign-in. Needs `docker compose up -d`; rebuilds and empties the database in `TEST_DATABASE_URL`, which must be named `…_test`. |
| `npm run smoke` | The Docker smoke test: builds the image as Railway does, starts it against a throwaway Postgres in Docker and drives it over HTTP: migrations at start, `/api/health`, a signup, a whole sign-in. Needs only Docker and Node. Every item ends with it passing on `main`. |
| `npm run new-migration <name>` | After editing `prisma/schema.prisma`: writes `prisma/migrations/<time>_<name>/migration.sql`, the step from the local database to the schema. Review it, then `npm run migrate` and `npm run generate`. |
| `npm run migrate` | Applies the migrations (`prisma migrate deploy`); the container runs it at every start. |
| `npm run generate` | Regenerates the Prisma client into `generated/` (not in git). |
| `npm run sign-in-link -- <email> [--create] [--admin] [--name "Full Name"]` | Prints a link that signs that person in: valid 14 days, once. `--create` adds the person if the address is unknown, `--admin` makes them an admin. |
| `npm run seed` | Replaces every stream, group and vacancy of the local database with made-up ones and adds the people to see them as (above, 3). Local stack only. |
| `npm run format` | Prettier, over everything. |
| `npm run generate-zip-states` | Rebuilds `lib/zip3-states.json` (ZIP to state) from the Census Bureau's file. |
| `npm run generate-zip-centroids` | Rebuilds `lib/zip-centroids.json` (where each ZIP code area lies, for distances) from the Census Bureau's gazetteer. Needs `unzip`. |

## Layout

`app/` pages, server actions and route handlers · `components/` what pages are built from · `data/` the data-access module, the only code that queries the database · `lib/` the other server code · `emails/` email templates · `prisma/` schema and migrations · `scripts/` the commands above · `test/` the test harness · `proxy.ts` keeps sessions sliding. More in `CLAUDE.md`.

What is served:

| Address | What |
| --- | --- |
| `/api/join`, `/api/health` | The website's form; the health check. |
| `/api/cron/backup` | The nightly backup (Backups, below); `POST` with `CRON_SECRET`. |
| `/sign-in`, `/sign-in/link?token=…` | Asking for a sign-in link; where a link lands (its button signs in). |
| `/welcome` | The onboarding, once: every page below sends there until its two answers are given. |
| `/` | The main page: your groups and streams, local groups near you, streams to join. |
| `/s/<slug>`, `/s/<slug>/<n>` | A stream, or Quick actions; its n-th step. |
| `/g/<slug>`, `/groups` | A local group; all local groups, nearest first. |
| `/v/<slug>`, `/vacancies` | A vacancy; the open vacancies. The main page's last line links the vacancy with the slug `start-a-local-group`. |
| `/me`, `/me/edit`, `/p/<id>` | Your profile, its form, somebody else's profile. |
| `/manage/<slug>`, `/manage/<slug>/content`, `/manage/<slug>/step`, `/manage/<slug>/step?id=<id>` | Manage, for the lead of a stream or local group and for admins: its members, its steps and what admins set; the form of its content; the form of a new step, and of an existing one. |
| `/manage` | "Add to the hub", for admins: a new stream, local group, vacancy or roadmap (Quick actions). |

## Manage

How the content gets into the hub (Spec 15, 18): no seed and no script, the core team types it in.

1. An admin is whoever has `is_admin` on their row: `npm run sign-in-link -- <email> --admin` sets it (with `--create` for somebody who has not signed up). There is no page for it.
2. Admins have "Add to the hub" on the main page: a kind and a name make an empty stream, local group, vacancy or roadmap at an address taken from the name ("Town halls" is `/s/town-halls`), and open the form of its content.
3. Manage is behind the Manage button on every such page, for its lead and for admins: the members; for a stream and a roadmap the steps, as a list to add to, reorder and open; for admins also the lead (by email address: somebody who has signed up, and a member from then on), the page's address, and "Remove from the hub", which deletes the group with its steps, members and applications. "Edit content" there opens the content's form (each kind its own fields: `FIELDS` in `lib/manage.ts`); a step's form is behind its line in the list and behind Edit on the step's own page. A form with long texts is alone on its page, so that no other button takes away what is typed; and it writes only the fields that were changed in it, so that it takes back nothing somebody else saved while it stood open.
4. The texts (description, expectations, instructions, resources, a step's how-to) are markdown: no HTML, no images, nothing after a code block's language; a link goes to the web, to a page of the hub (`/s/quick-actions`) or to an email address. The other fields are one line each; a step's and a local group's link is an `https://` address. A local group needs its ZIP code: distances are measured from it.
5. The main page's last line links the vacancy at `/v/start-a-local-group`: name the vacancy "Start a local group", or give it that address.

## The look check

Red and blue have to be in balance on every screenful, at desktop and phone width (Spec 27). With the local stack up (`npm run dev`):

```sh
python3 scripts/walkthrough.py        # seeds anew, signs in as each of the seed's people, screenshots every page in every state
python3 scripts/color_balance.py      # fails where one color has over 3 times the other's pixels in a screenful
```

The screenshots land in `/tmp/pfp-hub-walkthrough` (`desktop-NN-name.png`, `phone-NN-name.png`): look at them. The walkthrough also fails on a missing element, a wrong state or a console error; it needs Python Playwright with Chromium, the color check numpy and Pillow. Neither runs in CI.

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
| `RAILWAY_GIT_COMMIT_SHA` | set by Railway | The commit the image was built from: `/api/health` reports it. Declared as a build argument in the `Dockerfile`. |
| `TEST_DATABASE_URL` | tests | The database `npm test` empties; default `postgresql://postgres:postgres@localhost:5443/pfp_hub_test`. |

In production the server refuses to start without the three needed ones, and says at start which of the other two is missing.

## Deploy

Railway builds the `Dockerfile` from `main` once CI is green on the commit. The container applies the migrations, then starts the server on `$PORT`; `railway.toml` points Railway's health check at `/api/health`, which answers `{"ok":true,"commit":"<sha>"}` while the database is reachable.

A sign-in link for production, from this checkout:

```sh
set -a; . ~/.config/pfp-hub/.env; set +a
DATABASE_URL="$DATABASE_PUBLIC_URL" BETTER_AUTH_URL=https://<the hub's address> \
  npm run sign-in-link -- you@example.org --create --admin --name "Your Name"
```

## Backups

1. Nightly: the Railway service `backup` (image `curlimages/curl`, cron `0 8 * * *`, UTC) posts to `/api/cron/backup` with `CRON_SECRET`. The route (`lib/backup.ts`, after Catalyse's backup job) runs `pg_dump --format=custom`, uploads the dump to B2 as `backups/pfp-hub-<time>.dump` and deletes every dump there older than 30 days, so that whom the hub deletes is gone from the backups within 30 days. The cron service's log shows each answer (`{"ok":true,"dumpKb":…,"uploaded":…,"expired":…}`).
2. By hand: `curl -X POST -H "Authorization: Bearer $CRON_SECRET" "$HUB_URL/api/cron/backup"` (both in `~/.config/pfp-hub/.env`), or `railway cron` on the service `backup`.
3. Besides: Railway's volume backups of the Postgres service, daily (kept 6 days) and weekly (kept 27 days), restorable in Railway's dashboard (Postgres → Backups).
4. Restore a dump: `pg_restore --clean --if-exists --no-owner -d "$DATABASE_PUBLIC_URL" <file>.dump` with a `pg_restore` of the server's major version (18).

## Who a limit counts

The limits are in `lib/join.ts` and `lib/sign-in.ts`; the counts live in the server's memory and start again on every deploy.

1. A caller is the first address in `X-Forwarded-For`, which Railway's edge writes itself (an IPv6 address counts as its /64). To check on production: post the sign-in page's form 31 times within ten minutes for an address nobody has, each time with another made-up `X-Forwarded-For` header. The 31st has to be refused (a redirect to `/sign-in?error=rate-limited`); if it is not, the header can be forged and `lib/client-ip.ts` has to read another one.
2. The website's form reaches `/api/join` through Netlify's proxy, so its caller is Netlify for every visitor. Netlify names the visitor in `X-Nf-Client-Connection-Ip`, and `join` counts that. Someone who calls `/api/join` without Netlify can write anything into that header: what holds them back is the limit on the caller itself, which is high, because all of the website's visitors share it. The server logs `through Netlify` or `not through Netlify` with every signup, and `rate-limited by peer` when the shared limit is hit: that line during a mailing means honest signups are being refused.
3. Tighter is possible once Netlify signs its requests (`signed = "<variable>"` on the redirect in the website's `netlify.toml`, checked here before the visitor header is believed): then the shared limit is not needed.

## The signup backend until the switch (Supabase)

Until the website's proxy points at the hub, signups go to the Supabase project `ortbbdgpyfgaupyvwjht` (us-east-1, org "People for a Pause"): the Edge Function `join` (`supabase/functions/join/`, `https://ortbbdgpyfgaupyvwjht.supabase.co/functions/v1/join`) writes them into its table `profiles` (`supabase/migrations/`). It is live: do not change it. The switch copies its rows into the hub and removes `supabase/` from this repository.

The website (`PauseAI/P4P`) proxies the form's target in `netlify.toml`:

```toml
[[redirects]]
  from = "/api/join"
  to = "https://ortbbdgpyfgaupyvwjht.supabase.co/functions/v1/join"
  status = 200
  force = true
```

The Supabase CLI is no longer a dependency of this repository: `npx supabase@3 <command>`, after `npx supabase@3 login` (in agent runs with `--yes` for hosted changes). Its values are in `~/.config/pfp-hub/.env`: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_PASSWORD`; beside them `RESEND_API_KEY` and `MAILERLITE_API_KEY`. Load the file with `set -a; . ~/.config/pfp-hub/.env; set +a`.
