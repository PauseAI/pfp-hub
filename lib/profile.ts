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
export const ABOUT_MAX = 2000

const length = (text: string) => Array.from(text).length

function aboutAndHours(form: FormData): { about: string; hours: Hours } | null {
  const about = lines(form.get('about'))
  const hours = oneLine(form.get('hours'))
  if (!about || length(about) > ABOUT_MAX || !Object.hasOwn(HOURS, hours)) return null
  return { about, hours: hours as Hours }
}

/** The onboarding's two answers (Spec 6); null unless both are there and sound. */
export const readOnboarding = aboutAndHours

/** What a person may change of their profile (Spec 17); null unless all of it is sound. */
export function readProfile(form: FormData) {
  const answers = aboutAndHours(form)
  const name = oneLine(form.get('name'))
  const zip = oneLine(form.get('zip'))
  if (!answers || !name || length(name) > NAME_MAX || !isZip(zip)) return null
  return { name, zip, ...answers }
}
