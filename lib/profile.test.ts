import { describe, expect, it } from 'vitest'
import { ABOUT_MAX, NAME_MAX, readOnboarding, readProfile } from './profile'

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

describe('readOnboarding', () => {
  it('reads the answers', () => {
    expect(readOnboarding(form(sound))).toEqual({
      about: 'I care.\n\nA lot.',
      whyAiRisk: 'My kids.',
      wantedWork: 'Social media',
      hours: 'from_2_to_5',
    })
  })

  it('takes no answer to why and what work, nor one of spaces, as none', () => {
    const needed = { about: sound.about, hours: sound.hours }
    expect(readOnboarding(form(needed))).toMatchObject({ whyAiRisk: null, wantedWork: null })
    expect(readOnboarding(form({ ...sound, why: ' \n ', work: '' }))).toMatchObject({
      whyAiRisk: null,
      wantedWork: null,
    })
  })

  it('wants about text and hours, hours from the choice, and no answer too long', () => {
    expect(readOnboarding(form({ ...sound, about: ' \n ' }))).toBeNull()
    expect(readOnboarding(form({ about: 'I care.' }))).toBeNull()
    for (const hours of ['', '2-5', 'constructor', 'OVER_10']) {
      expect(readOnboarding(form({ ...sound, hours }))).toBeNull()
    }
    for (const field of ['about', 'why', 'work']) {
      expect(readOnboarding(form({ ...sound, [field]: 'a'.repeat(ABOUT_MAX) }))).not.toBeNull()
      expect(readOnboarding(form({ ...sound, [field]: 'a'.repeat(ABOUT_MAX + 1) }))).toBeNull()
    }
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

  it('takes away an answer to why or what work that was emptied', () => {
    expect(readProfile(form({ ...sound, why: '', work: '' }))).toMatchObject({
      whyAiRisk: null,
      wantedWork: null,
    })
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
