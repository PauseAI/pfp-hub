import { describe, expect, it } from 'vitest'
import {
  added,
  addedBy,
  changed,
  fieldsOf,
  isSlug,
  LINE_MAX,
  mark,
  NAME_MAX,
  readContent,
  readKind,
  readNewSettings,
  readSettings,
  readStep,
  slugOf,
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
      commitment: 'Every other Thursday, 7 pm',
      place: 'Royal Oak, MI',
      zip: '48067',
      description: 'We meet.\n\n- One\n  - Inside',
      expectations: 'Come **once**.',
      // A question to a line, and no line empty.
      questions: 'Where would your group be?\nA public profile (optional)',
      resources: '- [Notes](https://example.com/notes)',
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
      commitment: 'Every other Thursday, 7 pm',
      place: 'Royal Oak, MI',
      description: 'We meet.\n\n- One\n  - Inside',
      questions: 'Where would your group be?\nA public profile (optional)',
    })
    // What anybody joins takes no application, so it asks nothing.
    for (const group of [OPEN_QUEST, COMMUNITY, added('collab', true)]) {
      expect(fieldsOf(group)).not.toContain('expectations')
      expect(fieldsOf(group)).not.toContain('questions')
    }
    for (const group of [QUEST, LOCAL_GROUP, NATIONAL_TEAM]) {
      expect(fieldsOf(group)).toContain('expectations')
      expect(fieldsOf(group)).toContain('questions')
    }
    // Only a team of one place has a ZIP code; a team keeps resources for its members, a
    // project its instructions too; the days and the meeting line of before v2 are nobody's.
    expect(all.filter((group) => fieldsOf(group).includes('zip'))).toEqual([LOCAL_GROUP, COMMUNITY])
    expect(fieldsOf(NATIONAL_TEAM)).not.toContain('instructions')
    expect(fieldsOf(QUEST)).toContain('instructions')
    for (const group of [...all, VACANCY]) {
      expect(readContent(group, form(typed))).not.toHaveProperty('firstDay')
      expect(readContent(group, form(typed))).not.toHaveProperty('meetingLine')
    }
  })

  it('empties what is left empty', () => {
    expect(readContent(LOCAL_GROUP, form({ name: 'Detroit area', zip: '48067' }))).toEqual({
      name: 'Detroit area',
      commitment: '',
      place: '',
      zip: '48067',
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
    const step = readStep(form({ title: 'Tweet it', minutes: '05', actionUrl }))!
    expect(step.actionUrl).toBe(actionUrl.trim())
    expect(readStep(form({ ...step, minutes: String(step.minutes) } as never))).toEqual(step)
  })

  it('takes no more than a field holds', () => {
    const fits = { ...typed, name: 'n'.repeat(NAME_MAX), place: 'p'.repeat(LINE_MAX) }
    expect(readContent(QUEST, form({ ...fits, description: 'd'.repeat(TEXT_MAX) }))).not.toBeNull()
    expect(readContent(QUEST, form({ ...typed, name: 'n'.repeat(NAME_MAX + 1) }))).toBeNull()
    expect(readContent(QUEST, form({ ...typed, place: 'p'.repeat(LINE_MAX + 1) }))).toBeNull()
    expect(readContent(QUEST, form({ ...typed, resources: 'r'.repeat(TEXT_MAX + 1) }))).toBeNull()
  })
})

