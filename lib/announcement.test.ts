import { describe, expect, it } from 'vitest'
import { hubToday, readAnnouncement } from './announcement'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

describe('hubToday', () => {
  it('is the day in Pacific time', () => {
    expect(hubToday(new Date('2026-11-15T07:59:00Z'))).toBe('2026-11-14')
    expect(hubToday(new Date('2026-11-15T08:00:00Z'))).toBe('2026-11-15')
  })
})

describe('readAnnouncement', () => {
  const today = '2026-11-11'
  it('takes a text, a link and a last day from today on', () => {
    expect(
      readAnnouncement(
        form({ text: '  March  Saturday ', url: 'https://luma.com/pfp', lastDay: '2026-11-14' }),
        today,
      ),
    ).toEqual({ text: 'March Saturday', url: 'https://luma.com/pfp', lastDay: '2026-11-14' })
    expect(readAnnouncement(form({ text: 'A', url: '', lastDay: today }), today)).toEqual({
      text: 'A',
      url: null,
      lastDay: today,
    })
  })

  it('refuses no text, a link no page may link, and a day that is past or no day', () => {
    const refused: Record<string, string>[] = [
      { text: ' ', lastDay: '2026-11-14' },
      { text: 'x'.repeat(161), lastDay: '2026-11-14' },
      { text: 'A', url: 'javascript:alert(1)', lastDay: '2026-11-14' },
      { text: 'A', lastDay: '2026-11-10' },
      { text: 'A', lastDay: '2026-13-40' },
      { text: 'A', lastDay: 'tomorrow' },
    ]
    for (const fields of refused) {
      expect(readAnnouncement(form(fields), today)).toBeNull()
    }
  })
})
