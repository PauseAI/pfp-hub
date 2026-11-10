import { describe, expect, it } from 'vitest'
import { lines, oneLine } from './text'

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
