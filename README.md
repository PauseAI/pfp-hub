# pfp-hub

People for a Pause volunteer hub: a Next.js app with Prisma on Postgres and Better Auth, one Docker service on Railway. What it has to do and why: the shared vault's project `,create onboarding flow for PFP` (its Spec). How we code here: `CLAUDE.md`.

> **Status, 2026-11-10:** built: the platform (schema, access rules, `/api/join`, sign-in) and the pages a volunteer sees. Not yet: Manage (leads and admins enter the content), applying and its review ("Apply to join" and "Apply" stand on their pages and do nothing), Discord. The website's signups still go to the Supabase function (last section) until the hub is live on Railway.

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
3. Something to look at: `npm run seed` fills the local database with made-up streams, local groups, vacancies and people, and lists whom to sign in as (`npm run sign-in-link -- member@seed.example`): one who has not answered the onboarding, one with nothing nearby, an applicant who waits, a member, a lead, an admin. Until Manage and applying exist it is the only way to content, members and applications. It refuses a database that is not on this machine.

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
| `/sign-in`, `/sign-in/link?token=…` | Asking for a sign-in link; where a link lands (its button signs in). |
| `/welcome` | The onboarding, once: every page below sends there until its two answers are given. |
| `/` | The main page: your groups and streams, local groups near you, streams to join. |
| `/s/<slug>`, `/s/<slug>/<n>` | A stream, or Quick actions; its n-th step. |
| `/g/<slug>`, `/groups` | A local group; all local groups, nearest first. |
| `/v/<slug>`, `/vacancies` | A vacancy; the open vacancies. The main page's last line links the vacancy with the slug `start-a-local-group`. |
| `/me`, `/me/edit`, `/p/<id>` | Your profile, its form, somebody else's profile. |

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
| `CRON_SECRET` | no | Read by nothing yet: for the route that will run the nightly backup. |
| `RAILWAY_GIT_COMMIT_SHA` | set by Railway | The commit the image was built from: `/api/health` reports it. Declared as a build argument in the `Dockerfile`. |
| `TEST_DATABASE_URL` | tests | The database `npm test` empties; default `postgresql://postgres:postgres@localhost:5443/pfp_hub_test`. |

In production the server refuses to start without the three needed ones.

## Deploy

Railway builds the `Dockerfile` from `main` once CI is green on the commit. The container applies the migrations, then starts the server on `$PORT`; `railway.toml` points Railway's health check at `/api/health`, which answers `{"ok":true,"commit":"<sha>"}` while the database is reachable.

A sign-in link for production, from this checkout:

```sh
set -a; . ~/.config/pfp-hub/.env; set +a
DATABASE_URL="$DATABASE_PUBLIC_URL" BETTER_AUTH_URL=https://<the hub's address> \
  npm run sign-in-link -- you@example.org --create --admin --name "Your Name"
```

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
