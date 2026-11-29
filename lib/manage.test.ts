import { describe, expect, it } from 'vitest'
import {
  added,
  addedBy,
  changed,
  editedFieldsOf,
  fieldsOf,
  forMembers,
  isSlug,
  LINE_MAX,
  mark,
  NAME_MAX,
  projectSettingsOf,
  readContent,
  readKind,
  readNewSettings,
  readResult,
  readSettings,
  readStep,
  readTask,
  readTaskSteps,
  slugOf,
  TASK_STEPS_MAX,
  TEXT_MAX,
} from './manage'

// What a form is of: a quest joined by application (what a stream was before v2), one that
// anybody joins, a collab, the three teams, the vacancy.
const QUEST = added('quest', false)
const OPEN_QUEST = added('quest', true)
const LOCAL_GROUP = added('local_group', false)
const COMMUNITY = added('local_community', false)
const NATIONAL_TEAM = added('national_team', false)
const VACANCY = added('vacancy', false)

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

// Everything a form of Manage could send, whatever the kind.
const typed = {
  name: ' Detroit  area ',
  commitment: 'Every other Thursday, 7 pm',
  place: 'Royal Oak, MI',
  zip: '48067',
  description: 'We meet.\r\n\r\n- One\r\n  - Inside',
  expectations: 'Come **once**.',
  questions: ' Where would your  group be? \r\n\r\n\r\nA public profile (optional)\r\n',
  instructions: 'Say hi.',
  resources: '- [Notes](https://example.com/notes)',
  // What no form of Manage holds: not the days and the meeting line of before v2, either.
  firstDay: '2026-12-03',
  meetingLine: 'Thu Nov 12, 7 pm',
  slug: 'taken-over',
  kind: 'vacancy',
  leadId: 'somebody',
}

