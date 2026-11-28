import type { Hours } from '@/generated/prisma/client'
import { lines, oneLine } from './text'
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
 * Where someone in the hub stands, as People and a profile say it beside their name (P 20): an
 * admin, whose rights are a member's and more, is "Admin" in place of it (Spec 16).
 */
export const STANDINGS = { trial: 'Trial member', member: 'Member', admin: 'Admin' } as const

/**
 * What someone would like to help with (P 11.2), in the application's order: picked there,
 * changed on the profile, shown on People. `users.interests` holds the keys; a key that is no
 * longer here shows nowhere.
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
 * else", the experience (Spec 7) and which event. Whoever came in without applying is asked
 * for them (Spec 8).
 */
export function hasAnswers(person: Omit<Answers, 'interests'> & { interests: string[] }): boolean {
  const texts = person.about && person.whyAiRisk
  const picked = person.interests.length > 0 && person.hours !== null
  return Boolean(texts) && picked && person.beenToEvent !== null
}

export const NAME_MAX = 100
/** The longest answer to each of the application's questions of text. */
export const ABOUT_MAX = 2000

const length = (text: string) => Array.from(text).length

/**
 * The name "Add a member" looks for, or a part of one (data/rules.ts, rule 51): one line, no
 * longer than a name may be. A longer one, which its form does not send, looks for nothing.
 */
export function readSought(value: unknown): string {
  const name = oneLine(value)
  return length(name) <= NAME_MAX ? name : ''
}

/** An answer of text: null for none, or for one that is too long. */
function answer(form: FormData, field: string): string | null {
  const text = lines(form.get(field))
  return text && length(text) <= ABOUT_MAX ? text : null
}

/** The longest name of an event (P 11.5). */
export const EVENT_MAX = 200

/**
 * The application's form (P 11), as far as it was filled in: what is missing or unsound is
 * null. `hasAnswers` says whether it is complete. "Something else" is one line, as long as
 * the answer it took over may be (the onboarding's question of work, Spec 11).
 */
export function readAnswers(form: FormData): Answers {
  const hours = oneLine(form.get('hours'))
  const event = oneLine(form.get('event'))
  const picked = form.getAll('interests').map(oneLine)
  const line = (field: string, max: number) => {
    const text = oneLine(form.get(field))
    return text && length(text) <= max ? text : null
  }
  return {
    about: answer(form, 'about'),
    whyAiRisk: answer(form, 'why'),
    interests: (Object.keys(INTERESTS) as Interest[]).filter((key) => picked.includes(key)),
    wantedWork: line('other', ABOUT_MAX),
    experience: answer(form, 'experience'),
    hours: Object.hasOwn(HOURS, hours) ? (hours as Hours) : null,
    beenToEvent: event === 'yes' ? true : event === 'no' ? false : null,
    whichEvent: event === 'yes' ? line('which-event', EVENT_MAX) : null,
  }
}

/**
 * The form of one's profile (P 20): name, ZIP code and the application's answers but those on
 * events, which are for whoever reviews an application. Null unless all that the browser
 * checks is sound: name, ZIP code and every answer but "Something else" and the experience.
 * That a tag is picked the browser cannot check: `interests` is then empty, and the action
 * says so.
 */
export function readProfile(form: FormData) {
  const name = oneLine(form.get('name'))
  const zip = oneLine(form.get('zip'))
  const { about, whyAiRisk, interests, wantedWork, experience, hours } = readAnswers(form)
  if (!name || length(name) > NAME_MAX || !isZip(zip)) return null
  if (!about || !whyAiRisk || !hours) return null
  return { name, zip, about, whyAiRisk, interests, wantedWork, experience, hours }
}
