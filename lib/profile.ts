import type { Hours } from '@/generated/prisma/client'
import { lines, NAME_TOO_LONG, nameTooLong, oneLine, refuse } from './text'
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

/**
 * How somebody heard about us (Simon, 2026-11-30), in the application's order: asked there
 * alone, and for the core team alone: on the application, on the profile for admins, and
 * counted on its page of Applications (`heardLabels`; data/hub.ts, `countHeardFrom`). At
 * least one is picked, "I don’t remember" if nothing else (`hasAnswers`). `users.heard_from`
 * holds the keys, so a label changes without the answers given (`friend` was "A friend or
 * someone I know" until the evening of 2026-11-30, when the tags came to stand in two rows on
 * a laptop and five on a phone, in this order). "Other" opens a line of its own
 * (`heardFromOther`), and so does "Web search" (since 2026-12-09, Matilda's ask): what they
 * searched for (`heardFromSearch`), which may stay empty. A key that is no longer here shows
 * nowhere.
 */
export const HEARD_FROM = {
  friend: 'Someone I know',
  event: 'A protest or event',
  news: 'News, a podcast or a video',
  social_media: 'Social media',
  web_search: 'Web search',
  student_group: 'A student group',
  pauseai: 'PauseAI',
  organization: 'Another organization',
  other: 'Other',
  dont_remember: 'I don’t remember',
} as const
export type HeardFrom = keyof typeof HEARD_FROM

/**
 * How somebody heard about us as the admins read it, on an application and a profile: what
 * they picked, in the application's order, "Other" as what they wrote below it where they
 * wrote anything, and "Web search" with what they searched for where they said.
 */
export function heardLabels(person: {
  heardFrom: readonly string[]
  heardFromOther: string | null
  heardFromSearch: string | null
}): string[] {
  const { heardFromOther: other, heardFromSearch: search } = person
  return (Object.keys(HEARD_FROM) as HeardFrom[])
    .filter((key) => person.heardFrom.includes(key))
    .map((key) =>
      key === 'other' && other
        ? other
        : key === 'web_search' && search
          ? `${HEARD_FROM.web_search} for “${search}”`
          : HEARD_FROM[key],
    )
}

/** The hours the application offers (P 11.4): all but "Under 1 hour". */
export const HOURS_OFFERED = Object.fromEntries(
  Object.entries(HOURS).filter(([hours]) => hours !== 'under_1'),
)

/**
 * The application's answers, which are the profile (Spec 7; P 11): null, or no interest, for
 * what is not answered. Whether someone has been to an event, and to which, is for whoever
 * reviews the application alone, and so is how they heard about us.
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
  /** "How did you hear about us?" (Simon, 2026-11-30), the line of "Other" and of "Web search". */
  heardFrom: HeardFrom[]
  heardFromOther: string | null
  heardFromSearch: string | null
}

/**
 * Whether a profile has the answers the application requires (P 11.8): all but "Something
 * else", the experience (Spec 7) and which event; of how they heard about us at least one,
 * and with "Other" its line (Simon, 2026-11-30). `ANSWERED` in data/hub.ts says the same.
 */
export function hasAnswers(
  person: Pick<Answers, 'about' | 'whyAiRisk' | 'hours' | 'beenToEvent' | 'heardFromOther'> & {
    interests: string[]
    heardFrom: string[]
  },
): boolean {
  const heard = person.heardFrom
  const told = heard.length > 0 && (!heard.includes('other') || person.heardFromOther !== null)
  return hasProfile(person) && person.beenToEvent !== null && told
}

/**
 * What a form of the application's questions says when it comes back incomplete, read off the
 * answers it saved (the profile: `sendAnswers`): of how they heard about us what is missing,
 * where that alone is (Simon, 2026-11-30), else that each question needs its answer, which also
 * covers the question for whoever is in the hub (`application` false), who is not asked it.
 */
