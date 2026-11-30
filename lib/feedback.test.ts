import { describe, expect, it } from 'vitest'
import { kindsFor, readFeedback } from './feedback'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

describe('readFeedback', () => {
  it('takes its kind, the text and the page it was sent from', () => {
    expect(
      readFeedback(
        form({
          kind: 'problem',
          text: ' The map is wrong.\r\n\r\n\r\nThanks ',
          page: '/s/getting-started',
        }),
      ),
    ).toEqual({
      kind: 'problem',
      text: 'The map is wrong.\n\nThanks',
      page: '/s/getting-started',
    })
  })

  it('refuses an empty text, and takes one as long as it is (since 2026-11-29)', () => {
    const of = (text: string) => readFeedback(form({ kind: 'other', text, page: '/' }))
    expect(of('   ')).toBeNull()
    expect(of('x'.repeat(50_000))?.text).toHaveLength(50_000)
  })

  it('refuses it without a kind, or with one the form does not offer (Spec 21.1)', () => {
    expect(readFeedback(form({ text: 'Hi', page: '/' }))).toBeNull()
    for (const kind of ['', 'praise', 'toString', 'Question']) {
      expect(readFeedback(form({ kind, text: 'Hi', page: '/' })), kind).toBeNull()
    }
    for (const kind of ['question', 'problem', 'report', 'other']) {
      expect(readFeedback(form({ kind, text: 'Hi', page: '/' }))?.kind).toBe(kind)
    }
  })

  it('offers "Report someone" to whoever has messaging, and the kinds of before to anybody else (M 31, 34)', () => {
    expect(kindsFor(true)).toEqual([
      ['question', 'Question'],
      ['problem', 'Bug or problem'],
      ['report', 'Report someone'],
      ['other', 'Other feedback'],
    ])
    expect(kindsFor(false).map(([kind]) => kind)).toEqual(['question', 'problem', 'other'])
  })

  it('stores anything but a path of the hub as the main page', () => {
    const at = (page?: string) =>
      readFeedback(form({ kind: 'question', text: 'Hi', ...(page === undefined ? {} : { page }) }))
    for (const page of [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      'g/x',
      '/a b',
      '/' + 'a'.repeat(300),
    ]) {
      expect(at(page)?.page).toBe('/')
    }
    expect(at()?.page).toBe('/')
    expect(at('/g/iowa-city%20north')?.page).toBe('/g/iowa-city%20north')
  })
})
