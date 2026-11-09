# pfp-hub

> **Status, 2026-11-10:** the hub is being rebuilt on the stack in `CLAUDE.md` (Next.js, Prisma and Postgres on Railway, Better Auth). Everything below describes the Supabase signup backend, which stays live until the switch.

People for a Pause volunteer hub: the Supabase backend (Postgres, Auth, Edge Functions); the hub front end joins this repo later. Design: the shared vault's project `,create onboarding flow for PFP` and its note `infrastructure evaluation for the volunteer hub`.

## Layout

- `supabase/migrations/` — the schema. `profiles`: one row per person who signed up, keyed by the auth user id, created by trigger when an auth user is created. RLS on, no policies: only server code (service role) reads and writes.
- `supabase/functions/join/` — the website's signup endpoint. `POST` with `name`, `email`, `zip`, `_gotcha` (honeypot), optional `src`, as form data or JSON. Creates the auth user (which creates the profile) or updates the existing profile; sends the welcome email once `RESEND_API_KEY` is set and `HUB_LIVE=true` (set when the hub is live, Spec 5). Public (`verify_jwt = false` in `config.toml`); the honeypot is the only spam protection so far. Answers `{"ok":true}`, or a 303 to `/join#joined` for a plain HTML form post.
- `supabase/config.toml` — the local stack.

## Local development (Docker)

```sh
npm install
npx supabase start                                  # Studio: http://127.0.0.1:54323
npx supabase db reset                               # apply the migrations
npx supabase functions serve join --no-verify-jwt
curl -X POST http://127.0.0.1:54321/functions/v1/join -F name=Test -F email=test@example.com -F zip=52240
npx supabase stop
```

## Deploy

Once, after `npx supabase login`:

```sh
npx supabase orgs list
npx supabase projects create pfp-hub --org-id <org id> --region us-east-1 --db-password '<generated password>'
npx supabase link --project-ref <ref>
npx supabase db push --remote                       # without --remote the CLI targets the local Docker stack
npx supabase functions deploy join --use-api        # --use-api bundles server-side, no Docker needed
npx supabase config push                            # auth settings from config.toml ([remotes.production] overrides)
npx supabase secrets set RESEND_API_KEY=<key>       # later, for the welcome email
```

Then: `npx supabase migration new <name>` + `npx supabase db push --remote` for schema changes, `npx supabase functions deploy join --use-api` for function changes, `npx supabase config diff` / `config push` for settings. In agent runs the CLI needs `--yes` for hosted changes.

Live: project `ortbbdgpyfgaupyvwjht` (us-east-1, org "People for a Pause", Pro), function `https://ortbbdgpyfgaupyvwjht.supabase.co/functions/v1/join`, proxied from `https://peopleforapause.org/api/join` (website branch `cta-join`).

## Website

The website repo (`PauseAI/P4P`) proxies the form's target to the function, in `netlify.toml`:

```toml
[[redirects]]
  from = "/api/join"
  to = "https://<ref>.supabase.co/functions/v1/join"
  status = 200
  force = true
```

Secrets (database password, service role key, Resend key) never go into git or the vault: `~/.config/pfp-hub/.env` (chmod 600) and a password manager. That file holds, one `NAME=value` per line: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_PASSWORD`, `RESEND_API_KEY`, `MAILERLITE_API_KEY`; load it with `set -a; . ~/.config/pfp-hub/.env; set +a`.
