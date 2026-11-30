import { describe, expect, it } from 'vitest'
import { greetingOf, readEmailText, senderOf } from './admin-email'

// An email that an admin writes in the hub (the vault's item `make the hub's acceptance email a
// personal welcome from the admin who accepted`, Spec 2 and 3): whom it is from, its greeting,
// and what its field may hold.

const form = (text: string) => {
  const data = new FormData()
  data.set('text', text)
  return data
}

describe('whom it comes from', () => {
  it('is the admin by first name at the hub’s address, with replies to their own', () => {
    expect(senderOf({ name: 'Matilda Ström', email: 'matilda@example.org' })).toEqual({
      from: 'Matilda from People for a Pause <hello@peopleforapause.org>',
      replyTo: 'matilda@example.org',
    })
  })

  it('is the hub where their name has no plain first name (CLAUDE.md, rule 8)', () => {
    expect(senderOf({ name: 'https://spam.example', email: 'a@example.org' }).from).toBe(
      'People for a Pause <hello@peopleforapause.org>',
    )
  })
})

describe('its greeting', () => {
  it('names whom it is to by their first name, and nobody where that is no plain name', () => {
    expect(greetingOf('jordan miller')).toBe('Hi Jordan,')
    expect(greetingOf('www.spam.example Click')).toBe('Hi,')
    expect(greetingOf('')).toBe('Hi,')
  })
})

describe('what its field may hold', () => {
  it('is plain text with its paragraphs and line breaks', () => {
    const why: string[] = []
    expect(readEmailText(form('  Hi Jordan,\r\n\r\n\r\nWelcome!\r\nRenee  '), why)).toBe(
      'Hi Jordan,\n\nWelcome!\nRenee',
    )
    expect(why).toEqual([])
  })

  it('is never empty', () => {
    const why: string[] = []
    expect(readEmailText(form(' \n \n'), why, true)).toBeNull()
    expect(why).toEqual(['The text is empty.'])
  })

  it('has no slot left in square brackets where it goes to somebody, and says which', () => {
    const one: string[] = []
    expect(readEmailText(form('Hi,\n\nI’m Renee, [your role].'), one, true)).toBeNull()
    expect(one).toEqual(['A slot is left to fill in or delete: [your role].'])
    const many: string[] = []
    const slots = '[a] [b] [a] [c] [d] [e]'
    expect(readEmailText(form(slots), many, true)).toBeNull()
    expect(many).toEqual(['Slots are left to fill in or delete: [a], [b], [c] and 2 more.'])
    const long: string[] = []
    readEmailText(form(`[${'x'.repeat(100)}]`), long, true)
    expect(long).toEqual([`A slot is left to fill in or delete: [${'x'.repeat(57)}…].`])
  })

  it('keeps its slots where it is an admin’s own text, and what only looks like one anywhere', () => {
    const why: string[] = []
    expect(readEmailText(form('I’m Renee, [your role].'), why)).toBe('I’m Renee, [your role].')
    // A bracket that opens and none that closes on the same line is no slot.
    expect(readEmailText(form('Brackets [like\nthis] and ] and [.'), why, true)).not.toBeNull()
    expect(why).toEqual([])
  })

  it('is read once however long it is', () => {
    for (const run of ['[', '[a', '[\n', '[]', 'a]']) {
      const text = `${run.repeat(1_000_000 / run.length)}x`
      const start = performance.now()
      readEmailText(form(text), [], true)
      expect(performance.now() - start).toBeLessThan(2000)
    }
  })
})