describe('readContent', () => {
  it('reads a local group’s fields: lines as one line, texts as markdown', () => {
    expect(readContent(LOCAL_GROUP, form(typed))).toEqual({
      name: 'Detroit area',
      place: 'Royal Oak, MI',
      zip: '48067',
      description: 'We meet.\n\n- One\n  - Inside',
      resources: '- [Notes](https://example.com/notes)',
    })
    // What is joined by application also says what it expects, and asks a question to a line,
    // no line empty.
    expect(readContent(NATIONAL_TEAM, form(typed))).toMatchObject({
      expectations: 'Come **once**.',
      questions: 'Where would your group be?\nA public profile (optional)',
    })
  })

  it('reads of each kind its own fields and no others', () => {
    const all = [QUEST, OPEN_QUEST, added('collab', true), LOCAL_GROUP, COMMUNITY, NATIONAL_TEAM]
    for (const group of [...all, VACANCY]) {
      expect(Object.keys(readContent(group, form(typed))!).sort()).toEqual(
        [...fieldsOf(group)].sort(),
      )
    }
    expect(readContent(VACANCY, form(typed))).toEqual({
      name: 'Detroit area',
      description: 'We meet.\n\n- One\n  - Inside',
      questions: 'Where would your group be?\nA public profile (optional)',
    })
    // What anybody joins takes no application, so it asks nothing: a local group, forming or
    // established, among it (since 2026-11-28).
    for (const group of [OPEN_QUEST, COMMUNITY, LOCAL_GROUP, added('collab', true)]) {
      expect(fieldsOf(group)).not.toContain('expectations')
      expect(fieldsOf(group)).not.toContain('questions')
    }
    for (const group of [QUEST, NATIONAL_TEAM]) {
      expect(fieldsOf(group)).toContain('expectations')
      expect(fieldsOf(group)).toContain('questions')
    }
    // Only a team of one place has a ZIP code; a team keeps resources for its members, a
    // project its instructions too; the days and the meeting line of before v2 are nobody's.
    expect(all.filter((group) => fieldsOf(group).includes('zip'))).toEqual([LOCAL_GROUP, COMMUNITY])
    expect(fieldsOf(NATIONAL_TEAM)).not.toContain('instructions')
    expect(fieldsOf(QUEST)).toContain('instructions')
    // Of those, Manage sets apart what is the members' alone: a project's resources everyone
    // who opens it reads (rule 31), a team's its members (rule 40).
    expect(forMembers('quest')).toEqual(['instructions'])
    expect(forMembers('collab')).toEqual(['instructions'])
    expect(forMembers('local_community')).toEqual(['resources'])
    // Only what a page of v2 shows: a project the time it takes and no place, a team its
    // town and no meeting rhythm.
    for (const project of [QUEST, OPEN_QUEST, added('collab', true)]) {
      expect(fieldsOf(project)).toContain('commitment')
      expect(fieldsOf(project)).not.toContain('place')
    }
    for (const team of [LOCAL_GROUP, COMMUNITY, NATIONAL_TEAM]) {
      expect(fieldsOf(team).includes('place')).toBe(team !== NATIONAL_TEAM)
      expect(fieldsOf(team)).not.toContain('commitment')
    }
    for (const group of [...all, VACANCY]) {
      expect(readContent(group, form(typed))).not.toHaveProperty('firstDay')
      expect(readContent(group, form(typed))).not.toHaveProperty('meetingLine')
    }
  })

  it('empties what is left empty', () => {
    expect(readContent(LOCAL_GROUP, form({ name: 'Detroit area', zip: '48067' }))).toEqual({
      name: 'Detroit area',
      place: '',
      zip: '48067',
      description: '',
      resources: '',
    })
    expect(readContent(NATIONAL_TEAM, form({ name: 'Comms' }))).toEqual({
      name: 'Comms',
      description: '',
      expectations: '',
      resources: '',
    })
  })

  it('leaves the questions alone for a form that does not hold them, and empties them for one that does', () => {
    // A Manage page that was opened before the hub had the field: no field, no mark.
    const old = form({ name: 'Start a local group', 'was.name': mark('Start a local group') })
    const read = readContent(VACANCY, old)!
    expect(read).not.toHaveProperty('questions')
    expect(changed(read, old)).not.toHaveProperty('questions')

    const emptied = form({ name: 'Start a local group', questions: ' \r\n ' })
    expect(readContent(VACANCY, emptied)).toMatchObject({ questions: '' })
    expect(changed(readContent(VACANCY, emptied)!, emptied)).toMatchObject({ questions: '' })
  })

  it('wants a name, and of a local team its ZIP code', () => {
    expect(readContent(QUEST, form({ ...typed, name: ' ' }))).toBeNull()
    expect(readContent(QUEST, form({}))).toBeNull()
    for (const zip of ['', '4806', '48067-1234', 'abcde']) {
      expect(readContent(LOCAL_GROUP, form({ ...typed, zip }))).toBeNull()
      expect(readContent(COMMUNITY, form({ ...typed, zip }))).toBeNull()
      // Nothing else has a ZIP code to get wrong.
      expect(readContent(QUEST, form({ ...typed, zip }))).not.toBeNull()
      expect(readContent(NATIONAL_TEAM, form({ ...typed, zip }))).not.toBeNull()
    }
  })

  it('reads again what it has read once: a saved form can be saved again', () => {
    const once = readContent(LOCAL_GROUP, form(typed))!
    expect(readContent(LOCAL_GROUP, form(once as Record<string, string>))).toEqual(once)

    // A link is kept as typed: written out for a browser it would be longer than a link may be.
    const actionUrl = `https://lu.ma/pfp?text=${'a b é '.repeat(70)}`
    const step = readStep(form({ title: 'Tweet it', minutes: '05', actionUrl }), true)!
    expect(step.actionUrl).toBe(actionUrl.trim())
    const again = { title: step.title, minutes: String(step.minutes), actionUrl: step.actionUrl! }
    expect(readStep(form(again), true)).toEqual(step)
  })

  it('takes no more than a field holds', () => {
    const fits = { ...typed, name: 'n'.repeat(NAME_MAX), commitment: 'p'.repeat(LINE_MAX) }
    expect(readContent(QUEST, form({ ...fits, description: 'd'.repeat(TEXT_MAX) }))).not.toBeNull()
    expect(readContent(QUEST, form({ ...typed, name: 'n'.repeat(NAME_MAX + 1) }))).toBeNull()
    expect(readContent(QUEST, form({ ...typed, commitment: 'p'.repeat(LINE_MAX + 1) }))).toBeNull()
    expect(readContent(QUEST, form({ ...typed, resources: 'r'.repeat(TEXT_MAX + 1) }))).toBeNull()
  })
})

