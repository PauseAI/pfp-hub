import { describe, expect, it } from 'vitest'
import {
  answersNotice,
  hasAnswers,
  hasProfile,
  heardLabels,
  readAnswers,
  readApplication,
  readProfile,
} from './profile'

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
  other: '',
  experience: 'Two years of canvassing.',
  hours: 'from_2_to_5',
  event: 'yes',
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

/** The application's form, with these interests picked, and of how they heard about us these. */
function applicationForm(
  fields: Record<string, string>,
  interests = ['writing', 'flyering'],
  heard = ['friend'],
) {
  const data = form(fields)
  for (const interest of interests) data.append('interests', interest)
  for (const one of heard) data.append('heard', one)
  return data
}

describe('readAnswers', () => {
  it('reads the application, the interests and how they heard about us in their own order', () => {
    const answers = readAnswers(
      applicationForm({ ...application, 'heard-other': ' A  newsletter ' }, undefined, [
        'other',
        'friend',
      ]),
    )
    expect(answers).toEqual({
      about: 'I care.\n\nA lot.',
      whyAiRisk: 'My kids.',
      interests: ['flyering', 'writing'],
      wantedWork: 'Phone calls',
      experience: 'None.',
      hours: 'from_2_to_5',
      beenToEvent: true,
      whichEvent: 'The march',
      heardFrom: ['friend', 'other'],
      heardFromOther: 'A newsletter',
      heardFromSearch: null,
    })
    expect(hasAnswers(answers)).toBe(true)
  })

  it('needs every answer but "Something else", the experience and which event', () => {
    const optional = applicationForm({
      ...application,
      other: '',
      experience: ' ',
      'which-event': '',
    })
    expect(readAnswers(optional)).toMatchObject({
      wantedWork: null,
      experience: null,
      whichEvent: null,
    })
    expect(hasAnswers(readAnswers(optional))).toBe(true)
    for (const field of ['about', 'why', 'hours', 'event']) {
      const answers = readAnswers(applicationForm({ ...application, [field]: ' ' }))
      expect(hasAnswers(answers), field).toBe(false)
    }
    expect(hasAnswers(readAnswers(applicationForm(application, [])))).toBe(false)
  })

  it('takes a profile as complete without the answer on events, which the application needs', () => {
    const answers = readAnswers(applicationForm({ ...application, event: '' }))
    expect(answers).toMatchObject({ beenToEvent: null })
    expect(hasProfile(answers)).toBe(true)
    expect(hasAnswers(answers)).toBe(false)
    for (const field of ['about', 'why', 'hours']) {
      const without = readAnswers(applicationForm({ ...application, [field]: ' ' }))
      expect(hasProfile(without), field).toBe(false)
    }
    expect(hasProfile(readAnswers(applicationForm(application, [])))).toBe(false)
  })

  it('takes no interest the hub has not, no hours outside the choice, and every text whole', () => {
    const answers = readAnswers(
      applicationForm({ ...application, hours: 'constructor' }, ['toString', 'video', 'video']),
    )
    expect(answers).toMatchObject({ interests: ['video'], hours: null })
    // As long as they are (since 2026-11-29: before, one longer than 2,000 characters, or an
    // event's name than 200, was dropped).
    const long = 'a'.repeat(20_000)
    const read = readAnswers(
      applicationForm({
        ...application,
        about: long,
        why: long,
        experience: long,
        other: long,
        'which-event': long,
      }),
    )
    expect(read).toMatchObject({
      about: long,
      whyAiRisk: long,
      experience: long,
      wantedWork: long,
      whichEvent: long,
    })
  })

  it('keeps which event only of whoever has been to one', () => {
    const no = readAnswers(applicationForm({ ...application, event: 'no' }))
    expect(no).toMatchObject({ beenToEvent: false, whichEvent: null })
    expect(hasAnswers(no)).toBe(true)
  })

  it('needs how they heard about us, with "Other" its line, which it keeps only with it', () => {
    const none = readAnswers(applicationForm({ ...application, 'heard-other': 'Reddit' }, [], []))
    expect(none).toMatchObject({ heardFrom: [], heardFromOther: null })
    expect(hasAnswers(readAnswers(applicationForm(application, undefined, [])))).toBe(false)
    const picked = readAnswers(
      applicationForm({ ...application, 'heard-other': ' ' }, undefined, [
        'toString',
        'other',
        'pauseai',
        'pauseai',
      ]),
    )
    expect(picked).toMatchObject({ heardFrom: ['pauseai', 'other'], heardFromOther: null })
    expect(hasAnswers(picked)).toBe(false)
    const where = readAnswers(
      applicationForm({ ...application, 'heard-other': ' Reddit ' }, undefined, ['other']),
    )
    expect(where).toMatchObject({ heardFrom: ['other'], heardFromOther: 'Reddit' })
    expect(hasAnswers(where)).toBe(true)
  })

  it('keeps what they searched for only with "Web search", which needs none', () => {
    const searched = readAnswers(
      applicationForm({ ...application, 'heard-search': ' pause  ai ' }, undefined, ['web_search']),
    )
    expect(searched).toMatchObject({ heardFrom: ['web_search'], heardFromSearch: 'pause ai' })
    expect(hasAnswers(searched)).toBe(true)
    const empty = readAnswers(
      applicationForm({ ...application, 'heard-search': ' ' }, undefined, ['web_search']),
    )
    expect(empty).toMatchObject({ heardFrom: ['web_search'], heardFromSearch: null })
    expect(hasAnswers(empty)).toBe(true)
    const without = readAnswers(applicationForm({ ...application, 'heard-search': 'pause ai' }))
    expect(without).toMatchObject({ heardFrom: ['friend'], heardFromSearch: null })
  })

  it('keeps "I don’t remember" only where nothing else of how they heard about us is', () => {
    const alone = readAnswers(applicationForm(application, undefined, ['dont_remember']))
    expect(alone).toMatchObject({ heardFrom: ['dont_remember'] })
    expect(hasAnswers(alone)).toBe(true)
    const beside = readAnswers(applicationForm(application, undefined, ['dont_remember', 'news']))
    expect(beside).toMatchObject({ heardFrom: ['news'] })
  })
})

