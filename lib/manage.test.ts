import { describe, expect, it } from 'vitest'
import {
  changed,
  FIELDS,
  isSlug,
  LINE_MAX,
  mark,
  NAME_MAX,
  readContent,
  readKind,
  addedKind,
  readNewSettings,
  readSettings,
  readStep,
  slugOf,
  TEXT_MAX,
  URL_MAX,
} from './manage'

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
  meetingLine: 'Thu Nov 12, 7 pm',
  lumaUrl: ' https://lu.ma/pfp-detroit ',
  description: 'We meet.\r\n\r\n- One\r\n  - Inside',
  expectations: 'Come **once**.',
  questions: ' Where would your  group be? \r\n\r\n\r\nA public profile (optional)\r\n',
  instructions: 'Say hi.',
  resources: '- [Notes](https://example.com/notes)',
  firstDay: '2026-12-03',
  lastDay: '2027-01-14',
  applyBy: '',
  // What no form of Manage holds.
  slug: 'taken-over',
  kind: 'vacancy',
  leadId: 'somebody',
}

describe('readContent', () => {
  it('reads a local group’s fields: lines as one line, texts as markdown', () => {
    expect(readContent('local_group', form(typed))).toEqual({
      name: 'Detroit area',
      commitment: 'Every other Thursday, 7 pm',
      place: 'Royal Oak, MI',
      zip: '48067',
      meetingLine: 'Thu Nov 12, 7 pm',
      lumaUrl: 'https://lu.ma/pfp-detroit',
      description: 'We meet.\n\n- One\n  - Inside',
      expectations: 'Come **once**.',
      // A question to a line, and no line empty.
      questions: 'Where would your group be?\nA public profile (optional)',
      resources: '- [Notes](https://example.com/notes)',
    })
  })

  it('reads of each kind its own fields and no others', () => {
    const kinds = ['stream', 'open_stream', 'getting_started', 'local_group', 'vacancy'] as const
    for (const kind of kinds) {
      expect(Object.keys(readContent(kind, form(typed))!).sort()).toEqual([...FIELDS[kind]].sort())
    }
    expect(readContent('vacancy', form(typed))).toEqual({
      name: 'Detroit area',
      commitment: 'Every other Thursday, 7 pm',
      place: 'Royal Oak, MI',
      description: 'We meet.\n\n- One\n  - Inside',
      questions: 'Where would your group be?\nA public profile (optional)',
    })
    // Neither takes an application, so neither asks anything.
    for (const kind of ['open_stream', 'getting_started'] as const) {
      expect(FIELDS[kind]).not.toContain('expectations')
      expect(FIELDS[kind]).not.toContain('questions')
    }
  })

  it('empties what is left empty', () => {
    expect(readContent('local_group', form({ name: 'Detroit area', zip: '48067' }))).toEqual({
      name: 'Detroit area',
      commitment: '',
      place: '',
      zip: '48067',
      meetingLine: '',
      lumaUrl: null,
      description: '',
      expectations: '',
      resources: '',
    })
  })

  it('leaves the questions alone for a form that does not hold them, and empties them for one that does', () => {
    // A Manage page that was opened before the hub had the field: no field, no mark.
    const old = form({ name: 'Start a local group', 'was.name': mark('Start a local group') })
    const read = readContent('vacancy', old)!
    expect(read).not.toHaveProperty('questions')
    expect(changed(read, old)).not.toHaveProperty('questions')

    const emptied = form({ name: 'Start a local group', questions: ' \r\n ' })
    expect(readContent('vacancy', emptied)).toMatchObject({ questions: '' })
    expect(changed(readContent('vacancy', emptied)!, emptied)).toMatchObject({ questions: '' })
  })

  it('reads a stream’s days, none for one left empty, and leaves them alone for a form without them', () => {
    const days = { firstDay: '2026-12-03', lastDay: '2027-01-14', applyBy: null }
    for (const kind of ['stream', 'open_stream'] as const) {
      expect(readContent(kind, form(typed))).toMatchObject(days)
    }
    expect(readContent('local_group', form(typed))).not.toHaveProperty('firstDay')
    const old = form({ name: 'Town halls', 'was.name': mark('Town halls') })
    expect(readContent('stream', old)).not.toHaveProperty('firstDay')
    expect(changed(readContent('stream', old)!, old)).not.toHaveProperty('firstDay')
  })

  it('wants days of the calendar, of which the last is not before the first', () => {
    for (const day of ['2026-02-30', 'Dec 3', '2026-12-3']) {
      expect(readContent('stream', form({ ...typed, applyBy: day }))).toBeNull()
    }
    expect(readContent('stream', form({ ...typed, lastDay: '2026-12-02' }))).toBeNull()
    expect(readContent('stream', form({ ...typed, lastDay: '2026-12-03' }))).not.toBeNull()
    // Applications may close after the first day, or before it.
    expect(readContent('stream', form({ ...typed, applyBy: '2026-12-10' }))).not.toBeNull()
    expect(readContent('stream', form({ ...typed, firstDay: '' }))).not.toBeNull()
  })

  it('wants a name, and of a local group its ZIP code', () => {
    expect(readContent('stream', form({ ...typed, name: ' ' }))).toBeNull()
    expect(readContent('stream', form({}))).toBeNull()
    for (const zip of ['', '4806', '48067-1234', 'abcde']) {
      expect(readContent('local_group', form({ ...typed, zip }))).toBeNull()
      // Nothing else has a ZIP code to get wrong.
      expect(readContent('stream', form({ ...typed, zip }))).not.toBeNull()
    }
  })

  it('takes a Luma link that a page may link, and nothing else for one', () => {
    for (const lumaUrl of [
      'lu.ma/pfp-detroit',
      'javascript:alert(1)',
      '/groups',
      'ftp://lu.ma/x',
    ]) {
      expect(readContent('local_group', form({ ...typed, lumaUrl }))).toBeNull()
    }
    const long = `https://lu.ma/${'x'.repeat(URL_MAX)}`
    expect(readContent('local_group', form({ ...typed, lumaUrl: long }))).toBeNull()
  })

  it('reads again what it has read once: a saved form can be saved again', () => {
    // A link is kept as typed: written out for a browser it would be longer than a link may be.
    const lumaUrl = `https://lu.ma/pfp?text=${'a b é '.repeat(70)}`
    const once = readContent('local_group', form({ ...typed, lumaUrl }))!
    expect(once.lumaUrl).toBe(lumaUrl.trim())
    expect(readContent('local_group', form(once as Record<string, string>))).toEqual(once)

    const step = readStep(form({ title: 'Tweet it', minutes: '05', actionUrl: lumaUrl }))!
    expect(readStep(form({ ...step, minutes: String(step.minutes) } as never))).toEqual(step)
  })

  it('takes no more than a field holds', () => {
    const fits = { ...typed, name: 'n'.repeat(NAME_MAX), place: 'p'.repeat(LINE_MAX) }
    expect(
      readContent('stream', form({ ...fits, description: 'd'.repeat(TEXT_MAX) })),
    ).not.toBeNull()
    expect(readContent('stream', form({ ...typed, name: 'n'.repeat(NAME_MAX + 1) }))).toBeNull()
    expect(readContent('stream', form({ ...typed, place: 'p'.repeat(LINE_MAX + 1) }))).toBeNull()
    expect(
      readContent('stream', form({ ...typed, resources: 'r'.repeat(TEXT_MAX + 1) })),
    ).toBeNull()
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
    for (const kind of ['stream', 'local_group', 'vacancy']) {
      expect(readKind(kind)).toBe(kind)
    }
    const others = [
      '',
      'group',
      'open_stream',
      'getting_started',
      'STREAM',
      ['stream'],
      undefined,
      null,
    ]
    for (const kind of others) {
      expect(readKind(kind)).toBeNull()
    }
  })
})

describe('addedKind', () => {
  it('makes a stream with the box ticked one without application, and nothing else', () => {
    expect(addedKind(form({ kind: 'stream' }))).toBe('stream')
    expect(addedKind(form({ kind: 'stream', open: 'on' }))).toBe('open_stream')
    expect(addedKind(form({ kind: 'local_group', open: 'on' }))).toBe('local_group')
    expect(addedKind(form({ kind: 'open_stream' }))).toBeNull()
    expect(addedKind(form({ kind: 'getting_started' }))).toBeNull()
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
    expect(changed(readContent('stream', sent({}))!, sent({}))).toEqual({})
    expect(changed(readContent('stream', sent({ resources: '- A link' }))!, sent({}))).toEqual({
      resources: '- A link',
    })
    const emptied = sent({ description: '', place: 'From home' })
    expect(changed(readContent('stream', emptied)!, emptied)).toEqual({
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