export function answersNotice(person: Parameters<typeof hasAnswers>[0], application: boolean) {
  if (application && hasProfile(person) && person.beenToEvent !== null) {
    if (person.heardFrom.length === 0) return 'Pick how you heard about us.'
    if (person.heardFrom.includes('other') && person.heardFromOther === null) {
      return 'Say where you heard about us.'
    }
  }
  return 'Answer each question, and pick at least one thing you’d like to help with.'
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
 * long as it is (since 2026-11-29). One longer than a name may be (`NAME_MAX` of lib/text.ts)
 * finds nobody.
 */
export function readSought(value: unknown): string {
  return oneLine(value)
}

/**
 * The application's form (P 11), as far as it was filled in: what is missing or unsound is
 * null. `hasAnswers` says whether it is complete. "Something else", which event and the lines
 * of "Other" and "Web search" are one line each, the last three only where "Yes", "Other" and
 * "Web search" are picked. "I don’t remember" stays only where nothing else of how they heard
 * about us is picked. Every answer as long as it is (since 2026-11-29: before, one that was
 * longer than 2,000 characters, or an event's name than 200, was dropped).
 */
export function readAnswers(form: FormData): Answers {
  const hours = oneLine(form.get('hours'))
  const event = oneLine(form.get('event'))
  const picked = form.getAll('interests').map(oneLine)
  const heard = form.getAll('heard').map(oneLine)
  const heardFrom = (Object.keys(HEARD_FROM) as HeardFrom[]).filter((key) => heard.includes(key))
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
    heardFrom:
      heardFrom.length > 1 ? heardFrom.filter((key) => key !== 'dont_remember') : heardFrom,
    heardFromOther: heard.includes('other') ? line('heard-other') : null,
    heardFromSearch: heard.includes('web_search') ? line('heard-search') : null,
  }
}

/**
 * The application as whoever is in the hub with their answers, and every admin, finds it at
 * `/apply`, whose "Update profile" saves it as their profile (Simon, 2026-12-01, in the vault's
 * item "add how did you hear about us after signup"): every answer `readAnswers` reads, how
 * they heard about us and whether they have been to our events among them. Null unless it is
 * whole, as the application needs it (`hasAnswers`): `why` says what is not, the tags and the
 * line below "Other", which the browser cannot ask for, in the words of the notices that name
 * them elsewhere.
 */
export function readApplication(form: FormData, why: string[] = []): Answers | null {
  const answers = readAnswers(form)
  const { about, whyAiRisk, interests, hours, beenToEvent, heardFrom, heardFromOther } = answers
  const refused = refuse(why, [
    !about && 'What you tell us about yourself is empty.',
    !whyAiRisk && 'Why you care about AI risk is empty.',
    interests.length === 0 && 'Pick at least one thing you’d like to help with.',
    !hours && 'How many hours a week is not picked.',
    heardFrom.length === 0 && 'Pick how you heard about us.',
    heardFrom.includes('other') && !heardFromOther && 'Say where you heard about us.',
    beenToEvent === null && 'Whether you’ve been to one of our events is not picked.',
  ])
  return refused ? null : answers
}

/**
 * The form of one's profile (P 20): name, ZIP code and the application's answers but those on
 * events and how they heard about us, which are for whoever reviews an application. Null
 * unless all that the browser checks is sound: name, ZIP code and every answer but "Something
 * else" and the experience; and the name of `NAME_MAX` characters at most (lib/text.ts), which
 * the browser is not told; `why` says why not. That a tag is picked the browser cannot check:
 * `interests` is then empty, and the action says so.
 */
export function readProfile(form: FormData, why: string[] = []) {
  const name = oneLine(form.get('name'))
  const zip = oneLine(form.get('zip'))
  const { about, whyAiRisk, interests, wantedWork, experience, hours } = readAnswers(form)
  const refused = refuse(why, [
    !name && 'The name is empty.',
    nameTooLong(name) && NAME_TOO_LONG,
    !isZip(zip) && 'A ZIP code has five digits.',
    !about && 'What you tell us about yourself is empty.',
    !whyAiRisk && 'Why you care about AI risk is empty.',
    !hours && 'How many hours a week is not picked.',
  ])
  if (refused || !about || !whyAiRisk || !hours) return null
  return { name, zip, about, whyAiRisk, interests, wantedWork, experience, hours }
}