describe('heardLabels', () => {
  it('names what was picked in the application’s order, "Other" as what was written below it', () => {
    const heard = (
      heardFrom: string[],
      heardFromOther: string | null = null,
      heardFromSearch: string | null = null,
    ) => heardLabels({ heardFrom, heardFromOther, heardFromSearch })
    expect(heard(['other', 'friend'], 'A forum')).toEqual(['Someone I know', 'A forum'])
    expect(heard(['other'])).toEqual(['Other'])
    expect(heard(['other', 'web_search'], 'A forum', 'pause ai')).toEqual([
      'Web search for “pause ai”',
      'A forum',
    ])
    expect(heard(['web_search'])).toEqual(['Web search'])
    expect(heard(['dont_remember'])).toEqual(['I don’t remember'])
    // A key that is no longer asked shows nowhere.
    expect(heard(['gone', 'pauseai'])).toEqual(['PauseAI'])
    expect(heard([])).toEqual([])
  })
})

describe('answersNotice', () => {
  const answered = readAnswers(applicationForm(application))
  const heard = (heardFrom: string[], heardFromOther: string | null = null) => ({
    ...answered,
    heardFrom,
    heardFromOther,
  })
  const answer = 'Answer each question, and pick at least one thing you’d like to help with.'

  it('names what is missing of how they heard about us where that alone is', () => {
    expect(answersNotice(heard([]), true)).toBe('Pick how you heard about us.')
    expect(answersNotice(heard(['friend', 'other']), true)).toBe('Say where you heard about us.')
    expect(answersNotice(heard(['other'], 'Reddit'), true)).toBe(answer)
  })

  it('asks for every answer where more is missing, and of whoever is not asked how', () => {
    expect(answersNotice({ ...heard([]), interests: [] }, true)).toBe(answer)
    expect(answersNotice({ ...heard([]), beenToEvent: null }, true)).toBe(answer)
    expect(answersNotice({ ...heard([]), interests: [] }, false)).toBe(answer)
    expect(answersNotice(heard([]), false)).toBe(answer)
  })
})

