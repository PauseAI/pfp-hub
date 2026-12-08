import type { ReactNode } from 'react'
import type { CirclesSetting } from '@/data/circle-digests'
import type { EmailRow, EmailSetting, Of } from '@/data/messages'
import { NEARBY_MILES } from '@/lib/links'
import {
  EMAIL_DEFAULTS,
  FREQUENCIES,
  writeOf,
  type EmailLine,
  type Frequency,
} from '@/lib/messages'
import { button } from './ui'
import { Avatar, GroupMark } from './messages/parts'

// What a member is emailed of messaging (the vault's project ",implement messaging in the hub",
// Spec 16; the prototype's components/messages/notify.tsx, its Uncertain choice 33 and screens 8
// and 24): of a channel "Mentions and replies" and "Everything else", of a DM one line,
// "Messages", each after 10 minutes, once a day or never, the default marked. In a
// conversation's head the choices are the buttons of one form (`EmailChoices`), which the bell
// opens (components/messages/notify.tsx): one press sets one, with scripts and without. On the
// profile, and on the page an email's link opens without signing in, every conversation is a row
// of selects, saved with one Save (`EmailList`), which sends only what was changed. The page an
// email's link opens has, for the email of a local group near its reader (rule 64; since
// 2026-11-30) and for that of a new project of a team of theirs (rule 65; since 2026-12-01), one
// more row each: whether such emails come. Both have, for whoever may get the email of new local
// circles near them (rule 69; since 2026-12-08), one more: whether it comes.

const ORDER = Object.keys(FREQUENCIES) as Frequency[]

/** The choices of a row of the emails that one click sends to many (rules 64, 65). */
const ON_OFF: [value: string, words: string][] = [
  ['on', 'Email me (default)'],
  ['never', 'Never'],
]

/** The choices of the email of new local circles near its reader (rule 69), its default marked. */
const circleChoices = ({ byDefault }: CirclesSetting): [value: string, words: string][] => [
  ['on', `Email me${byDefault ? ' (default)' : ''}`],
  ['never', `Never${byDefault ? '' : ' (default)'}`],
]

/** The lines of a conversation's setting, by what each sets, with its words. */
function linesOf(email: EmailSetting): [EmailLine, string][] {
  return email.rest === null
    ? [['mentions', 'Messages']]
    : [
        ['mentions', 'Mentions and replies'],
        ['rest', 'Everything else'],
      ]
}

/** The frequency a line has, of a setting. */
const frequencyOf = (email: EmailSetting, line: EmailLine): Frequency =>
  (line === 'mentions' ? email.mentions : email.rest) ?? EMAIL_DEFAULTS[line]

/**
 * The setting in a conversation's head, as the bell opens it: each line's three choices, the
 * one it has marked, "(default)" beside the default. `action` sets one (app/messages/actions.ts,
 * `setEmail`); `back`, the page as it stands, where it leads back to without scripts.
 */
export function EmailChoices({
  of,
  email,
  back,
  action,
}: {
  of: Of
  email: EmailSetting
  back: string
  action: (formData: FormData) => Promise<void>
}) {
  return (
    <form action={action}>
      <input type="hidden" name="of" value={writeOf(of)} />
      <input type="hidden" name="back" value={back} />
      <p className="px-4 pt-1 text-[13px] font-extrabold tracking-[0.07em] text-muted uppercase">
        Email me about
      </p>
      {linesOf(email).map(([line, label]) => (
        <fieldset key={line} className="pt-2" data-testid={`notify-${line}`}>
          <legend className="px-4 pt-2 pb-1 font-extrabold">{label}</legend>
          {ORDER.map((value) => {
            const chosen = frequencyOf(email, line) === value
            return (
              <button
                key={value}
                name={line}
                value={value}
                aria-pressed={chosen}
                className="flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-left text-[15px] font-semibold hover:bg-paper-2"
                data-testid={`notify-${line}-${value}`}
              >
                <span
                  className={`grid size-4 flex-none place-items-center rounded-full border ${chosen ? 'border-blue' : 'border-line-strong'}`}
                  aria-hidden="true"
                >
                  {chosen && <span className="size-2 rounded-full bg-blue" />}
                </span>
                <span>
                  {FREQUENCIES[value]}
                  {EMAIL_DEFAULTS[line] === value && (
                    <span className="font-normal whitespace-nowrap text-muted"> (default)</span>
                  )}
                </span>
              </button>
            )
          })}
        </fieldset>
      ))}
    </form>
  )
}

/** The name of a select of `EmailList`: the conversation and the line it sets (`readEmailChanges`). */
const selectName = (of: Of, line: EmailLine) => `email:${writeOf(of)}:${line}`

