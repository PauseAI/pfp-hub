import { describe, expect, it } from 'vitest'
import { ABOUT_MAX, EVENT_MAX, hasAnswers, NAME_MAX, readAnswers, readProfile } from './profile'

function form(fields: Record<string, string>): FormData {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

const sound = {
  name: ' Jordan  Miller ',
  zip: '48104',
  about: ' I care.\r\n\r\n\r\nA lot. ',
  why: ' My kids. ',
  work: 'Social media',
  hours: 'from_2_to_5',
}

const application = {
  about: ' I care.\r\n\r\n\r\nA lot. ',
  why: ' My kids. ',
  other: ' Phone  calls ',
  experience: 'None.',
  hours: 'from_2_to_5',
  event: 'yes',
  'which-event': ' The march ',
}

/** The application's form, with these interests picked. */
function applicationForm(fields: Record<string, string>, interests = ['writing', 'flyering']) {
  const data = form(fields)
  for (const interest of interests) data.append('interests', interest)
  return data
}

describe('readAnswers', () => {
  it('reads the application, the interests in their own order', () => {
    const answers = readAnswers(applicationForm(application))
    expect(answers).toEqual({
      about: 'I care.\n\nA lot.',
      whyAiRisk: 'My kids.',
      interests: ['flyering', 'writing'],
      wantedWork: 'Phone calls',
      experience: 'None.',
      hours: 'from_2_to_5',
      beenToEvent: true,
      whichEvent: 'The march',
    })
    expect(hasAnswers(answers)).toBe(true)
  })

  it('needs every answer but "Something else" and which event', () => {
    const optional = applicationForm({ ...application, other: '', 'which-event': '' })
    expect(readAnswers(optional)).toMatchObject({ wantedWork: null, whichEvent: null })
    expect(hasAnswers(readAnswers(optional))).toBe(true)
    for (const field of ['about', 'why', 'experience', 'hours', 'event']) {
      const answers = readAnswers(applicationForm({ ...application, [field]: ' ' }))
      expect(hasAnswers(answers), field).toBe(false)
    }
    expect(hasAnswers(readAnswers(applicationForm(application, [])))).toBe(false)
  })

  it('takes no interest the hub has not, no hours outside the choice, no text too long', () => {
    const answers = readAnswers(
      applicationForm({ ...application, hours: 'constructor' }, ['toString', 'video', 'video']),
    )
    expect(answers).toMatchObject({ interests: ['video'], hours: null })
    for (const field of ['about', 'why', 'experience', 'other']) {
      const long = applicationForm({ ...application, [field]: 'a'.repeat(ABOUT_MAX + 1) })
      const [taken] = Object.values(
        readAnswers(applicationForm({ ...application, [field]: 'a'.repeat(ABOUT_MAX) })),
      )
      expect(taken).not.toBeNull()
      const read = readAnswers(long)
      expect([read.about, read.whyAiRisk, read.experience, read.wantedWork]).toContain(null)
    }
    const event = readAnswers(
      applicationForm({ ...application, 'which-event': 'a'.repeat(EVENT_MAX + 1) }),
    )
    expect(event.whichEvent).toBeNull()
  })

  it('keeps which event only of whoever has been to one', () => {
    const no = readAnswers(applicationForm({ ...application, event: 'no' }))
    expect(no).toMatchObject({ beenToEvent: false, whichEvent: null })
    expect(hasAnswers(no)).toBe(true)
  })
})

describe('readProfile', () => {
  it('reads name, ZIP code and the answers', () => {
    expect(readProfile(form(sound))).toEqual({
      name: 'Jordan Miller',
      zip: '48104',
      about: 'I care.\n\nA lot.',
      whyAiRisk: 'My kids.',
      wantedWork: 'Social media',
      hours: 'from_2_to_5',
    })
  })

  it('takes no answer to why or what work away', () => {
    expect(readProfile(form({ ...sound, why: '' }))).toBeNull()
    expect(readProfile(form({ ...sound, work: '' }))).toBeNull()
  })

  it('wants a name and a ZIP code of five digits', () => {
    expect(readProfile(form({ ...sound, name: '  ' }))).toBeNull()
    expect(readProfile(form({ ...sound, name: 'a'.repeat(NAME_MAX + 1) }))).toBeNull()
    for (const zip of ['', '4810', '48104-1234', 'abcde']) {
      expect(readProfile(form({ ...sound, zip }))).toBeNull()
    }
    expect(readProfile(form({ ...sound, hours: 'many' }))).toBeNull()
  })
})
