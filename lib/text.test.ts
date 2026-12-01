import { describe, expect, it } from 'vitest'
import { lines, markdown, NAME_MAX, NAME_TOO_LONG, nameTooLong, oneLine } from './text'

describe('oneLine', () => {
  it('makes one line of sound text of whatever was typed', () => {
    expect(oneLine('  Jordan \t Miller\r\n')).toBe('Jordan Miller')
    expect(oneLine('a\u0000b\u0007c')).toBe('a b c')
    expect(oneLine('broken \ud83d')).toBe('broken \ufffd')
    expect(oneLine(52240)).toBe('52240')
  })

  it('counts anything that is not text as empty', () => {
    for (const not of [null, undefined, {}, ['a'], new Blob(['a'])]) expect(oneLine(not)).toBe('')
  })
})

describe('lines', () => {
  it('keeps the line breaks, at most one empty line in a row', () => {
    expect(lines('  One.  \r\n\r\n\r\n\r\nTwo,\rthree. \n')).toBe('One.\n\nTwo,\nthree.')
  })

  it('lets no control characters or broken code points through', () => {
    expect(lines('a\u0000b\tc\n\u0007d \ud83d')).toBe('a b c\nd \ufffd')
    expect(lines(null)).toBe('')
  })
})

describe('markdown', () => {
  it('keeps a text as it was typed: its lines, their indentation, the spaces that end a line', () => {
    expect(markdown('\r\n \r\n- One  \r\n  - Inside\r\n\t- Deeper\n\n\n1. Two\n \n')).toBe(
      '- One  \n  - Inside\n\t- Deeper\n\n\n1. Two',
    )
    expect(markdown('  Indented from the start')).toBe('  Indented from the start')
  })

  it('lets no control characters or broken code points through, and makes no text longer', () => {
    expect(markdown('a\u0000b\n\u0007c \ud83d')).toBe('a b\n c \ufffd')
    expect(markdown(' \n \t\n')).toBe('')
    expect(markdown(null)).toBe('')
    for (const typed of ['\ta\tb', 'a\r\nb', '\u0000\u0001', 'a\u0000\u0001b', '\ud83d\ud83d']) {
      expect(markdown(typed).length).toBeLessThanOrEqual(typed.length)
    }
  })

  it('gives back unchanged what it has cleaned once', () => {
    for (const typed of ['- One  \n  - Inside', ' a \n\n\n b ', 'a\u0000\tb\r\n']) {
      expect(markdown(markdown(typed))).toBe(markdown(typed))
      expect(lines(lines(typed))).toBe(lines(typed))
      expect(oneLine(oneLine(typed))).toBe(oneLine(typed))
    }
  })
})

// A megabyte is what a form may send (Next's limit on a server action's body). A pattern that
// starts over at every place of a long run needs minutes for it, and the server waits.
describe('a name', () => {
  it('has 100 characters at most, an emoji one of them, and says so in plain words', () => {
    expect(NAME_MAX).toBe(100)
    expect(nameTooLong('n'.repeat(100))).toBe(false)
    expect(nameTooLong('n'.repeat(101))).toBe(true)
    expect(nameTooLong('🎈'.repeat(100))).toBe(false)
    expect(nameTooLong('🎈'.repeat(101))).toBe(true)
    for (const none of ['', null, undefined]) expect(nameTooLong(none)).toBe(false)
    expect(NAME_TOO_LONG).toBe('The name is longer than 100 characters.')
  })

  it('is measured without reading a long one whole', () => {
    const start = performance.now()
    expect(nameTooLong('🎈'.repeat(1_000_000))).toBe(true)
    expect(performance.now() - start).toBeLessThan(50)
  })
})

describe('a very long text', () => {
  const runs = [' ', '\n', '\t', ' \u0001', '\n ', ' \n', '\r']
  it.each([
    ['oneLine', oneLine],
    ['lines', lines],
    ['markdown', markdown],
  ])('is read once by %s, whatever it is made of', (_name, clean) => {
    for (const run of runs) {
      const text = `${run.repeat(1_000_000 / run.length)}x${run.repeat(1000)}`
      const start = performance.now()
      clean(text)
      expect(performance.now() - start).toBeLessThan(2000)
    }
  })
})
