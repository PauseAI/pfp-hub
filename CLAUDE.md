# pfp-hub

People for a Pause volunteer hub. What to build and why: the shared vault's project `,create onboarding flow for PFP` — its Spec is binding; this file only says how we code here. Commands: README.

## Layout

- Stack (Spec 1–3, decided 2026-11-10): Next.js 16, App Router — server components read, server actions write, route handlers (`app/api/…`) for what other services call (the website's form, webhooks, the health check). React, TypeScript, Tailwind 4. Prisma + Postgres. Better Auth in the same database: emailed sign-in links, an httpOnly cookie session; Discord only links an account, it never signs anyone in. Resend with react-email templates, through one transport module. One Docker service (Dockerfile; migrations run at container start; `/api/health`) plus Postgres on Railway, project `pfp-hub`.
- Before writing Next.js code, read the installed version's docs in `node_modules/next/dist/docs/`: v16 differs from what you remember.
- Model for tooling: Catalyse (https://github.com/PauseAI/catalyse; Simon's checkout `~/PauseAI_Global_shared_vault/external-projects/catalyse`). Copy where it fits: Dockerfile, migrate-at-start, the Prisma migration scripts, lint/format/test tooling, health check, backup job. Don't copy: its oRPC layer, tokens held in the browser, Google sign-in, its coverage floor.
- `supabase/` is the live signup backend (Edge Function `join`, table `profiles`) until the switch (Spec 29). Don't change it before that; the switch item deletes it.
- Folder layout and script names: settled by the first build item, which records them here and in README.

## Rules

1. Schema changes only as a Prisma migration; never edit a merged one. What Prisma's schema can't express (e.g. the ZIP format) is checked in server code.
2. The browser never reaches the database. Every read and write goes through the data-access module, which takes the signed-in person and applies the access rules (Spec 21); pages, actions and route handlers never query Prisma directly. Each access rule has a test.
3. Secrets only in the environment: `~/.config/pfp-hub/.env` locally, Railway's variables when deployed. Never in git or the vault. A new variable gets a line in README. Railway access is a project token `RAILWAY_TOKEN` in that file (confined to `pfp-hub`) or Simon's linked CLI login; either way touch only the project `pfp-hub`.
4. Dependencies: add one only when the code without it would be clearly worse. No UI component library; use what the framework provides.
5. UI text: no explanatory text (no intros, leads or field hints) — content, short calls to action, status lines. Red and blue in balance on every screen (Spec 27).
6. Keep it small: one way to do each thing, delete unused code, build nothing the spec doesn't ask for. Where the spec is silent on something that matters, pick the simplest option and say so in the item's `# Result`.
7. Finish every item merged and checked, never by a push to `main`: branch → checks green → pull request (`gh pr create`) → squash-merge (`gh pr merge --squash --delete-branch`). Until the hub is live on Railway, the item then ends with the Docker image passing a smoke test against a local Postgres in Docker. From go-live on, additionally: Railway's deploy healthy (`/api/health` reports the merged commit) and one real request against production. A refused merge is an exception to report, not to bypass (no `--admin`).
