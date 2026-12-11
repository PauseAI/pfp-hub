import type { ReactNode } from 'react'
import type { EmailRow, EmailSetting, Of } from '@/data/messages'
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
// of selects, saved with one Save (`EmailList`), which sends only what was changed. Both have,
// for the email of a new project of a team of their reader's (rule 65), one more row: whether
// such emails come; the profile where its reader is in a team. And so for the email of a new
// event of a team or a project of their reader's (rule 72; since 2026-12-11).

const ORDER = Object.keys(FREQUENCIES) as Frequency[]

/**
 * The choices of a row of the emails that one click sends to many (rules 65, 72), whose name
 * asks and which has no line beside its select: "New projects in teams I’m in", yes or no
 * (Simon, 2026-12-09), and "New events in teams and projects I’m in" (Simon, 2026-12-11).
 */
const YES_NO: [value: string, words: string][] = [
  ['on', 'Yes (default)'],
  ['never', 'No'],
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

/** The id of a row's name, which names its group, and its select where that has no line. */
const nameId = (id: string) => `notify-${id}`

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
      aria-labelledby={nameId(id)}
      className="flex flex-wrap items-start gap-x-4 gap-y-2.5 border-line px-4 py-3.5 not-first:border-t"
      data-testid="notify-row"
    >
      <span className="flex min-w-0 flex-1 basis-[220px] items-center gap-3 pt-1.5 font-bold">
        {mark}
        <span id={nameId(id)} className="min-w-0" data-testid="notify-name">
          {name}
        </span>
      </span>
      <span className="flex w-full flex-col gap-2 sm:w-[420px]">{children}</span>
    </li>
  )
}

/**
 * A line of a row: its label, and the select of what it is set to, with what it showed
 * (`was:…`). A row whose name says it all has one line without a label: its select stands where
 * the others stand, and the row's name names it (`row`, the row's id).
 */
function Line({
  label,
  row,
  name,
  value,
  options,
  testId,
}: {
  name: string
  value: string
  options: [value: string, words: string][]
  testId: string
} & ({ label: string; row?: undefined } | { label?: undefined; row: string })) {
  const select = (
    <>
      <input type="hidden" name={`was:${name}`} value={value} />
      <select
        name={name}
        defaultValue={value}
        aria-labelledby={row === undefined ? undefined : nameId(row)}
        className="input-box w-full cursor-pointer px-3 py-2 leading-[1.45] sm:w-[250px]"
        data-testid={testId}
      >
        {options.map(([option, words]) => (
          <option key={option} value={option}>
            {words}
          </option>
        ))}
      </select>
    </>
  )
  return label === undefined ? (
    <span className="flex justify-end">{select}</span>
  ) : (
    <label className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="text-[15px] text-muted">{label}</span>
      {select}
    </label>
  )
}

/**
 * The profile's list of what comes by email (the prototype's `NotifyList`), and the page an
 * email's link opens: each conversation with its mark, its name and a select of each line, and
 * one Save; where `projects` is given, also whether a team's new project is emailed, and where
 * `events` is, whether a new event is. Each select carries what it showed (`was:…`), so that its
 * action stores only what was changed (M 16: a setting is stored only where somebody chose it).
 */
export function EmailList({
  rows,
  projects = null,
  events = null,
  action,
  hidden,
}: {
  rows: EmailRow[]
  /** Whether a new project of a team of the reader's is emailed (rule 65); null: no such row. */
  projects?: boolean | null
  /**
   * Whether a new event of a team or a project of the reader's is emailed (rule 72); null: no
   * such row.
   */
  events?: boolean | null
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
        {projects !== null && (
          <Row
            id="projects"
            mark={<GroupMark team size={32} />}
            name="New projects in teams I’m in"
          >
            <Line
              row="projects"
              name="projects"
              value={projects ? 'on' : 'never'}
              options={YES_NO}
              testId="notify-select-projects"
            />
          </Row>
        )}
        {events !== null && (
          <Row
            id="events"
            mark={<GroupMark team icon="calendar" size={32} />}
            name="New events in teams and projects I’m in"
          >
            <Line
              row="events"
              name="events"
              value={events ? 'on' : 'never'}
              options={YES_NO}
              testId="notify-select-events"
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
