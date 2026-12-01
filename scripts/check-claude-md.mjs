// `npm run check:claude-md`, part of `npm run check` and of CI: CLAUDE.md is loaded into every
// session that works here, so it holds only what holds across the code, and stays small
// (CLAUDE.md, rule 10). To add a line there, cut one: do not raise the ceiling.
import { statSync } from 'node:fs'

const CEILING = 20_000
const size = statSync(new URL('../CLAUDE.md', import.meta.url)).size

if (size > CEILING) {
  console.error(
    `CLAUDE.md has ${size} bytes, above its ceiling of ${CEILING}. It describes no single feature and holds no history (its rule 10): cut what you added, or put it in a comment at its code.`,
  )
  process.exit(1)
}
console.log(`CLAUDE.md: ${size} of ${CEILING} bytes.`)