describe('readStep', () => {
  // What a step holds when its form says nothing else.
  const plain = {
    minutes: null,
    body: '',
    actionUrl: null,
    actionLabel: '',
    connectsDiscord: false,
    isEvent: false,
    day: null,
    recordingUrl: null,
    reportQuestion: '',
  }
  // Of Get started, whose steps have a button (Spec 14.2), and of any other quest.
  const GET_STARTED = true
  const OTHER = false

  it('reads a step of Get started: its title, minutes, how-to, its button and whether it is an event', () => {
    expect(
      readStep(
        form({
          title: ' Message your  representatives ',
          minutes: '2',
          body: '1. Open the tool.\r\n2. Send.',
          actionUrl: 'https://act.controlai.org',
          actionLabel: ' Open the  tool ',
          // What a step's form no longer holds.
          resources: '- [The handout](https://example.org/handout)',
        }),
        GET_STARTED,
      ),
    ).toEqual({
      ...plain,
      title: 'Message your representatives',
      minutes: 2,
      body: '1. Open the tool.\n2. Send.',
      actionUrl: 'https://act.controlai.org',
      actionLabel: 'Open the tool',
    })
    expect(readStep(form({ title: 'Report back' }), GET_STARTED)).toEqual({
      ...plain,
      title: 'Report back',
    })
    // The box, ticked.
    expect(readStep(form({ title: 'RSVP for the call', isEvent: 'on' }), OTHER)).toMatchObject({
      isEvent: true,
    })
  })

  it('reads of any other step no button but an event’s link, its RSVP (Spec 14.2)', () => {
    const button = {
      actionUrl: 'https://act.controlai.org',
      actionLabel: 'Open the tool',
      connectsDiscord: 'on',
    }
    expect(readStep(form({ title: 'Message them', body: 'Send it.', ...button }), OTHER)).toEqual({
      ...plain,
      title: 'Message them',
      body: 'Send it.',
    })
    const call = { title: 'Join the call', isEvent: 'on', day: '2026-11-23' }
    expect(
      readStep(form({ ...call, ...button, actionUrl: 'https://lu.ma/pfp-call' }), OTHER),
    ).toMatchObject({
      actionUrl: 'https://lu.ma/pfp-call',
      actionLabel: '',
      connectsDiscord: false,
    })
    // An event's link, too, is a link that is one.
    expect(readStep(form({ ...call, actionUrl: 'lu.ma/pfp-call' }), OTHER)).toBeNull()
  })

  it('reads an event’s day and its recording, and keeps neither for a step that is no event', () => {
    const call = { title: 'RSVP for the call', isEvent: 'on' }
    const recordingUrl = 'https://example.org/recording'
    expect(readStep(form({ ...call, day: '2026-11-23' }), OTHER)).toMatchObject({
      day: '2026-11-23',
    })
    expect(readStep(form({ ...call, day: '' }), OTHER)).toMatchObject({
      day: null,
      recordingUrl: null,
    })
    expect(readStep(form(call), OTHER)).toMatchObject({ day: null })
    // A workshop: an event with its recording's link (Spec 14.2).
    expect(readStep(form({ ...call, day: '2026-11-23', recordingUrl }), OTHER)).toMatchObject({
      day: '2026-11-23',
      recordingUrl,
    })
    expect(
      readStep(form({ title: 'Report back', day: '2026-11-23', recordingUrl }), OTHER),
    ).toMatchObject({ isEvent: false, day: null, recordingUrl: null })
    for (const day of ['2026-02-30', 'Nov 23', '2026-11-23T20:00']) {
      expect(readStep(form({ ...call, day }), OTHER)).toBeNull()
    }
    expect(readStep(form({ ...call, recordingUrl: 'example.org/recording' }), OTHER)).toBeNull()
  })

  it('reads a button that leads to a page of the hub, and one that connects Discord in a link’s place', () => {
    expect(
      readStep(form({ title: 'Find a team', actionUrl: '/teams' }), GET_STARTED),
    ).toMatchObject({ actionUrl: '/teams' })
    for (const actionUrl of ['//example.org', '/teams/../x', '/a b']) {
      expect(readStep(form({ title: 'Find a team', actionUrl }), GET_STARTED)).toBeNull()
    }
    expect(
      readStep(
        form({
          title: 'Join our Discord',
          connectsDiscord: 'on',
          actionUrl: 'https://example.org',
          actionLabel: 'Open',
        }),
        GET_STARTED,
      ),
    ).toMatchObject({ connectsDiscord: true, actionUrl: null, actionLabel: '' })
  })

  it('reads the question of a step that asks for a report', () => {
    expect(
      readStep(form({ title: 'Report back', reportQuestion: ' Who did you  meet? ' }), OTHER),
    ).toMatchObject({ reportQuestion: 'Who did you meet?' })
    expect(
      readStep(form({ title: 'Report back', reportQuestion: 'q'.repeat(LINE_MAX + 1) }), OTHER),
    ).toBeNull()
  })

  it('wants a title, whole minutes and a link that is one', () => {
    expect(readStep(form({ title: ' ' }), OTHER)).toBeNull()
    expect(readStep(form({ title: 't'.repeat(LINE_MAX + 1) }), OTHER)).toBeNull()
    for (const minutes of ['0', '-5', '1.5', 'ten', '5 min', '100000', '10001', 'Infinity']) {
      expect(readStep(form({ title: 'Report back', minutes }), OTHER)).toBeNull()
    }
    // What a number field may send for a whole number.
    for (const [minutes, read] of [
      ['10000', 10000],
      ['05', 5],
      ['5.0', 5],
      ['1e3', 1000],
    ] as const) {
      expect(readStep(form({ title: 'Report back', minutes }), OTHER)).toMatchObject({
        minutes: read,
      })
    }
    for (const actionUrl of ['act.controlai.org', 'javascript:alert(1)', 'mailto:a@example.org']) {
      expect(readStep(form({ title: 'Report back', actionUrl }), GET_STARTED)).toBeNull()
    }
    expect(
      readStep(form({ title: 'Report back', body: 'b'.repeat(TEXT_MAX + 1) }), OTHER),
    ).toBeNull()
    expect(
      readStep(form({ title: 'Report back', actionLabel: 'l'.repeat(41) }), GET_STARTED),
    ).toBeNull()
  })
})

