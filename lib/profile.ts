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

/** An answer that may be left empty: null for none, undefined for one that is too long. */
function optional(form: FormData, field: string): string | null | undefined {
  const text = lines(form.get(field))
  if (length(text) > ABOUT_MAX) return undefined
  return text || null
}

function answers(form: FormData) {
  const about = lines(form.get('about'))
  const hours = oneLine(form.get('hours'))
  const whyAiRisk = optional(form, 'why')
  const wantedWork = optional(form, 'work')
  if (!about || length(about) > ABOUT_MAX || !Object.hasOwn(HOURS, hours)) return null
  if (whyAiRisk === undefined || wantedWork === undefined) return null
  return { about, whyAiRisk, wantedWork, hours: hours as Hours }
}

/**
 * The onboarding's answers (Spec 6): null unless the two that are needed, about text and
 * hours, are there and all are sound. Why AI risk and what work may be left empty (null).
 */
export const readOnboarding = answers

/** What a person may change of their profile (Spec 17); null unless all of it is sound. */
export function readProfile(form: FormData) {
  const given = answers(form)
  const name = oneLine(form.get('name'))
  const zip = oneLine(form.get('zip'))
  if (!given || !name || length(name) > NAME_MAX || !isZip(zip)) return null
  return { name, zip, ...given }
}
