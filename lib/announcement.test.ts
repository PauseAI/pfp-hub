import { describe, expect, it } from 'vitest'
import { readAnnouncement } from './announcement'
import { mark } from './manage'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

describe('readAnnouncement', () => {
  const today = '2026-11-11'
  it('takes a title, instructions, whether it is a task and the bar, and a last day from today on', () => {
    expect(
      readAnnouncement(
        form({
          title: '  Share  our post ',
          body: '\n\nThe post: https://x.com/pfp\n\n',
          isTask: 'on',
          bar: 'on',
          showUntil: '2026-11-14',
        }),
        today,
      ),
    ).toEqual({
      title: 'Share our post',
      body: 'The post: https://x.com/pfp',
      isTask: true,
      bar: true,
      showUntil: '2026-11-14',
    })
    expect(readAnnouncement(form({ title: 'A', body: '', showUntil: today }), today)).toEqual({
      title: 'A',
      body: '',
      isTask: false,
      bar: false,
      showUntil: today,
    })
    expect(readAnnouncement(form({ title: 'A' }), today)).toMatchObject({ showUntil: null })
  })

  it('refuses no title, and a last day that is past or no day', () => {
    // A title as long as it is.
    const long = 'x'.repeat(1_000)
    expect(readAnnouncement(form({ title: long }), today)).toMatchObject({ title: long })
    const refused: [Record<string, string>, string][] = [
      [{ title: ' ' }, 'The title is empty.'],
      [{ title: 'A', showUntil: '2026-11-10' }, 'The last day to show it has passed.'],
      [{ title: 'A', showUntil: '2026-13-40' }, 'The last day to show it is no day.'],
      [{ title: 'A', showUntil: 'tomorrow' }, 'The last day to show it is no day.'],
    ]
    for (const [fields, said] of refused) {
      const why: string[] = []
      expect(readAnnouncement(form(fields), today, why)).toBeNull()
      expect(why).toEqual([said])
    }
  })

  it('keeps a last day that has passed where the form showed it already', () => {
    const shown = { title: 'A', showUntil: '2026-11-10', 'was.showUntil': mark('2026-11-10') }
    expect(readAnnouncement(form(shown), today)).toMatchObject({ showUntil: '2026-11-10' })
    const other = { ...shown, showUntil: '2026-11-09' }
    expect(readAnnouncement(form(other), today)).toBeNull()
  })
})