describe('slugOf', () => {
  it('makes the last part of an address of a name', () => {
    expect(slugOf('Town halls')).toBe('town-halls')
    expect(slugOf('  Op-eds & letters!  ')).toBe('op-eds-letters')
    expect(slugOf('Start a local group')).toBe('start-a-local-group')
    expect(slugOf('Café São Paulo №5')).toBe('cafe-sao-paulo-no5')
    expect(slugOf('…')).toBe('')
  })

  it('makes one that is an address, however long the name', () => {
    for (const name of ['Town halls', 'x'.repeat(200), `${'word '.repeat(11)}words and more`]) {
      expect(isSlug(slugOf(name))).toBe(true)
    }
  })
})

describe('readSettings', () => {
  // A team: the address and Hide. A project of its own: its listing, place and Template too.
  const TEAM = { kind: 'local_group', teamId: null, enrolls: null } as const
  const PROJECT = { kind: 'collab', teamId: null, enrolls: null } as const
  const OF_TEAM = { kind: 'collab', teamId: 'a-team', enrolls: null } as const
  const FOR_EVERYONE = { kind: 'quest', teamId: null, enrolls: 'everyone' } as const

  it('reads the address, and no lead: an admin makes one beside a member (since 2026-11-29)', () => {
    expect(readSettings(TEAM, form({ slug: 'town-halls' }))).toEqual({
      slug: 'town-halls',
      hidden: false,
    })
    // A form opened before 2026-11-29 still sends the lead's email, which names nobody.
    expect(
      readSettings(TEAM, form({ slug: 'town-halls-2', leadEmail: ' Dana@Example.org ' })),
    ).toEqual({ slug: 'town-halls-2', hidden: false })
    expect(readSettings(TEAM, form({ slug: 'town-halls', leadEmail: 'Dana Whitfield' }))).toEqual({
      slug: 'town-halls',
      hidden: false,
    })
    expect(readSettings(FOR_EVERYONE, form({ slug: 'getting-started', listed: 'on' }))).toEqual({
      slug: 'getting-started',
      hidden: false,
    })
  })

  it('reads the hidden checkbox: ticked is hidden, absent is shown', () => {
    expect(readSettings(TEAM, form({ slug: 'town-halls', hidden: 'on' }))?.hidden).toBe(true)
    expect(readSettings(TEAM, form({ slug: 'town-halls' }))?.hidden).toBe(false)
  })

  it('reads of a project whether it is listed, its place among the recommended, and Template', () => {
    expect(projectSettingsOf(PROJECT)).toBe('all')
    expect(projectSettingsOf(OF_TEAM)).toBe('template')
    expect(projectSettingsOf(TEAM)).toBeNull()
    expect(projectSettingsOf(FOR_EVERYONE)).toBeNull()
    const base = { slug: 'flyers', hidden: false }
    expect(readSettings(PROJECT, form({ slug: 'flyers' }))).toEqual({
      ...base,
      listed: false,
      recommended: null,
      template: false,
    })
    expect(
      readSettings(
        PROJECT,
        form({ slug: 'flyers', listed: 'on', recommended: '2', template: 'on' }),
      ),
    ).toEqual({ ...base, listed: true, recommended: 2, template: true })
    // A team's project is never listed: only Template is read.
    expect(
      readSettings(
        OF_TEAM,
        form({ slug: 'flyers', listed: 'on', recommended: '2', template: 'on' }),
      ),
    ).toEqual({ ...base, template: true })
    for (const recommended of ['0', '-1', '1.5', 'first', '100']) {
      expect(readSettings(PROJECT, form({ slug: 'flyers', recommended }))).toBeNull()
    }
  })

  it('reads of a project the line on what it is a template for, one line, where the form has it', () => {
    const line = ' Template for  a rally \r\n'
    expect(readSettings(PROJECT, form({ slug: 'flyers', templateLine: line }))).toMatchObject({
      templateLine: 'Template for a rally',
    })
    expect(readSettings(OF_TEAM, form({ slug: 'flyers', templateLine: '' }))).toMatchObject({
      templateLine: '',
    })
    // A form opened before the hub had the line leaves it as it is; nor has a team one.
    expect(readSettings(PROJECT, form({ slug: 'flyers' }))).not.toHaveProperty('templateLine')
    expect(readSettings(TEAM, form({ slug: 'flyers', templateLine: line }))).not.toHaveProperty(
      'templateLine',
    )
    const long = form({ slug: 'flyers', templateLine: 'x'.repeat(LINE_MAX + 1) })
    expect(readSettings(PROJECT, long)).toBeNull()
  })

  it('wants an address of lower-case letters, digits and hyphens', () => {
    for (const slug of [
      '',
      'Town-Halls',
      'town halls',
      'town_halls',
      '-town',
      'town-',
      'town--halls',
      'town/halls',
      '..',
      'x'.repeat(61),
    ]) {
      expect(readSettings(TEAM, form({ slug }))).toBeNull()
    }
  })
})

