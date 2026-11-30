import type { FeedbackKind } from '@/generated/prisma/client'
import { lines, oneLine } from './text'

// The feedback button (components/feedback.tsx): what its form may hold. Its text, as long as
// it is (since 2026-11-29: before, 2,000 characters at most).

/** What one person sends in a day; more is refused (data/feedback.ts). */
export const FEEDBACK_PER_DAY = 5
/** Emails to the admins of feedback that came in, hub-wide, in a day: a flood is read in the hub. */
export const FEEDBACK_MAILS_PER_DAY = 20
/** The page it was sent from, which the form sends, not its writer. */
const PAGE_MAX = 300
// A path of the hub, and only that: no `//` or `\\` after the first slash, which a browser
// would take for another site.
const PATH = /^\/(?![/\\])[\w\-.~%/]*$/

/**
 * What kind of feedback it is (the project ",create hub v2", Spec 21.1), in the form's order,
 * as the form, /feedback and the admins' email name it. "Report someone" (the vault's project
 * ",implement messaging in the hub", Spec 31; its prototype's Spec 18, since 2026-11-30) is
 * where a message is reported, which has no "Report" of its own: the form offers it to whoever
 * has messaging (`kindsFor`).
 */
export const FEEDBACK_KINDS = {
  question: 'Question',
  problem: 'Bug or problem',
  report: 'Report someone',
  other: 'Other feedback',
} as const satisfies Record<FeedbackKind, string>

/**
 * The kinds the form offers: with messaging all four, without it the three it had before (the
 * vault's project ",implement messaging in the hub", Spec 34: with the switch off every page is
 * as it was).
 */
export function kindsFor(messaging: boolean): [FeedbackKind, string][] {
  return (Object.entries(FEEDBACK_KINDS) as [FeedbackKind, string][]).filter(
    ([kind]) => messaging || kind !== 'report',
  )
}

export type FeedbackContent = { kind: FeedbackKind; text: string; page: string }

/**
 * The form: its kind, the text, and the hub's page it was sent from. Null without a kind or a
 * text. A page that is not a path of the hub is stored as `/`: it only says where to look.
 */
export function readFeedback(form: FormData): FeedbackContent | null {
  const kind = oneLine(form.get('kind'))
  const text = lines(form.get('text'))
  if (!Object.hasOwn(FEEDBACK_KINDS, kind)) return null
  if (!text) return null
  const page = oneLine(form.get('page'))
  return {
    kind: kind as FeedbackKind,
    text,
    page: page.length <= PAGE_MAX && PATH.test(page) ? page : '/',
  }
}
