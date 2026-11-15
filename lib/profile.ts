import type { Hours } from '@/generated/prisma/client'
import { lines, oneLine } from './text'
import { isZip } from './zip'

/** The onboarding's choice of hours a week (Spec 6), in its order. */
export const HOURS: Record<Hours, string> = {
  under_1: 'Under 1 hour',
  from_1_to_2: '1–2 hours',
  from_2_to_5: '2–5 hours',
  from_5_to_10: '5–10 hours',
  over_10: 'Over 10 hours',
}

export const NAME_MAX = 100
/** The longest answer to each of the onboarding's questions of text. */
export const ABOUT_MAX = 2000

const length = (text: string) => Array.from(text).length

/** An answer of text: null for none, or for one that is too long. */
function answer(form: FormData, field: string): string | null {
  const text = lines(form.get(field))
  return text && length(text) <= ABOUT_MAX ? text : null
}

function answers(form: FormData) {
  const about = answer(form, 'about')
  const whyAiRisk = answer(form, 'why')
  const wantedWork = answer(form, 'work')
  const hours = oneLine(form.get('hours'))
  if (!about || !whyAiRisk || !wantedWork || !Object.hasOwn(HOURS, hours)) return null
  return { about, whyAiRisk, wantedWork, hours: hours as Hours }
}

/** The onboarding's answers (Spec 6): null unless all four are there and sound. */
export const readOnboarding = answers

/** What a person may change of their profile (Spec 17); null unless all of it is sound. */
export function readProfile(form: FormData) {
  const given = answers(form)
  const name = oneLine(form.get('name'))
  const zip = oneLine(form.get('zip'))
  if (!given || !name || length(name) > NAME_MAX || !isZip(zip)) return null
  return { name, zip, ...given }
}