describe('readNewSettings', () => {
  it('reads the lead’s email address and the hidden checkbox of a group that is being added', () => {
    expect(readNewSettings(form({ leadEmail: ' Dana@Example.org ', hidden: 'on' }))).toEqual({
      leadEmail: 'dana@example.org',
      hidden: true,
    })
    // It has no address yet: what a request names as one is not read.
    expect(readNewSettings(form({ slug: 'taken-over' }))).toEqual({
      leadEmail: null,
      hidden: false,
    })
    expect(readNewSettings(form({ leadEmail: 'Dana Whitfield' }))).toBeNull()
  })
})

describe('readTask', () => {
  it('reads a task’s form: its title, its how-to, whose it is, whether it is done and its result', () => {
    expect(
      readTask(
        form({
          title: ' Book a  room ',
          body: 'A library.\r\n\r\n- [Rooms](https://example.org/rooms)',
          assigneeId: 'laura',
          done: 'on',
          result: '\r\nIn the plan:\r\nhttps://example.org/plan\r\n\r\n',
        }),
      ),
    ).toEqual({
      title: 'Book a room',
      body: 'A library.\n\n- [Rooms](https://example.org/rooms)',
      assigneeId: 'laura',
      done: true,
      result: 'In the plan:\nhttps://example.org/plan',
    })
    // Given to nobody: open. A box that is not ticked, or a new task's form without one: not done.
    // Without the result's field (a new task's form, or one opened before it was there) the
    // result stays as it is; with it emptied, there is none.
    expect(readTask(form({ title: 'Book a room', assigneeId: '' }))).toEqual({
      title: 'Book a room',
      body: '',
      assigneeId: null,
      done: false,
    })
    expect(readTask(form({ title: 'Book a room', result: ' ' }))).toMatchObject({ result: '' })
  })

  it('reads its steps, one to a line, and its due date (since 2026-11-28)', () => {
    // The vault's project ",get protest project template live on the hub", Spec 17 and 18.
    expect(
      readTask(
        form({
          title: 'Send the reminders',
          steps: ' Two weeks  before \r\n\r\n\r\nOne week before\r\nThe day before\r\n',
          due: '2026-12-03',
        }),
      ),
    ).toMatchObject({
      steps: 'Two weeks before\nOne week before\nThe day before',
      due: '2026-12-03',
    })
    // Emptied: no steps, no day. Without their fields (a template's form has no due date, a
    // form opened before the hub had them) they stay as they are.
    expect(readTask(form({ title: 'Book a room', steps: ' \n ', due: '' }))).toMatchObject({
      steps: '',
      due: null,
    })
    expect(readTask(form({ title: 'Book a room' }))).not.toHaveProperty('steps')
    expect(readTask(form({ title: 'Book a room' }))).not.toHaveProperty('due')
    // A day of the calendar alone.
    expect(readTask(form({ title: 'Book a room', due: '2026-02-30' }))).toBeNull()
    expect(readTask(form({ title: 'Book a room', due: 'tomorrow' }))).toBeNull()
  })

  it('wants a title, and no text longer than a field holds', () => {
    expect(readTask(form({ title: ' ', assigneeId: 'laura' }))).toBeNull()
    expect(readTask(form({ title: 't'.repeat(LINE_MAX + 1) }))).toBeNull()
    expect(readTask(form({ title: 'Book a room', body: 'b'.repeat(TEXT_MAX + 1) }))).toBeNull()
    expect(readTask(form({ title: 'Book a room', body: 'b'.repeat(TEXT_MAX) }))).not.toBeNull()
    expect(readTask(form({ title: 'Book a room', result: 'r'.repeat(TEXT_MAX + 1) }))).toBeNull()
    expect(readResult('r'.repeat(TEXT_MAX + 1))).toBeNull()
    expect(readResult('r'.repeat(TEXT_MAX))).toHaveLength(TEXT_MAX)
    // A step is a line, and a task has a few of them.
    const many = (count: number, step = 'Call') => Array(count).fill(step).join('\n')
    expect(readTaskSteps(many(TASK_STEPS_MAX))).toBe(many(TASK_STEPS_MAX))
    expect(readTaskSteps(many(TASK_STEPS_MAX + 1))).toBeNull()
    expect(readTaskSteps('s'.repeat(LINE_MAX))).toHaveLength(LINE_MAX)
    expect(readTaskSteps('s'.repeat(LINE_MAX + 1))).toBeNull()
    expect(readTask(form({ title: 'Book a room', steps: many(TASK_STEPS_MAX + 1) }))).toBeNull()
  })
})

