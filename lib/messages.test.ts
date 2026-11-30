import { describe, expect, it } from 'vitest'
import { readMessage } from './messages'

describe('what the box held, as a message', () => {
  it('stays as it was typed: its line breaks, its empty lines and its spaces', () => {
    expect(readMessage('Hello')).toBe('Hello')
    expect(readMessage('One\ntwo\n\n\nthree')).toBe('One\ntwo\n\n\nthree')
    expect(readMessage('a  b\n  indented')).toBe('a  b\n  indented')
    expect(readMessage('One\r\ntwo\rthree')).toBe('One\ntwo\nthree')
    expect(readMessage('Popcorn 🍿 is on me — $40')).toBe('Popcorn 🍿 is on me — $40')
  })

  it('loses what is around it, and what no text holds', () => {
    expect(readMessage('  \n\n Hello \n \n')).toBe('Hello')
    expect(readMessage('a\u0000b\u0007c')).toBe('a b c')
    expect(readMessage('half \ud83c')).toBe('half \ufffd')
  })

  it('is nothing to send where there is no text', () => {
    for (const nothing of ['', '   ', '\n\n', '\t', null, undefined, {}, new Blob(['a file'])]) {
      expect(readMessage(nothing)).toBe('')
    }
  })

  it('reads a long one once', () => {
    const long = `${'a '.repeat(500_000)}end`
    const started = Date.now()
    expect(readMessage(long)).toBe(long)
    expect(Date.now() - started).toBeLessThan(1000)
  })
})
