import { describe, expect, it } from 'vitest'
import { FEEDBACK_MAX, readFeedback } from './feedback'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

describe('readFeedback', () => {
  it('takes the text and the page it was sent from', () => {
    expect(
      readFeedback(
        form({ text: ' The map is wrong.\r\n\r\n\r\nThanks ', page: '/s/getting-started' }),
      ),
    ).toEqual({
      text: 'The map is wrong.\n\nThanks',
      page: '/s/getting-started',
    })
  })

  it('refuses an empty text and one that is too long', () => {
    expect(readFeedback(form({ text: '   ', page: '/' }))).toBeNull()
    expect(readFeedback(form({ text: 'x'.repeat(FEEDBACK_MAX + 1), page: '/' }))).toBeNull()
    expect(readFeedback(form({ text: 'x'.repeat(FEEDBACK_MAX), page: '/' }))).not.toBeNull()
  })

  it('stores anything but a path of the hub as the main page', () => {
    for (const page of [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      'g/x',
      '/a b',
      '/' + 'a'.repeat(300),
    ]) {
      expect(readFeedback(form({ text: 'Hi', page }))?.page).toBe('/')
    }
    expect(readFeedback(form({ text: 'Hi' }))?.page).toBe('/')
    expect(readFeedback(form({ text: 'Hi', page: '/g/iowa-city%20north' }))?.page).toBe(
      '/g/iowa-city%20north',
    )
  })
})