describe('readKind', () => {
  it('reads one of the two kinds that are offered, and nothing else (Spec 18)', () => {
    for (const kind of ['national_team', 'local_group']) {
      expect(readKind(kind)).toBe(kind)
    }
    const others = ['', 'group', 'quest', 'collab', 'vacancy', 'local_community', ['quest'], null]
    for (const kind of others) {
      expect(readKind(kind)).toBeNull()
    }
  })
})

describe('added', () => {
  it('says how a new one of a kind is joined: a project as is said, a team by its kind', () => {
    expect(added('quest', false)).toEqual({ kind: 'quest', byApplication: true, enrolls: null })
    expect(added('quest', true)).toEqual({ kind: 'quest', byApplication: false, enrolls: null })
    expect(added('collab', true).byApplication).toBe(false)
    // It counts for nothing but a project. A local group, forming or established, is joined
    // with one click (since 2026-11-28).
    for (const open of [true, false]) {
      expect(added('local_community', open).byApplication).toBe(false)
      expect(added('local_group', open).byApplication).toBe(false)
      expect(added('national_team', open).byApplication).toBe(true)
      expect(added('vacancy', open).byApplication).toBe(true)
    }
  })

  it('adds, by the form of "Add to the hub", a national team or a local group', () => {
    expect(addedBy(form({ kind: 'national_team' }))).toEqual(NATIONAL_TEAM)
    expect(addedBy(form({ kind: 'local_group', open: 'on' }))).toEqual(LOCAL_GROUP)
    expect(addedBy(form({ kind: 'quest' }))).toBeNull()
    expect(addedBy(form({ kind: 'vacancy' }))).toBeNull()
  })
})

