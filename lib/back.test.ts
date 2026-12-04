import { describe, expect, it } from 'vitest'
import {
  type Asked,
  backName,
  backTarget,
  openerOf,
  readTrail,
  type Trail,
  walk,
  writeTrail,
} from './back'

const NOW = 1_800_000_000_000

/** A request for `path`, from the page `from` of the hub, as a script of the page asks. */
function asked(path: string, from: string | null, more: Partial<Asked> = {}): Asked {
  return {
    method: 'GET',
    path,
    from,
    outside: from === null,
    again: false,
    followsAction: false,
    document: false,
    now: NOW,
    ...more,
  }
}

/** The way back after a list of requests, each from the trail the one before left. */
function after(requests: Asked[], start: Trail = readTrail(undefined)) {
  let trail = start
  let back: string | null = null
  for (const request of requests) ({ trail, back } = walk(trail, request))
  return { trail, back }
}

describe('walk', () => {
  it('leads back to the page one came from, and to none for a page one came to from outside', () => {
    expect(after([asked('/projects', null), asked('/announcement', '/projects')]).back).toBe(
      '/projects',
    )
    const { trail, back } = after([
      asked('/messages', null),
      asked('/projects/movie-night/2', '/messages'),
      asked('/projects/movie-night/2', null),
    ])
    expect(back).toBeNull()
    expect(trail.pages.has('/projects/movie-night/2')).toBe(false)
  })

  it('keeps a page’s way back when only its query changes, and without a Referer from within', () => {
    const { back } = after([
      asked('/projects/movie-night/2', '/messages/c/1'),
      asked('/projects/movie-night/2', '/projects/movie-night/2'),
      asked('/projects/movie-night/2', null, { outside: false }),
    ])
    expect(back).toBe('/messages/c/1')
  })

  it('keeps each page’s own way back when one goes back along it', () => {
    const { back } = after([
      asked('/announcements/3', '/projects'),
      asked('/announcement', '/announcements/3?id=3'),
      asked('/announcements/3', '/announcement?id=3'),
    ])
    expect(back).toBe('/projects')
  })

  it('skips a form that was sent: Next asks for the page it led to, then the browser comes from it', () => {
    const opened = after([asked('/projects', null), asked('/announcement', '/projects')]).trail
    const sent = walk(opened, asked('/announcement', '/announcement', { method: 'POST' }))
    expect(sent.back).toBe('/projects')
    const page = walk(
      sent.trail,
      asked('/announcements/3', '/announcement', { followsAction: true }),
    )
    expect(page.back).toBe('/projects')
    // Next drops that answer's cookie: the browser's next request, from that page, keeps it.
    const { back } = after(
      [asked('/announcements/3', '/announcements/3'), asked('/people/7', '/announcements/3')],
      sent.trail,
    )
    expect(back).toBe('/announcements/3')
    expect(
      after([asked('/announcements/3', '/announcements/3')], sent.trail).trail.pages.get(
        '/announcements/3',
      ),
    ).toBe('/projects')
  })

  it('leaves the page a form leads back to its own way back', () => {
    const opened = after([
      asked('/announcements/3', '/projects'),
      asked('/announcement', '/announcements/3'),
    ]).trail
    const sent = walk(opened, asked('/announcement', '/announcement', { method: 'POST' })).trail
    expect(
      walk(sent, asked('/announcements/3', '/announcement', { followsAction: true })).back,
    ).toBe('/projects')
  })

  it('keeps a form’s way back when it comes back unsaved', () => {
    const opened = after([asked('/me/edit', '/me')]).trail
    const sent = walk(opened, asked('/me/edit', '/me/edit', { method: 'POST' })).trail
    expect(walk(sent, asked('/me/edit', '/me/edit', { followsAction: true })).back).toBe('/me')
    expect(after([asked('/me/edit', '/me/edit'), asked('/resources', '/me/edit')], sent).back).toBe(
      '/me/edit',
    )
  })

  it('without scripts, skips the form the browser asks for the page from right after', () => {
    const opened = after([asked('/me/edit', '/me', { document: true })]).trail
    const sent = walk(opened, asked('/me/edit', '/me/edit', { method: 'POST' })).trail
    const page = asked('/me', '/me/edit', { document: true, now: NOW + 1000 })
    expect(walk(sent, page).back).toBeNull()
    const late = asked('/resources', '/me/edit', { document: true, now: NOW + 60_000 })
    expect(walk(sent, late).back).toBe('/me/edit')
  })

  it('leads back to the page whose action answered in place, without leaving it', () => {
    const opened = after([asked('/messages/c/1', '/projects')]).trail
    const sent = walk(opened, asked('/messages/c/1', '/messages/c/1', { method: 'POST' })).trail
    expect(walk(sent, asked('/projects/movie-night/2', '/messages/c/1')).back).toBe('/messages/c/1')
  })

  it('keeps nothing of signing in or of a direct link', () => {
    const start = after([asked('/projects', null), asked('/announcement', '/projects')]).trail
    for (const path of ['/sign-in', '/sign-in/link', '/join/abc']) {
      for (const method of ['GET', 'POST']) {
        const { trail, back } = walk(start, asked(path, '/announcement', { method }))
        expect(back).toBeNull()
        expect(writeTrail(trail)).toBe(writeTrail(start))
      }
    }
  })

  it('keeps nothing for a fresh render in place', () => {
    const opened = after([asked('/messages/c/1', '/projects')])
    const again = walk(opened.trail, asked('/messages/c/1', '/messages/c/1', { again: true }))
    expect(again.back).toBe('/projects')
    expect(writeTrail(again.trail)).toBe(writeTrail(opened.trail))
  })
})