describe('readApplication', () => {
  // The application as whoever is in the hub updates their profile with it (Simon, 2026-12-01).
  it('reads every answer, those on events and how they heard about us among them', () => {
    const sent = applicationForm(
      { ...application, 'heard-other': ' A poster ' },
      ['writing'],
      ['friend', 'other'],
    )
    expect(readApplication(sent)).toEqual(readAnswers(sent))
    expect(readApplication(sent)).toMatchObject({
      interests: ['writing'],
      beenToEvent: true,
      whichEvent: 'The march',
      heardFrom: ['friend', 'other'],
      heardFromOther: 'A poster',
    })
  })

  it('takes "Something else", the experience and which event as empty', () => {
    const sent = applicationForm({ ...application, other: ' ', experience: '', 'which-event': '' })
    expect(readApplication(sent)).toMatchObject({
      wantedWork: null,
      experience: null,
      whichEvent: null,
    })
  })

  it('takes only a whole application, and says what is missing', () => {
    const tags: string[] = []
    expect(readApplication(applicationForm(application, [], []), tags)).toBeNull()
    expect(tags).toEqual([
      'Pick at least one thing you’d like to help with.',
      'Pick how you heard about us.',
    ])
    const where: string[] = []
    expect(readApplication(applicationForm(application, ['writing'], ['other']), where)).toBeNull()
    expect(where).toEqual(['Say where you heard about us.'])
    const missing = {
      about: 'What you tell us about yourself is empty.',
      why: 'Why you care about AI risk is empty.',
      hours: 'How many hours a week is not picked.',
      event: 'Whether you’ve been to one of our events is not picked.',
    }
    for (const [field, said] of Object.entries(missing)) {
      const why: string[] = []
      expect(readApplication(applicationForm({ ...application, [field]: ' ' }), why)).toBeNull()
      expect(why, field).toEqual([said])
    }
  })
})

describe('readProfile', () => {
  it('reads name, ZIP code and the answers, but none on events or how they heard about us', () => {
    expect(readProfile(applicationForm(sound, ['video'], ['friend']))).toEqual({
      name: 'Jordan Miller',
      zip: '48104',
      about: 'I care.\n\nA lot.',
      whyAiRisk: 'My kids.',
      interests: ['video'],
      wantedWork: null,
      experience: 'Two years of canvassing.',
      hours: 'from_2_to_5',
    })
  })

  it('takes no answer away but "Something else" and the experience, and reads no tag as none', () => {
    for (const field of ['about', 'why', 'hours']) {
      expect(readProfile(applicationForm({ ...sound, [field]: ' ' })), field).toBeNull()
    }
    expect(readProfile(applicationForm({ ...sound, experience: ' ' }))).toMatchObject({
      experience: null,
    })
    expect(readProfile(applicationForm(sound, []))).toMatchObject({ interests: [] })
  })

  it('wants a name of 100 characters at most and a ZIP code of five digits', () => {
    expect(readProfile(applicationForm({ ...sound, name: '  ' }))).toBeNull()
    // A name of 100 characters at most (since 2026-12-01; from 2026-11-29 as long as it was).
    const name = 'a'.repeat(100)
    expect(readProfile(applicationForm({ ...sound, name }))).toMatchObject({ name })
    const why: string[] = []
    expect(readProfile(applicationForm({ ...sound, name: `${name}a` }), why)).toBeNull()
    expect(why).toEqual(['The name is longer than 100 characters.'])
    for (const zip of ['', '4810', '48104-1234', 'abcde']) {
      expect(readProfile(applicationForm({ ...sound, zip }))).toBeNull()
    }
    expect(readProfile(applicationForm({ ...sound, hours: 'many' }))).toBeNull()
  })
})
