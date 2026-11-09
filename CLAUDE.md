# pfp-hub

People for a Pause volunteer hub. What to build and why: the shared vault's project `,create onboarding flow for PFP` — its Spec is binding; this file only says how we code here. Commands: README.

## Layout

- `supabase/migrations/` — the schema. `supabase/functions/` — Edge Functions (Deno).
- Front end: React Router 8 in **framework mode** (route modules with loaders and actions; `react-router` packages only, never `@remix-run/*`), React, TypeScript, Tailwind 4, `@supabase/ssr` for the cookie session, Netlify via `@netlify/vite-plugin-react-router`. In-app writes are route actions; endpoints other services call (the website's form, webhooks) are Edge Functions.

## Rules

1. Schema changes only as a new migration (`npx supabase migration new <name>`), with RLS enabled and the table's policies in the same migration. Never edit a pushed migration.
2. Writes go through server code with the service role (server routes, Edge Functions). The browser only reads, under RLS, with the anon key.
3. Secrets only in the environment: `~/.config/pfp-hub/.env` locally, the Supabase and Netlify settings when deployed. Never in git or the vault. A new variable gets a line in README.
4. Dependencies: add one only when the code without it would be clearly worse. No UI component library; use what the framework and Supabase provide.
5. UI text: no explanatory text (no intros, leads or field hints) — content, short calls to action, status lines. Red and blue in balance on every screen (Spec 27).
6. Keep it small: one way to do each thing, delete unused code, build nothing the spec doesn't ask for. Where the spec is silent on something that matters, pick the simplest option and say so in the item's `# Result`.
7. Finish every item deployed and checked: `npx supabase db push`, `npx supabase functions deploy <fn>`, Netlify deploy green, one real request against production. Then one commit per item (message = what changed) and push.
