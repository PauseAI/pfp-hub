// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials).
import { describe, expect, it } from 'vitest'
import { findLink } from './lint'
import { defaultValues, JOIN_URL, TEMPLATES } from './templates'

describe.each(TEMPLATES)('template $id', (template) => {
  it('has unique field keys', () => {
    const keys = template.fields.map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('has defaults that fit their own length limits', () => {
    for (const field of template.fields) {
      if (field.maxLength)
        expect(field.default.length, field.key).toBeLessThanOrEqual(field.maxLength)
    }
  })

  it('has no link in the example text, which the checks would flag', () => {
    for (const field of template.fields.filter((f) => f.key !== 'url')) {
      expect(findLink(field.default), field.key).toBeNull()
    }
  })

  it('gives every field a default value', () => {
    expect(Object.keys(defaultValues(template)).sort()).toEqual(
      template.fields.map((f) => f.key).sort(),
    )
  })
})

describe('template ids', () => {
  it('are unique', () => {
    const ids = TEMPLATES.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('the button', () => {
  it("sends people to the website's signup unless the layout is an event's", () => {
    for (const template of TEMPLATES) {
      const values = defaultValues(template)
      expect(values.url, template.id).toBe(template.id === 'event' ? 'luma.com/pfp' : JOIN_URL)
    }
  })
})
