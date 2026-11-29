import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// A form that was not saved, kept for the page it comes back to (lib/kept.ts). `sendBack`
// leads back with `redirect`, to the page that proxy.ts names: both come from Next, which a
// test has no request for.
const asked = vi.hoisted(() => ({ page: '/' }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-hub-asked-for': asked.page }),
}))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`)
  },
}))

const { forgetKept, GONE, keep, keptFor, sendBack } = await import('./kept')

const MAKER = { id: 'maker' }
const OTHER = { id: 'other' }

function form(...fields: [string, string][]): FormData {
  const data = new FormData()
  for (const [name, value] of fields) data.append(name, value)
  return data
}

/** Where `sendBack` led, and what it kept there. */
async function sentBack(...args: Parameters<typeof sendBack>): Promise<string> {
  const led = await sendBack(...args).catch((error: Error) => error.message)
  return String(led).replace(/^redirect /, '')
}

const keptIdIn = (to: string) => new URL(to, 'http://hub').searchParams.get('kept')

beforeEach(() => forgetKept())
afterEach(() => vi.useRealTimers())

describe('keep and keptFor', () => {
  it('give back every field as it was sent, with why nothing was saved', () => {
    const steps = `Book the room\n${'x'.repeat(201)}`
    const id = keep(
      MAKER,
      form(['title', ' A title '], ['steps', steps], ['tags', 'a'], ['tags', 'b'], ['body', '']),
      ['Step 2 has 201 characters; a step can have 200.'],
    )
    const kept = keptFor(MAKER, id)!
    expect(kept.said).toEqual(['Step 2 has 201 characters; a step can have 200.'])
    expect(kept.value('title')).toBe(' A title ')
    expect(kept.value('steps')).toBe(steps)
    expect(kept.value('body')).toBe('')
    expect(kept.values('tags')).toEqual(['a', 'b'])
    // A field the form did not send: a box that was not ticked, say.
    expect(kept.value('done')).toBeUndefined()
  })

  it('keeps none of the fields Next adds to an action, nor a file', () => {
    const data = form(['$ACTION_ID_abc', ''], ['1_$ACTION_KEY', 'k'], ['title', 'T'])
    data.append('upload', new Blob(['x']), 'x.txt')
    const kept = keptFor(MAKER, keep(MAKER, data, []))!
    expect(kept.value('$ACTION_ID_abc')).toBeUndefined()
    expect(kept.value('1_$ACTION_KEY')).toBeUndefined()
    expect(kept.value('upload')).toBeUndefined()
    expect(kept.value('title')).toBe('T')
  })

  it('shows a form to whoever sent it alone, and is read again and again', () => {
    const id = keep(MAKER, form(['title', 'Mine']), ['Why'])
    expect(keptFor(OTHER, id)).toBeNull()
    expect(keptFor(null, id)).toBeNull()
    expect(keptFor(MAKER, id)?.value('title')).toBe('Mine')
    // A reload, or Next rendering the page once more after a deploy: still there.
    expect(keptFor(MAKER, id)?.value('title')).toBe('Mine')
  })

  it('reads what a signed-out visitor typed once: a copied address shows it to nobody', () => {
    const id = keep(null, form(['email', 'someone@example.com']), [])
    expect(keptFor(MAKER, id)).toBeNull()
    expect(keptFor(null, id)?.value('email')).toBe('someone@example.com')
    expect(keptFor(null, id)?.value('email')).toBeUndefined()
  })

  it('says that what was typed is gone after an hour, and for an id it never had', () => {
    vi.useFakeTimers()
    const id = keep(MAKER, form(['title', 'Mine']), ['Why'])
    vi.advanceTimersByTime(59 * 60 * 1000)
    expect(keptFor(MAKER, id)?.value('title')).toBe('Mine')
    vi.advanceTimersByTime(2 * 60 * 1000)
    expect(keptFor(MAKER, id)).toMatchObject({ said: [GONE] })
    expect(keptFor(MAKER, id)?.value('title')).toBeUndefined()
    expect(keptFor(MAKER, crypto.randomUUID())).toMatchObject({ said: [GONE] })
  })

  it('knows no address that is not one of its ids', () => {
    for (const id of [undefined, '', 'x', ['a'], `${crypto.randomUUID()}x`]) {
      expect(keptFor(MAKER, id)).toBeNull()
    }
  })

  it('makes room by forgetting the oldest first', () => {
    // 20 forms of nearly a million characters each fill it; the next pushes out the first.
    const big = form(['body', 'x'.repeat(999_990)])
    const ids = Array.from({ length: 21 }, () => keep(MAKER, big, []))
    expect(keptFor(MAKER, ids[0])).toMatchObject({ said: [GONE] })
    expect(keptFor(MAKER, ids[1])?.value('body')).toHaveLength(999_990)
    expect(keptFor(MAKER, ids[20])?.value('body')).toHaveLength(999_990)
  })
})

describe('sendBack', () => {
  it('leads to the page the form was sent from, without its status lines, with the kept form', async () => {
    asked.page = '/manage/rally-or-protest/task?id=t1&from=page&error=1&kept=old&saved=1'
    const to = await sentBack(MAKER, form(['title', 'T']), ['The title is empty.'])
    expect(to).toMatch(/^\/manage\/rally-or-protest\/task\?id=t1&from=page&kept=[0-9a-f-]{36}$/)
    expect(keptFor(MAKER, keptIdIn(to))).toMatchObject({ said: ['The title is empty.'] })
  })

  it('leads to the page it is told, with its status lines and its place', async () => {
    asked.page = '/manage/comms'
    const to = await sentBack(
      MAKER,
      form(['slug', 'taken']),
      [],
      '/manage/comms?error=address-taken#admin',
    )
    expect(to).toMatch(/^\/manage\/comms\?error=address-taken&kept=[0-9a-f-]{36}#admin$/)
    expect(keptFor(MAKER, keptIdIn(to))?.value('slug')).toBe('taken')
  })
})
