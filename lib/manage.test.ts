import { describe, expect, it } from 'vitest'
import {
  added,
  addedBy,
  changed,
  editedFieldsOf,
  fieldsOf,
  forMembers,
  isSlug,
  mark,
  NEW_ROLE_TEXT,
  projectSettingsOf,
  readContent,
  readKind,
  readNewSettings,
  readResult,
  readRole,
  readSettings,
  readStep,
  readTask,
  readTaskSteps,
  slugOf,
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
    // What anybody joins takes no application, so it asks nothing: a local group and a local
    // circle among it (since 2026-11-28). A project says what it expects all the same, as
    // its page shows that whatever its way in (since 2026-11-30, when the quests that took
    // applications came to be joined with one click), and keeps its questions, which its
    // Manage shows below "By application", there to pick (rule 63; since 2026-11-30); a quest
    // nobody joins has none, as nobody applies to it.
    for (const group of [COMMUNITY, LOCAL_GROUP, { ...OPEN_QUEST, enrolls: 'everyone' as const }]) {
      expect(fieldsOf(group)).not.toContain('questions')
    }
    for (const group of [OPEN_QUEST, added('collab', true)]) {
      expect(fieldsOf(group)).toContain('questions')
    }
    for (const group of [COMMUNITY, LOCAL_GROUP]) {
      expect(fieldsOf(group)).not.toContain('expectations')
    }
    for (const group of [OPEN_QUEST, added('collab', true)]) {
      expect(fieldsOf(group)).toContain('expectations')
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
    // A template keeps nothing for members, which nobody is in (rule 30), and asks nothing of
    // applicants, as nobody applies to it, also where it was joined by application (both since
    // 2026-11-29); its form reads none of it: what it has stays as it is.
    const notOfTemplates = ['instructions', 'expectations', 'questions']
    for (const project of [QUEST, added('collab', true)]) {
      const template = { ...project, template: true }
      expect(fieldsOf(template)).toEqual(['name', 'commitment', 'description', 'resources'])
      for (const field of notOfTemplates) {
        expect(editedFieldsOf({ ...template, manages: true })).not.toContain(field)
        expect(readContent(template, form(typed))).not.toHaveProperty(field)
      }
    }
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

  it('takes every text as long as it is (since 2026-11-29), and a name of 100 characters (since 2026-12-01)', () => {
    const long = {
      ...typed,
      name: 'n'.repeat(100),
      commitment: 'p'.repeat(1_000),
      description: 'd'.repeat(100_000),
      resources: 'r'.repeat(100_000),
    }
    expect(readContent(QUEST, form(long))).toMatchObject({
      name: long.name,
      commitment: long.commitment,
      description: long.description,
      resources: long.resources,
    })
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
    const long = 'q'.repeat(1_000)
    expect(readStep(form({ title: 'Report back', reportQuestion: long }), OTHER)).toMatchObject({
      reportQuestion: long,
    })
  })

  it('wants a title, whole minutes and a link that is one', () => {
    expect(readStep(form({ title: ' ' }), OTHER)).toBeNull()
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
    // Its texts as long as they are (since 2026-11-29).
    const title = 't'.repeat(1_000)
    const body = 'b'.repeat(100_000)
    const actionLabel = 'l'.repeat(300)
    expect(readStep(form({ title, body, actionLabel }), GET_STARTED)).toMatchObject({
      title,
      body,
      actionLabel,
    })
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
  const TEAM = { kind: 'local_group', teamId: null, enrolls: null, template: false } as const
  const PROJECT = { kind: 'collab', teamId: null, enrolls: null, template: false } as const
  const OF_TEAM = { kind: 'collab', teamId: 'a-team', enrolls: null, template: false } as const
  const TEMPLATE = { ...PROJECT, template: true } as const
  const FOR_EVERYONE = {
    kind: 'quest',
    teamId: null,
    enrolls: 'everyone',
    template: false,
  } as const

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
    expect(readSettings(PROJECT, form({ slug: 'flyers', share: 'private' }))).toEqual({
      ...base,
      listed: false,
      recommended: null,
      template: false,
    })
    // "Share with" says "Everyone" (since 2026-11-29).
    expect(
      readSettings(
        PROJECT,
        form({ slug: 'flyers', share: 'listed', recommended: '2', template: 'on' }),
      ),
    ).toEqual({ ...base, listed: true, recommended: 2, template: true })
    // A team's project is never listed: only Template is read.
    expect(
      readSettings(
        OF_TEAM,
        form({ slug: 'flyers', share: 'listed', recommended: '2', template: 'on' }),
      ),
    ).toEqual({ ...base, template: true })
    for (const recommended of ['0', '-1', '1.5', 'first', '100']) {
      expect(readSettings(PROJECT, form({ slug: 'flyers', recommended }))).toBeNull()
    }
  })

  it('reads the box "Listed for everyone" of a form opened before "Share with" was there', () => {
    const base = { slug: 'flyers', hidden: false, recommended: null, template: false }
    expect(readSettings(PROJECT, form({ slug: 'flyers', listed: 'on' }))).toEqual({
      ...base,
      listed: true,
    })
    expect(readSettings(PROJECT, form({ slug: 'flyers' }))).toEqual({ ...base, listed: false })
    // "Share with" stands for it where the form has both.
    expect(readSettings(PROJECT, form({ slug: 'flyers', listed: 'on', share: 'private' }))).toEqual(
      { ...base, listed: false },
    )
  })

  it('reads no listing and no place of a template, which keeps what it had (since 2026-11-29)', () => {
    expect(projectSettingsOf(TEMPLATE)).toBe('template')
    expect(
      readSettings(
        TEMPLATE,
        form({ slug: 'flyers', share: 'private', listed: 'on', recommended: '', template: 'on' }),
      ),
    ).toEqual({ slug: 'flyers', hidden: false, template: true })
    // Unticked, it is a project again: the form of a template has no listing to read.
    expect(readSettings(TEMPLATE, form({ slug: 'flyers' }))).toEqual({
      slug: 'flyers',
      hidden: false,
      template: false,
    })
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
    // As long as it is (since 2026-11-29).
    const long = 'x'.repeat(1_000)
    expect(readSettings(PROJECT, form({ slug: 'flyers', templateLine: long }))).toMatchObject({
      templateLine: long,
    })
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
    const sent = form({
      title: ' Book a  room ',
      body: 'A library.\r\n\r\n- [Rooms](https://example.org/rooms)',
      done: 'on',
      result: '\r\nIn the plan:\r\nhttps://example.org/plan\r\n\r\n',
    })
    // "Several people can claim it": a hidden field, then the box, ticked.
    sent.append('several', '')
    sent.append('several', 'on')
    // "Claimed by": a box for each member, of which those ticked are sent, read sorted.
    for (const id of ['priya', 'laura', 'priya']) sent.append('person', id)
    expect(readTask(sent)).toEqual({
      title: 'Book a room',
      body: 'A library.\n\n- [Rooms](https://example.org/rooms)',
      people: ['laura', 'priya'],
      several: true,
      done: true,
      result: 'In the plan:\nhttps://example.org/plan',
    })
    // Given to nobody: unclaimed; the box for several not ticked: one person. A box that is not
    // ticked, or a new task's form without one: not done. Without the result's field (a new
    // task's form, or one opened before it was there) the result stays as it is; with it
    // emptied, there is none.
    expect(readTask(form({ title: 'Book a room', several: '' }))).toEqual({
      title: 'Book a room',
      body: '',
      people: [],
      several: false,
      done: false,
    })
    // Without the field `several`, a form opened before the hub had it (one with "People
    // needed", or before), whose it is stays as it is (since 2026-12-04).
    expect(readTask(form({ title: 'Book a room', needed: '3', person: 'laura' }))).toEqual({
      title: 'Book a room',
      body: '',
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

  it('wants a title, and takes every text, a step and the steps as long and as many as they are', () => {
    expect(readTask(form({ title: ' ', several: '' }))).toBeNull()
    // Since 2026-11-29, Simon's word in the vault's item "keep what was typed when a hub form
    // refuses a save": before, a title and a step had 200 characters at most, a text 20,000,
    // and a task 20 steps.
    const title = 't'.repeat(1_000)
    const body = 'b'.repeat(100_000)
    const result = 'r'.repeat(100_000)
    const step = 's'.repeat(1_000)
    const steps = Array.from({ length: 50 }, (_, n) => (n === 0 ? step : `Step ${n + 1}`)).join(
      '\n',
    )
    expect(readTask(form({ title, body, result, steps }))).toMatchObject({
      title,
      body,
      result,
      steps,
    })
    expect(readTaskSteps(steps).split('\n')).toHaveLength(50)
    expect(readResult(result)).toBe(result)
  })

  it('says why it refuses a form, a line for each field, in the order of the form', () => {
    const why: string[] = []
    expect(
      readTask(form({ title: '', due: 'tomorrow', body: 'b'.repeat(100_000) }), why),
    ).toBeNull()
    expect(why).toEqual(['The title is empty.', 'The due date is no day.'])
    // A form that is sound says nothing.
    const none: string[] = []
    expect(readTask(form({ title: 'Book a room', steps: 'Pick\nOrder' }), none)).not.toBeNull()
    expect(none).toEqual([])
  })
})

describe('readRole (rule 53; since 2026-11-29)', () => {
  it('reads a role’s form: its name, its text, and whose box is ticked', () => {
    const sent = form({
      name: ' Press  officer ',
      description: '\r\n## Reports to\r\n\r\nDiane\r\n',
      several: 'on',
    })
    for (const holder of ['walt', 'diane', 'walt', ' ']) sent.append('holder', holder)
    // Its holders once each, sorted, as the form's mark has them; open to more people.
    expect(readRole(sent)).toEqual({
      name: 'Press officer',
      description: '## Reports to\n\nDiane',
      holders: ['diane', 'walt'],
      several: true,
    })
    // No box ticked: it is open, and only while nobody holds it.
    expect(readRole(form({ name: 'Press officer' }))).toEqual({
      name: 'Press officer',
      description: '',
      holders: [],
      several: false,
    })
  })

  it('tells from its mark whether its holders were changed', () => {
    const sent = form({
      name: 'Press officer',
      'was.holders': mark('diane,walt'),
      'was.several': mark(false),
    })
    for (const holder of ['walt', 'diane']) sent.append('holder', holder)
    expect(changed(readRole(sent)!, sent)).toEqual({ name: 'Press officer', description: '' })
    sent.append('holder', 'caleb')
    expect(changed(readRole(sent)!, sent)).toMatchObject({ holders: ['caleb', 'diane', 'walt'] })
  })

  it('refuses one without a name, or with one longer than 100 characters, saying so', () => {
    const why: string[] = []
    expect(readRole(form({ name: ' ', description: 'Answers reporters.' }), why)).toBeNull()
    expect(why).toEqual(['The name is empty.'])
    const long: string[] = []
    expect(readRole(form({ name: 'n'.repeat(101), description: '' }), long)).toBeNull()
    expect(long).toEqual(['The name is longer than 100 characters.'])
    expect(readRole(form({ name: 'n'.repeat(100), description: '' }))).not.toBeNull()
  })

  it('starts a new role’s text with the four things a role says, a heading each', () => {
    expect(NEW_ROLE_TEXT.split(/\n+/)).toEqual([
      '## About the role',
      '## Reports to',
      '## Accountabilities and objectives',
      '## Resources and people to know',
    ])
  })
})

describe('why a form of Manage is refused', () => {
  it('names each field of a group’s content, and of a step, in plain words', () => {
    const content: string[] = []
    const sent = form({ name: '', zip: '4806', description: 'd'.repeat(100_000) })
    expect(readContent(LOCAL_GROUP, sent, fieldsOf(LOCAL_GROUP), content)).toBeNull()
    expect(content).toEqual(['The name is empty.', 'A ZIP code has five digits.'])
    const named: string[] = []
    const long = form({ name: '🎈'.repeat(101), zip: '48104' })
    expect(readContent(LOCAL_GROUP, long, fieldsOf(LOCAL_GROUP), named)).toBeNull()
    expect(named).toEqual(['The name is longer than 100 characters.'])
    const step: string[] = []
    const fields = form({
      title: 'Town hall',
      isEvent: 'on',
      day: '2026-13-01',
      actionUrl: '/resources#templates',
      recordingUrl: 'ftp://example.com',
      minutes: '0',
    })
    expect(readStep(fields, false, step)).toBeNull()
    expect(step).toEqual([
      'The day of the event is no day.',
      'The link to RSVP starts with https:// for a page of the web, or with / for a page of the hub, such as /teams, without # or a dot.',
      'The link to its recording starts with https://.',
      'The minutes are a whole number from 1 to 10,000.',
    ])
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
    // It counts for nothing but a project. A local group and a local circle are joined
    // with one click (since 2026-11-28).
    for (const open of [true, false]) {
      expect(added('local_community', open).byApplication).toBe(false)
      expect(added('local_group', open).byApplication).toBe(false)
      expect(added('national_team', open).byApplication).toBe(true)
      expect(added('vacancy', open).byApplication).toBe(true)
    }
  })

  it('adds, by the form that adds a team, a national team or a local group', () => {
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
  })
})
