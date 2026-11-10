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
  hours: 'from_2_to_5',
}

describe('readOnboarding', () => {
  it('reads the two answers', () => {
    expect(readOnboarding(form(sound))).toEqual({
      about: 'I care.\n\nA lot.',
      hours: 'from_2_to_5',
    })
  })

  it('wants both, and hours from the choice', () => {
    expect(readOnboarding(form({ ...sound, about: ' \n ' }))).toBeNull()
    expect(readOnboarding(form({ about: 'I care.' }))).toBeNull()
    for (const hours of ['', '2-5', 'constructor', 'OVER_10']) {
      expect(readOnboarding(form({ ...sound, hours }))).toBeNull()
    }
    expect(readOnboarding(form({ ...sound, about: 'a'.repeat(ABOUT_MAX) }))).not.toBeNull()
    expect(readOnboarding(form({ ...sound, about: 'a'.repeat(ABOUT_MAX + 1) }))).toBeNull()
  })
})

describe('readProfile', () => {
  it('reads name, ZIP code, about text and hours', () => {
    expect(readProfile(form(sound))).toEqual({
      name: 'Jordan Miller',
      zip: '48104',
      about: 'I care.\n\nA lot.',
      hours: 'from_2_to_5',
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
