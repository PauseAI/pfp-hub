import { describe, expect, it } from 'vitest'
import { firstOf } from './format'
import {
  charactersOf,
  draftKey,
  LONGEST,
  mentionsIn,
  mentionsTyped,
  mentionText,
  partsOf,
  readKey,
  readMessage,
  saysChannel,
  tooLong,
} from './messages'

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

  it('has 40,000 characters at most, an emoji counting one (Spec 14)', () => {
    expect(tooLong('a'.repeat(LONGEST))).toBe(false)
    expect(tooLong('a'.repeat(LONGEST + 1))).toBe(true)
    expect(tooLong('😀'.repeat(LONGEST))).toBe(false)
    expect(tooLong(`${'😀'.repeat(LONGEST)}a`)).toBe(true)
    expect(firstOf('😀😀😀', 2)).toBe('😀😀')
    expect(firstOf('ab', 2)).toBe('ab')
    // What the limit of a day counts of it, as Postgres counts it.
    expect(charactersOf('Popcorn 🍿')).toBe(9)
    expect(charactersOf('😀'.repeat(LONGEST))).toBe(LONGEST)
    // A megabyte is read no further than the limit.
    const started = Date.now()
    expect(tooLong('a '.repeat(500_000))).toBe(true)
    expect(Date.now() - started).toBeLessThan(100)
  })
})

describe('what the box keeps in the browser', () => {
  it('keeps it by the person signed in and the conversation, so that nobody else’s is ever theirs', () => {
    expect(draftKey('laura', '/messages/dm/priya')).toBe(draftKey('laura', '/messages/dm/priya'))
    expect(draftKey('laura', '/messages/dm/priya')).not.toBe(
      draftKey('curtis', '/messages/dm/priya'),
    )
    expect(draftKey('laura', '/messages/a')).not.toBe(draftKey('laura', '/messages/b'))
  })
})

describe('the id the box made for a message', () => {
  it('is the box’s where it is a UUID, and one of its own where it is not', () => {
    const key = crypto.randomUUID()
    expect(readKey(key)).toBe(key)
    expect(readKey(key.toUpperCase())).toBe(key)
    for (const none of ['', 'mine', `${key}x`, null, undefined, {}, new Blob([key])]) {
      const made = readKey(none)
      expect(made).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
      expect(made).not.toBe(readKey(none))
    }
  })
})

const PEOPLE = [
  { id: 'laura', name: 'Laura Whitfield' },
  { id: 'dana-r', name: 'Dana Ruiz' },
  { id: 'dana-b', name: 'Dana Brooks' },
  { id: 'mary', name: 'Mary-Jane O’Brien' },
]

describe('whom a text mentions (Spec 9)', () => {
  it('mentions by @ and a name that only one of them has, the full or the first, whatever the case', () => {
    expect(mentionsIn('@Laura can you?', PEOPLE)).toEqual(['laura'])
    expect(mentionsIn('@laura whitfield, and @Mary-Jane', PEOPLE)).toEqual(['laura', 'mary'])
    expect(mentionsIn('Thanks @Laura!', PEOPLE)).toEqual(['laura'])
    expect(mentionsIn('@Laura’s list', PEOPLE)).toEqual(['laura'])
    expect(mentionsIn('(@Mary-Jane O’Brien)', PEOPLE)).toEqual(['mary'])
  })

  it('tells two of the same first name apart by the full name, or as the box picked one', () => {
    expect(mentionsIn('@Dana can you?', PEOPLE)).toEqual([])
    expect(mentionsIn('@Dana Ruiz can you?', PEOPLE)).toEqual(['dana-r'])
    expect(mentionsIn('@Dana can you?', PEOPLE, ['dana-b'])).toEqual(['dana-b'])
    // A pick counts only where the text still says one of their names.
    expect(mentionsIn('can you?', PEOPLE, ['dana-b'])).toEqual([])
    expect(mentionsIn('@Laura', PEOPLE, ['nobody'])).toEqual(['laura'])
  })

  it('mentions nobody in an address, in a longer word, or of whoever is not among them', () => {
    expect(mentionsIn('laura@example.org', PEOPLE)).toEqual([])
    expect(mentionsIn('@Lauran @Lau @Priya', PEOPLE)).toEqual([])
    expect(mentionsIn('@channel', [{ id: 'c', name: 'Channel Smith' }])).toEqual([])
  })

  it('reads at most so many @ of a long text, and quickly', () => {
    const long = `${'@x '.repeat(300_000)}@Laura`
    const started = Date.now()
    expect(mentionsIn(long, PEOPLE)).toEqual([])
    expect(mentionsIn(`@Laura ${long}`, PEOPLE)).toEqual(['laura'])
    expect(Date.now() - started).toBeLessThan(1000)
  })

  it('knows `@channel` as a word of its own', () => {
    expect(saysChannel('@channel the rally is on')).toBe(true)
    expect(saysChannel('Hi @Channel!')).toBe(true)
    expect(saysChannel('@channels, me@channel.org, channel')).toBe(false)
  })

  it('puts in a picked person’s first name, or their full name where somebody else has that', () => {
    expect(mentionText(PEOPLE[0], PEOPLE)).toBe('Laura')
    expect(mentionText(PEOPLE[1], PEOPLE)).toBe('Dana Ruiz')
  })
  it('shows in the box, while it is typed, what will be a mention once it is sent, as the hub reads it', () => {
    const typed = (text: string, picked: string[] = [], everyone = false) =>
      mentionsTyped(text, PEOPLE, picked, everyone).map(([start, end]) => text.slice(start, end))
    expect(typed('@Laura and @Dana Ruiz, can you?')).toEqual(['@Laura', '@Dana Ruiz'])
    // Two of one name: by the full name, or as the box picked one; and nobody half typed.
    expect(typed('@Dana can you?')).toEqual([])
    expect(typed('@Dana can you?', ['dana-b'])).toEqual(['@Dana'])
    expect(typed('@Lau @Priya laura@example.org')).toEqual([])
    // `@channel` where its writer may say it to everyone, and not in a link.
    expect(typed('@channel the rally is on')).toEqual([])
    expect(typed('@channel the rally is on', [], true)).toEqual(['@channel'])
    expect(typed('https://example.org/@laura @laura', [], true)).toEqual(['@laura'])
  })
})

