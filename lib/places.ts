import placeData from './places.json'
import { stateName } from './zip'

// Where each town is: the Census Bureau's places (a city, town, village or CDP), by state, each
// at its internal point, which lies inside it, near its middle (scripts/generate-places.ts
// makes lib/places.json). A new local group stands at its town's point (the project ",create
// hub v2", Spec 14.8, since 2026-11-29: data/teams.ts, `createCommunity`).

// State → the town's key (`townKey`) → latitude and longitude.
const places: Record<string, Record<string, number[]>> = placeData

// What people write short, as the Census writes it out, or as it writes it short too: "St.
// Louis" and "Saint Paul" are both "saint".
const SHORT: Record<string, string> = { st: 'saint', ste: 'sainte', ft: 'fort', mt: 'mount' }

/** A name's words, as a town's name is matched: no accent, case or punctuation. */
function wordsOf(name: string): string[] {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => SHORT[word] ?? word)
}

/**
 * The key a town's name has in lib/places.json: its words run together, whatever the spaces and
 * the punctuation between them ("Winston-Salem", "Winston Salem"; "Coeur d'Alene", "Coeur d
 * Alene"), and a short word written out ("St. Louis", "Saint Louis").
 */
export function townKey(name: string): string {
  return wordsOf(name).join('')
}

/** Whether `words` end with `end`, after a word of their own. */
const ending = (words: string[], end: string[]) =>
  words.length > end.length &&
  end.every((word, at) => words[words.length - end.length + at] === word)

/**
 * Where a town lies, as latitude and longitude: the Census place of that name in that state (a
 * two-letter code). The name may end with the state ("Asheville, NC") or with what the Census
 * leaves out of it ("New York City"). Washington is the one place of DC, whatever DC's town is
 * called there ("DC", "D.C."). Null where the state has no place of that name: a borough or a
 * neighbourhood ("Brooklyn"), a township, a typo.
 */
export function pointOfTown(town: string, state: string): [number, number] | null {
  const inState = places[state]
  if (!inState) return null
  if (state === 'DC') return pointOf(inState.washington)
  let words = wordsOf(town)
  for (const end of [wordsOf(state), wordsOf(stateName(state))]) {
    if (ending(words, end)) words = words.slice(0, words.length - end.length)
  }
  const shorter = ['city', 'town', 'village'].some((word) => ending(words, [word]))
  return (
    pointOf(inState[words.join('')]) ??
    (shorter ? pointOf(inState[words.slice(0, -1).join('')]) : null)
  )
}

const pointOf = (point: number[] | undefined): [number, number] | null =>
  point ? [point[0], point[1]] : null