describe('changed', () => {
  // The stream as its form showed it, and what the form sends back.
  const shown = {
    name: 'Town halls',
    commitment: '',
    place: '',
    description: 'We ask.\n\n- One',
    expectations: 'Come **once**.',
    questions: 'Which workshop did you attend?',
    instructions: '',
    resources: '',
  }
  const marks = Object.fromEntries(
    Object.entries(shown).map(([field, value]) => [`was.${field}`, mark(value)]),
  )
  const sent = (fields: Record<string, string>) =>
    form({ ...shown, description: 'We ask.\r\n\r\n- One', ...fields, ...marks })

  it('finds the fields a form’s user changed, and no others', () => {
    expect(changed(readContent(QUEST, sent({}))!, sent({}))).toEqual({})
    expect(changed(readContent(QUEST, sent({ resources: '- A link' }))!, sent({}))).toEqual({
      resources: '- A link',
    })
    const emptied = sent({ description: '', commitment: 'An evening' })
    expect(changed(readContent(QUEST, emptied)!, emptied)).toEqual({
      description: '',
      commitment: 'An evening',
    })
  })

  it('tells none from empty, and a number from its digits', () => {
    const step = { title: 'Report back', minutes: null, body: '', actionUrl: null }
    const asShown = form({
      title: 'Report back',
      'was.title': mark('Report back'),
      'was.minutes': mark(null),
      'was.body': mark(''),
      'was.actionUrl': mark(null),
    })
    expect(changed(step, asShown)).toEqual({})
    expect(changed({ ...step, minutes: 5 }, asShown)).toEqual({ minutes: 5 })
    expect(mark(5)).toBe(mark('5'))
  })

  it('takes a request without marks, or with wrong ones, as changing all it holds', () => {
    const settings = { slug: 'town-halls', hidden: false }
    expect(changed(settings, form({ slug: 'town-halls' }))).toEqual(settings)
    expect(changed(settings, form({ 'was.slug': 'x', 'was.hidden': '' }))).toEqual(settings)
  })
})

describe('editedFieldsOf', () => {
  it('gives whoever manages a group all of its fields, and a community’s member its texts alone', () => {
    for (const group of [QUEST, LOCAL_GROUP, COMMUNITY, NATIONAL_TEAM, VACANCY]) {
      expect(editedFieldsOf({ ...group, manages: true })).toEqual(fieldsOf(group))
    }
    expect(editedFieldsOf({ ...COMMUNITY, manages: false })).toEqual(['description', 'resources'])
  })

  it('has readContent read those alone, without a name to ask for', () => {
    const fields = editedFieldsOf({ ...COMMUNITY, manages: false })
    expect(readContent(COMMUNITY, form(typed), fields)).toEqual({
      description: 'We meet.\n\n- One\n  - Inside',
      resources: '- [Notes](https://example.com/notes)',
    })
    expect(readContent(COMMUNITY, form({}), fields)).toEqual({ description: '', resources: '' })
    expect(
      readContent(COMMUNITY, form({ ...typed, resources: 'r'.repeat(TEXT_MAX + 1) }), fields),
    ).toBeNull()
  })
})
