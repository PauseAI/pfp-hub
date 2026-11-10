# pfp-hub

People for a Pause volunteer hub. What to build and why: the shared vault's project `,create onboarding flow for PFP` — its Spec is binding; this file only says how we code here. Commands: README.

## Layout

- Stack (Spec 1–3, decided 2026-11-10): Next.js 16, App Router — server components read, server actions write, route handlers (`app/api/…`) for what other services call (the website's form, webhooks, the health check). React, TypeScript, Tailwind 4. Prisma + Postgres. Better Auth in the same database: emailed sign-in links, an httpOnly cookie session; Discord only links an account, it never signs anyone in. Resend with react-email templates, through one transport module. One Docker service (Dockerfile; migrations run at container start; `/api/health`) plus Postgres on Railway, project `pfp-hub`.
- Before writing Next.js code, read the installed version's docs in `node_modules/next/dist/docs/`: v16 differs from what you remember.
- Model for tooling: Catalyse (https://github.com/PauseAI/catalyse; Simon's checkout `~/PauseAI_Global_shared_vault/external-projects/catalyse`). Copy where it fits: Dockerfile, migrate-at-start, the Prisma migration scripts, lint/format/test tooling, health check, backup job. Don't copy: its oRPC layer, tokens held in the browser, Google sign-in, its coverage floor.
- `supabase/` is the live signup backend (Edge Function `join`, table `profiles`) until the switch (Spec 29). Don't change it before that; the switch item deletes it.
- Folders:
  - `app/`: pages, their server actions (`actions.ts` beside the page) and the route handlers (`app/api/`). Every page is rendered per request (`dynamic = 'force-dynamic'` in the root layout); `cacheComponents` is off, nothing is cached.
  - `data/`: the data-access module, the only code that queries the database (rule 2). `rules.ts` states the access rules; a function that takes a `Person` applies them and returns null for what that person may not read; functions without one serve what happens before sign-in. `prisma.ts` is the client.
  - `lib/`: the other server code. `session.ts` gives a page the signed-in person (`requirePerson()`), `auth.ts` is Better Auth, `sign-in.ts` and `join.ts` are the two public entry points, `email.ts` the one email transport, `rate-limit.ts` and `client-ip.ts` the limits, `zip.ts` ZIP to state, `env.ts` the environment.
  - `emails/`: react-email templates. `prisma/`: schema and migrations. `scripts/`: command-line tools. `test/`: the test harness; a test sits beside its code as `*.test.ts`.
  - `proxy.ts` only extends sessions; it decides no access.
- Sign-in is the hub's own links (`data/sign-in-links.ts`) opening a Better Auth session. The hub serves none of Better Auth's HTTP routes: server code calls `auth().api`. Whoever mounts them publishes endpoints that nothing here limits.
- A form is a plain `<form action={serverAction}>`, so it works without JavaScript; the action answers with `redirect()`, and the page shows the outcome from the query (`/sign-in?sent=1`).

## Rules

1. Schema changes only as a Prisma migration; never edit a merged one. What Prisma's schema can't express (e.g. the ZIP format) is checked in server code.
2. The browser never reaches the database. Every read and write goes through the data-access module, which takes the signed-in person and applies the access rules (Spec 21); pages, actions and route handlers never query Prisma directly. Each access rule has a test.
3. Secrets only in the environment: `~/.config/pfp-hub/.env` locally, Railway's variables when deployed. Never in git or the vault. A new variable gets a line in README. Railway access is a project token `RAILWAY_TOKEN` in that file (confined to `pfp-hub`) or Simon's linked CLI login; either way touch only the project `pfp-hub`.
4. Dependencies: add one only when the code without it would be clearly worse. No UI component library; use what the framework provides.
5. UI text: no explanatory text (no intros, leads or field hints) — content, short calls to action, status lines. Red and blue in balance on every screen (Spec 27).
6. Keep it small: one way to do each thing, delete unused code, build nothing the spec doesn't ask for. Where the spec is silent on something that matters, pick the simplest option and say so in the item's `# Result`.
7. Finish every item merged and checked, never by a push to `main`: branch → checks green (`npm run check`) → pull request (`gh pr create`) → squash-merge (`gh pr merge --squash --delete-branch`). Until the hub is live on Railway, the item then ends with the Docker image passing a smoke test against a local Postgres in Docker (`npm run smoke` on `main`). From go-live on, additionally: Railway's deploy healthy (`/api/health` reports the merged commit) and one real request against production. A refused merge is an exception to report, not to bypass (no `--admin`).
8. The signup form is public: anyone can type anyone's address into it, with any name. It only ever adds a person and never changes one; and what it stored is unproven, so a name from it goes into no email as it stands. A request that anyone can send says nothing about whether an address is known: same answer, and the work that differs happens after the response (`after()`).
9. A limit counts what the caller cannot vary first (`callerOf().peer`), then the rest. `X-Nf-Client-Connection-Ip` is a claim, good for the website's form only.