describe('readStep', () => {
  it('reads a step: its title, minutes, how-to, link and whether it is an event', () => {
    expect(
      readStep(
        form({
          title: ' Message your  representatives ',
          minutes: '2',
          body: '1. Open the tool.\r\n2. Send.',
          actionUrl: 'https://act.controlai.org',
        }),
      ),
    ).toEqual({
      title: 'Message your representatives',
      minutes: 2,
      body: '1. Open the tool.\n2. Send.',
      actionUrl: 'https://act.controlai.org',
      isEvent: false,
    })
    expect(readStep(form({ title: 'Report back' }))).toEqual({
      title: 'Report back',
      minutes: null,
      body: '',
      actionUrl: null,
      isEvent: false,
    })
    // The box, ticked.
    expect(readStep(form({ title: 'RSVP for the call', isEvent: 'on' }))).toMatchObject({
      isEvent: true,
    })
  })

  it('reads an event’s day, and keeps none for a step that is no event', () => {
    const call = { title: 'RSVP for the call', isEvent: 'on' }
    expect(readStep(form({ ...call, day: '2026-11-23' }))).toMatchObject({ day: '2026-11-23' })
    expect(readStep(form({ ...call, day: '' }))).toMatchObject({ day: null })
    expect(readStep(form({ title: 'Report back', day: '2026-11-23' }))).toMatchObject({
      isEvent: false,
      day: null,
    })
    for (const day of ['2026-02-30', 'Nov 23', '2026-11-23T20:00']) {
      expect(readStep(form({ ...call, day }))).toBeNull()
    }
    // A form opened before steps had days leaves the day as it is.
    expect(readStep(form(call))).not.toHaveProperty('day')
  })

  it('wants a title, whole minutes and a link that is one', () => {
    expect(readStep(form({ title: ' ' }))).toBeNull()
    expect(readStep(form({ title: 't'.repeat(LINE_MAX + 1) }))).toBeNull()
    for (const minutes of ['0', '-5', '1.5', 'ten', '5 min', '100000', '10001', 'Infinity']) {
      expect(readStep(form({ title: 'Report back', minutes }))).toBeNull()
    }
    // What a number field may send for a whole number.
    for (const [minutes, read] of [
      ['10000', 10000],
      ['05', 5],
      ['5.0', 5],
      ['1e3', 1000],
    ] as const) {
      expect(readStep(form({ title: 'Report back', minutes }))).toMatchObject({ minutes: read })
    }
    for (const actionUrl of ['act.controlai.org', 'javascript:alert(1)', 'mailto:a@example.org']) {
      expect(readStep(form({ title: 'Report back', actionUrl }))).toBeNull()
    }
    expect(readStep(form({ title: 'Report back', body: 'b'.repeat(TEXT_MAX + 1) }))).toBeNull()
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
  it('reads the address and the lead’s email address, none for no lead', () => {
    expect(readSettings(form({ slug: 'town-halls', leadEmail: ' Dana@Example.org ' }))).toEqual({
      slug: 'town-halls',
      leadEmail: 'dana@example.org',
      hidden: false,
    })
    expect(readSettings(form({ slug: 'town-halls-2', leadEmail: '' }))).toEqual({
      slug: 'town-halls-2',
      leadEmail: null,
      hidden: false,
    })
    expect(readSettings(form({ slug: 'getting-started' }))).toEqual({
      slug: 'getting-started',
      leadEmail: null,
      hidden: false,
    })
  })

  it('reads the hidden checkbox: ticked is hidden, absent is shown', () => {
    expect(readSettings(form({ slug: 'town-halls', hidden: 'on' }))?.hidden).toBe(true)
    expect(readSettings(form({ slug: 'town-halls' }))?.hidden).toBe(false)
  })

  it('wants an address of lower-case letters, digits and hyphens, and an email address', () => {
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
      expect(readSettings(form({ slug }))).toBeNull()
    }
    expect(readSettings(form({ slug: 'town-halls', leadEmail: 'Dana Whitfield' }))).toBeNull()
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

describe('readKind', () => {
  it('reads one of the three kinds that are offered, and nothing else', () => {
    for (const kind of ['quest', 'local_group', 'vacancy']) {
      expect(readKind(kind)).toBe(kind)
    }
    const others = ['', 'group', 'stream', 'collab', 'QUEST', ['quest'], undefined, null]
    for (const kind of others) {
      expect(readKind(kind)).toBeNull()
    }
  })
})

describe('added', () => {
  it('says how a new one of a kind is joined: a project as its form says, a team by its kind', () => {
    expect(added('quest', false)).toEqual({ kind: 'quest', byApplication: true, enrolls: null })
    expect(added('quest', true)).toEqual({ kind: 'quest', byApplication: false, enrolls: null })
    expect(added('collab', true).byApplication).toBe(false)
    // The box counts for nothing but a project.
    for (const open of [true, false]) {
      expect(added('local_community', open).byApplication).toBe(false)
      expect(added('local_group', open).byApplication).toBe(true)
      expect(added('national_team', open).byApplication).toBe(true)
      expect(added('vacancy', open).byApplication).toBe(true)
    }
  })

  it('makes a quest with the box ticked one that anybody joins, and nothing else', () => {
    expect(addedBy(form({ kind: 'quest' }))).toEqual(QUEST)
    expect(addedBy(form({ kind: 'quest', open: 'on' }))).toEqual(OPEN_QUEST)
    expect(addedBy(form({ kind: 'local_group', open: 'on' }))).toEqual(LOCAL_GROUP)
    expect(addedBy(form({ kind: 'stream' }))).toBeNull()
    expect(addedBy(form({ kind: 'collab' }))).toBeNull()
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
    const emptied = sent({ description: '', place: 'From home' })
    expect(changed(readContent(QUEST, emptied)!, emptied)).toEqual({
      description: '',
      place: 'From home',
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
    const settings = { slug: 'town-halls', leadEmail: null }
    expect(changed(settings, form({ slug: 'town-halls' }))).toEqual(settings)
    expect(changed(settings, form({ 'was.slug': 'x', 'was.leadEmail': '' }))).toEqual(settings)
  })
})