describe('backTarget', () => {
  it('keeps a page of the hub without what its query reports', () => {
    expect(backTarget('/projects/movie-night/2?discussion=&kept=abc&saved=1')).toBe(
      '/projects/movie-night/2?discussion=',
    )
    expect(backTarget('/messages/c/1?thread=x&back=%2Fmessages%2Fthreads#end')).toBe(
      '/messages/c/1?thread=x&back=%2Fmessages%2Fthreads',
    )
  })

  it('refuses another site, signing in, a direct link and the API', () => {
    for (const address of [
      '//example.org',
      'https://example.org/',
      '/sign-in/link?token=abc',
      '/join/secret',
      '/api/health',
      '/a/../b',
      '/projects?a=<b>',
      null,
    ]) {
      expect(backTarget(address)).toBeNull()
    }
  })
})

describe('the cookie', () => {
  it('holds the latest pages, and reads nothing it did not write', () => {
    const { trail } = after(
      Array.from({ length: 40 }, (_, index) => asked(`/people/${index + 1}`, `/people/${index}`)),
    )
    const read = readTrail(writeTrail(trail))
    expect(read.pages.size).toBe(20)
    expect(read.pages.get('/people/40')).toBe('/people/39')
    expect(readTrail('not a trail').pages.size).toBe(0)
    const forged = Buffer.from(JSON.stringify({ p: [['/a', 'https://example.org']] })).toString(
      'base64url',
    )
    expect(readTrail(forged).pages.size).toBe(0)
  })
})

describe('openerOf', () => {
  it('names the page a form was opened from, also once it came back unsaved', () => {
    const opened = after([asked('/projects', null), asked('/announcement', '/projects')]).trail
    const kept = after([asked('/announcement', '/announcement')], opened).trail
    expect(openerOf('/announcement?id=3', writeTrail(kept))).toBe('/projects')
    expect(openerOf('/me/edit', writeTrail(kept))).toBeNull()
    expect(openerOf('/announcement', undefined)).toBeNull()
  })
})

describe('backName', () => {
  it('names a tab or a list, and anything else "Back"', () => {
    expect(backName('/projects')).toBe('Projects')
    expect(backName('/messages/c/1?thread=x')).toBe('Messages')
    expect(backName('/projects/movie-night')).toBe('Back')
  })
})
