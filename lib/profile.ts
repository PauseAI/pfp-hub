import type { Hours } from '@/generated/prisma/client'
import { lines, oneLine, refuse } from './text'
import { isZip } from './zip'

/**
 * The choice of hours a week, in its order. The application offers all but the first (P 11.4);
 * whoever chose it in the onboarding of before v2 keeps it.
 */
export const HOURS: Record<Hours, string> = {
  under_1: 'Under 1 hour',
  from_1_to_2: '1–2 hours',
  from_2_to_5: '2–5 hours',
  from_5_to_10: '5–10 hours',
  over_10: 'Over 10 hours',
}

/**
 * Where someone in the hub stands, as a list of people and a profile say it beside their name
 * (P 20): an admin, whose rights are a member's and more, is "Admin" in place of it (Spec 16).
 */
export const STANDINGS = { trial: 'Trial member', member: 'Member', admin: 'Admin' } as const

/**
 * What someone would like to help with (P 11.2), in the application's order: picked there,
 * changed and shown on the profile, and what the map's people are filtered by. `users.interests`
 * holds the keys; a key that is no longer here shows nowhere.
 */
export const INTERESTS = {
  local_group: 'Starting or joining a local group',
  flyering: 'Flyering and tabling',
  events: 'Organizing events',
  lawmakers: 'Meeting lawmakers',
  writing: 'Writing',
  social_media: 'Social media',
  media: 'Media outreach',
  design: 'Graphic design',
  video: 'Video',
  volunteers: 'Supporting volunteers',
} as const
export type Interest = keyof typeof INTERESTS

/** The hours the application offers (P 11.4): all but "Under 1 hour". */
export const HOURS_OFFERED = Object.fromEntries(
  Object.entries(HOURS).filter(([hours]) => hours !== 'under_1'),
)

/**
 * The application's answers, which are the profile (Spec 7; P 11): null, or no interest, for
 * what is not answered. Whether someone has been to an event, and to which, is for whoever
 * reviews the application alone.
 */
export type Answers = {
  about: string | null
  whyAiRisk: string | null
  interests: Interest[]
  /** "Something else", the line below the interests. */
  wantedWork: string | null
  experience: string | null
  hours: Hours | null
  beenToEvent: boolean | null
  whichEvent: string | null
}

/**
 * Whether a profile has the answers the application requires (P 11.8): all but "Something
 * else", the experience (Spec 7) and which event.
 */
export function hasAnswers(person: Omit<Answers, 'interests'> & { interests: string[] }): boolean {
  return hasProfile(person) && person.beenToEvent !== null
}

/**
 * Whether a profile has what everyone in the hub reads of it (Spec 16): about, why, the
 * interests and the hours. Whoever is in the hub without them is asked for them (Spec 8), but
 * not whether they have been to one of our events, which is for whoever reviews an application
 * alone (Simon, 2026-11-29).
 */
export function hasProfile(
  person: Pick<Answers, 'about' | 'whyAiRisk' | 'hours'> & { interests: string[] },
): boolean {
  const texts = person.about && person.whyAiRisk
  return Boolean(texts) && person.interests.length > 0 && person.hours !== null
}

/**
 * The name "Add a member" looks for, or a part of one (data/rules.ts, rule 51): one line, as
 * long as it is (since 2026-11-29, as a name is).
 */
export function readSought(value: unknown): string {
  return oneLine(value)
}

/**
 * The application's form (P 11), as far as it was filled in: what is missing or unsound is
 * null. `hasAnswers` says whether it is complete. "Something else" and which event are one line
 * each. Every answer as long as it is (since 2026-11-29: before, one that was longer than
 * 2,000 characters, or an event's name than 200, was dropped).
 */
export function readAnswers(form: FormData): Answers {
  const hours = oneLine(form.get('hours'))
  const event = oneLine(form.get('event'))
  const picked = form.getAll('interests').map(oneLine)
  const text = (field: string) => lines(form.get(field)) || null
  const line = (field: string) => oneLine(form.get(field)) || null
  return {
    about: text('about'),
    whyAiRisk: text('why'),
    interests: (Object.keys(INTERESTS) as Interest[]).filter((key) => picked.includes(key)),
    wantedWork: line('other'),
    experience: text('experience'),
    hours: Object.hasOwn(HOURS, hours) ? (hours as Hours) : null,
    beenToEvent: event === 'yes' ? true : event === 'no' ? false : null,
    whichEvent: event === 'yes' ? line('which-event') : null,
  }
}

/**
 * The form of one's profile (P 20): name, ZIP code and the application's answers but those on
 * events, which are for whoever reviews an application. Null unless all that the browser
 * checks is sound: name, ZIP code and every answer but "Something else" and the experience;
 * `why` says why not. That a tag is picked the browser cannot check: `interests` is then
 * empty, and the action says so.
 */
export function readProfile(form: FormData, why: string[] = []) {
  const name = oneLine(form.get('name'))
  const zip = oneLine(form.get('zip'))
  const { about, whyAiRisk, interests, wantedWork, experience, hours } = readAnswers(form)
  const refused = refuse(why, [
    !name && 'The name is empty.',
    !isZip(zip) && 'A ZIP code has five digits.',
    !about && 'What you tell us about yourself is empty.',
    !whyAiRisk && 'Why you care about AI risk is empty.',
    !hours && 'How many hours a week is not picked.',
  ])
  if (refused || !about || !whyAiRisk || !hours) return null
  return { name, zip, about, whyAiRisk, interests, wantedWork, experience, hours }
}
