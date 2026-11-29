# pfp-hub, branch `messaging-prototype`

A static click-through prototype of messaging in the hub, not the hub. What to build and why: the shared vault's project `,create messaging prototype` (its Spec is binding). How it is built, run, published and checked: README. `main`'s CLAUDE.md does not apply here, except its rules 4 to 6, repeated below.

## Rules

1. Never merge this branch, open no pull request against `main`, and push to no branch but `messaging-prototype`. Publishing is `npm run publish-site` and nothing else.
2. No secret, no `.env`, no command against the hub's hosting, its database or a service that sends email or messages. Every person is invented.
3. Dependencies: add one only when the code without it would be clearly worse. No UI component library.
4. UI text: no explanatory text (no intros, leads or field hints) beyond what the Spec names: content, short calls to action, status lines. A field that may stay empty says "(optional)" beside its label. Red and blue in balance on every screen: who gets which color is in `app/globals.css`.
5. Keep it small: one way to do each thing, delete unused code, build nothing the Spec doesn't ask for.
6. Data comes from `world/` only, and a page gets it as arguments. A new page is an entry in `app/pages.tsx` (README, How a page is made).
7. Before writing Next.js code, read the installed version's docs in `node_modules/next/dist/docs/`: v16 differs from what you remember.
8. An item ends committed, published and checked: `npm run check`, `npm run publish-site`, `python3 scripts/check.py`, `python3 scripts/interact.py`, and the screenshots looked at. What changes a screen of the vault's note "messaging prototype, screens" ends with `python3 scripts/screens.py` and its images in the vault.