describe('what a page shows of a message’s text', () => {
  it('shows its links, of http and https, by host and path, without what closes the sentence', () => {
    expect(partsOf('See https://www.example.org/guide/. Thanks', [], false)).toEqual([
      { kind: 'text', text: 'See ' },
      { kind: 'link', text: 'example.org/guide', href: 'https://www.example.org/guide/' },
      { kind: 'text', text: '. Thanks' },
    ])
    expect(partsOf('(https://en.wikipedia.org/wiki/Pause_(AI))', [], false)[1]).toEqual({
      kind: 'link',
      text: 'en.wikipedia.org/wiki/Pause_(AI)',
      href: 'https://en.wikipedia.org/wiki/Pause_(AI)',
    })
    expect(partsOf('https://docs.google.com/document/d/abc/edit', [], false)).toEqual([
      {
        kind: 'link',
        text: 'docs.google.com/…',
        href: 'https://docs.google.com/document/d/abc/edit',
      },
    ])
    expect(partsOf('javascript:alert(1) ftp://x.org', [], false)).toEqual([
      { kind: 'text', text: 'javascript:alert(1) ftp://x.org' },
    ])
    expect(partsOf('[https://x.org/a_(b)], or {https://x.org/c}?', [], false)).toEqual([
      { kind: 'text', text: '[' },
      { kind: 'link', text: 'x.org/a_(b)', href: 'https://x.org/a_(b)' },
      { kind: 'text', text: '], or {' },
      { kind: 'link', text: 'x.org/c', href: 'https://x.org/c' },
      { kind: 'text', text: '}?' },
    ])
  })

  it('reads a long link once, also of brackets that close it: one message holds up no page', () => {
    // Before 2026-11-30 a link that ended in a run of closing brackets took the square of its
    // length: 8,000 of them took a second, and a message of a megabyte would have stopped the
    // server for an hour at every page that showed it.
    const started = Date.now()
    const opened = `https://x.org/${'('.repeat(200_000)}${')'.repeat(200_000)}`
    expect(partsOf(opened, [], false)[0]).toMatchObject({ kind: 'link' })
    const closing = `https://x.org/${')'.repeat(400_000)}x${'.'.repeat(400_000)}`
    expect(partsOf(closing, [], false).at(-1)).toEqual({ kind: 'text', text: '.'.repeat(400_000) })
    expect(Date.now() - started).toBeLessThan(1000)
  })

  it('shows whom it mentions, as it was written, and `@channel` where it said that to everyone', () => {
    expect(
      partsOf('@laura and @Dana Ruiz, @channel', ['Laura Whitfield', 'Dana Ruiz'], true),
    ).toEqual([
      { kind: 'mention', text: '@laura' },
      { kind: 'text', text: ' and ' },
      { kind: 'mention', text: '@Dana Ruiz' },
      { kind: 'text', text: ', ' },
      { kind: 'mention', text: '@channel' },
    ])
    // Whom it does not mention, and `@channel` from somebody who may not say it, are its words.
    expect(partsOf('@Priya @channel', ['Laura Whitfield'], false)).toEqual([
      { kind: 'text', text: '@Priya @channel' },
    ])
    expect(partsOf('Line one\nline two', [], false)).toEqual([
      { kind: 'text', text: 'Line one\nline two' },
    ])
  })
})