/** A row of `EmailList`: its mark, its name, and a select of each of its lines. */
function Row({
  id,
  mark,
  name,
  children,
}: {
  id: string
  mark: ReactNode
  name: string
  children: ReactNode
}) {
  return (
    <li
      // A screen reader names each select by its line and the row's name with it.
      role="group"
      aria-labelledby={`notify-${id}`}
      className="flex flex-wrap items-start gap-x-4 gap-y-2.5 border-line px-4 py-3.5 not-first:border-t"
      data-testid="notify-row"
    >
      <span className="flex min-w-0 flex-1 basis-[220px] items-center gap-3 pt-1.5 font-bold">
        {mark}
        <span id={`notify-${id}`} className="min-w-0" data-testid="notify-name">
          {name}
        </span>
      </span>
      <span className="flex w-full flex-col gap-2 sm:w-[420px]">{children}</span>
    </li>
  )
}

/** A line of a row: its label, and the select of what it is set to, with what it showed (`was:…`). */
function Line({
  label,
  name,
  value,
  options,
  testId,
}: {
  label: string
  name: string
  value: string
  options: [value: string, words: string][]
  testId: string
}) {
  return (
    <label className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="text-[15px] text-muted">{label}</span>
      <input type="hidden" name={`was:${name}`} value={value} />
      <select
        name={name}
        defaultValue={value}
        className="input-box w-full cursor-pointer px-3 py-2 leading-[1.45] sm:w-[250px]"
        data-testid={testId}
      >
        {options.map(([option, words]) => (
          <option key={option} value={option}>
            {words}
          </option>
        ))}
      </select>
    </label>
  )
}

/**
 * The profile's list of what comes by email (the prototype's `NotifyList`), and the page an
 * email's link opens: each conversation with its mark, its name and a select of each line, and
 * one Save; there also, where `groups` is given, whether a local group established within 40
 * miles is emailed, and where `projects` is, whether a team's new project is; and on both, where
 * `circles` is, whether new local circles near the reader are. Each select carries what it showed
 * (`was:…`), so that its action stores only what was changed (M 16: a setting is stored only
 * where somebody chose it).
 */
export function EmailList({
  rows,
  groups = null,
  projects = null,
  circles = null,
  action,
  hidden,
}: {
  rows: EmailRow[]
  /** Whether a local group established near the reader is emailed (rule 64); null: no such row. */
  groups?: boolean | null
  /** Whether a new project of a team of the reader's is emailed (rule 65); null: no such row. */
  projects?: boolean | null
  /** Whether new local circles near the reader are emailed (rule 69); null: no such row. */
  circles?: CirclesSetting | null
  action: (formData: FormData) => Promise<void>
  /** What the form sends besides (the page of an email's link: what that names). */
  hidden?: Record<string, string>
}) {
  return (
    <form action={action}>
      {Object.entries(hidden ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <ul className="panel overflow-hidden" data-testid="notify-list">
        {rows.map((row) => (
          <Row
            key={writeOf(row.of)}
            id={writeOf(row.of)}
            mark={
              row.kind === 'dm' ? (
                <Avatar name={row.name} size={32} />
              ) : (
                <GroupMark team={row.kind === 'team'} size={32} />
              )
            }
            name={row.name}
          >
            {linesOf(row.email).map(([line, label]) => (
              <Line
                key={line}
                label={label}
                name={selectName(row.of, line)}
                value={frequencyOf(row.email, line)}
                options={ORDER.map((option) => [
                  option,
                  `${FREQUENCIES[option]}${EMAIL_DEFAULTS[line] === option ? ' (default)' : ''}`,
                ])}
                testId={`notify-select-${line}`}
              />
            ))}
          </Row>
        ))}
        {groups !== null && (
          <Row
            id="groups"
            mark={<GroupMark team size={32} />}
            name={`Local groups within ${NEARBY_MILES} miles`}
          >
            <Line
              label="Newly established"
              name="groups"
              value={groups ? 'on' : 'never'}
              options={ON_OFF}
              testId="notify-select-groups"
            />
          </Row>
        )}
        {projects !== null && (
          <Row id="projects" mark={<GroupMark team size={32} />} name="Teams you’re in">
            <Line
              label="New projects"
              name="projects"
              value={projects ? 'on' : 'never'}
              options={ON_OFF}
              testId="notify-select-projects"
            />
          </Row>
        )}
        {circles !== null && (
          <Row
            id="circles"
            mark={<GroupMark team size={32} />}
            name={`Local circles within ${NEARBY_MILES} miles`}
          >
            <Line
              label="Newly started"
              name="circles"
              value={circles.on ? 'on' : 'never'}
              options={circleChoices(circles)}
              testId="notify-select-circles"
            />
          </Row>
        )}
      </ul>
      <div className="mt-4">
        {/* Blue: on the profile it stands right above the red Edit (the look check). */}
        <button className={button.secondary} data-testid="notify-save">
          Save
        </button>
      </div>
    </form>
  )
}
