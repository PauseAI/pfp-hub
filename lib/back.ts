// The way back (the vault's item "make the hub's back link return to the previous page"; Simon,
// 2026-12-04): the link above a page's head (components/crumb.tsx) leads to the page one came
// from, not to a page its code names. That page, the page's own parent, stands only where nothing
// better is known: one came from outside the hub (a link in an email, a bookmark), or the browser
// says nothing of where from. proxy.ts keeps the way in the cookie `back`: for each page one opened
// lately, the page one came to it from (its `Referer`), and names a page's in the header
// `x-hub-back` for its render (`walk`). Going back along it keeps each page's own way back; a
// change of the query alone (`?discussion`, `?kept=`) keeps the page's; a form that was sent is
// skipped: the page it led to leads back where the form was opened from, and a form that leads
// back there leaves that page its own way back. Per browser, not per tab, until it closes.

/** The cookie that holds the way back, and the request header in which proxy.ts names a page's. */
export const BACK_COOKIE = 'back'
export const BACK_HEADER = 'x-hub-back'

/**
 * The way back: for each page (its path), the address to go back to, the latest last; and the page
 * a form was sent from (a server action), with when, until the next request shows where it led.
 */
export type Trail = { pages: Map<string, string>; sent: { form: string; at: number } | null }

const MOST_PAGES = 20
const LONGEST = 2000
/** Query parameters that report what just happened (lib/kept.ts, `STATUS`), not where one is. */
const TRANSIENT = [
  'kept',
  'error',
  'saved',
  'sent',
  'taken',
  'emailed',
  'emails',
  'out',
  'deleted',
  'hello',
]
const TRANSIENT_TOO = ['edit', 'done', '_rsc']
/** How soon the browser asks for the page a form led to, without scripts, after sending it. */
const FOLLOW_MS = 5000

// A page's path as the hub writes it (lib/links.ts, `PAGE_PATH`), and a query as a browser or
// URLSearchParams writes one: neither can lead to another site.
const PATH = /^\/$|^(?:\/[A-Za-z0-9_-]+)+$/
const QUERY = /^[A-Za-z0-9_.~%=&+-]*$/

/** The path of an address of the hub: without its query and its fragment. */
export function pathOf(address: string): string {
  return address.split(/[?#]/)[0]
}

/**
 * Where a page may lead back to, of the address one came from: a page of the hub, without what
 * its query reports (`TRANSIENT`), and never one of signing in, of a direct link, whose address
 * is its secret, or below /api. Null for anything else.
 */
export function backTarget(address: string | null | undefined): string | null {
  if (!address || address.length > 400) return null
  const [path, query = ''] = address.split('#')[0].split('?')
  if (!PATH.test(path) || /^\/(?:join\/|sign-in(?:\/|$)|api(?:\/|$))/.test(path)) return null
  if (!QUERY.test(query)) return null
  const params = new URLSearchParams(query)
  for (const name of [...TRANSIENT, ...TRANSIENT_TOO]) params.delete(name)
  const search = params.toString()
  return search ? `${path}?${search}` : path
}

/** The trail a cookie holds; an empty one for none, or one that cannot be read. */
export function readTrail(value: string | undefined): Trail {
  const trail: Trail = { pages: new Map(), sent: null }
  if (!value || value.length > LONGEST * 2) return trail
  try {
    const data: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
    if (typeof data !== 'object' || data === null) return trail
    const { p, s } = data as { p?: unknown; s?: unknown }
    for (const entry of Array.isArray(p) ? p : []) {
      if (!Array.isArray(entry) || typeof entry[0] !== 'string') continue
      const target = backTarget(typeof entry[1] === 'string' ? entry[1] : null)
      if (PATH.test(entry[0]) && target && pathOf(target) !== entry[0]) {
        trail.pages.set(entry[0], target)
      }
    }
    if (
      Array.isArray(s) &&
      typeof s[0] === 'string' &&
      PATH.test(s[0]) &&
      typeof s[1] === 'number'
    ) {
      trail.sent = { form: s[0], at: s[1] }
    }
  } catch {
    // Not one of ours: none.
  }
  return trail
}

/** The cookie's value: the latest pages, as many as fit. */
export function writeTrail(trail: Trail): string {
  let pages = [...trail.pages].slice(-MOST_PAGES)
  const sent = trail.sent && [trail.sent.form, trail.sent.at]
  for (;;) {
    const value = Buffer.from(JSON.stringify(sent ? { p: pages, s: sent } : { p: pages })).toString(
      'base64url',
    )
    if (value.length <= LONGEST || pages.length === 0) return value
    pages = pages.slice(1)
  }
}

/** A request for a page, as proxy.ts reads it. */
export type Asked = {
  method: string
  /** The page asked for: its path. */
  path: string
  /** Where it was asked for from: a page of the hub (`backTarget` of its `Referer`); null: none. */
  from: string | null
  /** Asked for from outside the hub: typed, a bookmark, another site's or an email's link. */
  outside: boolean
  /** A fresh render of the page where it stands (lib/links.ts, `rendersAgain`). */
  again: boolean
  /** Next asks itself for the page a server action led to (proxy.ts tells by its headers). */
  followsAction: boolean
  /** The browser loads the page itself, as without scripts, not a script of the page. */
  document: boolean
  now: number
}

/**
 * The way back after a request, and where the page asked for leads back to (null: its own parent).
 * A form sent (any request but a GET: a server action) is noted; the page it leads to is asked for
 * by Next itself (`followsAction`), whose answer's cookies Next drops, or, without scripts, by the
 * browser right after: either leads back where the form was opened from. The browser's next
 * request after one that Next asked for itself comes from that page, and keeps that.
 */
export function walk(old: Trail, asked: Asked): { trail: Trail; back: string | null } {
  // Signing in and a direct link are no pages to lead back to, nor to keep a way back for.
  if (!backTarget(asked.path)) return { trail: old, back: null }
  const trail: Trail = { pages: new Map(old.pages), sent: old.sent }
  const { path, from, now } = asked
  const fromPath = from && pathOf(from)
  const get = (page: string) => trail.pages.get(page) ?? null
  const set = (page: string, target: string | null) => {
    trail.pages.delete(page)
    if (target && pathOf(target) !== page) trail.pages.set(page, target)
  }
  // Where a page that a form led to leads back: where the form was opened from; where the form
  // leads back to that page itself, the page's own way back.
  const after = (form: string, page: string) => {
    const opener = get(form)
    return opener && pathOf(opener) === page ? get(page) : opener
  }

  if (asked.method !== 'GET' && asked.method !== 'HEAD') {
    trail.sent = { form: path, at: now }
    return { trail, back: get(path) }
  }
  if (asked.followsAction) {
    const back = !fromPath || fromPath === path ? get(path) : after(fromPath, path)
    return { trail: old, back }
  }
  if (asked.again) return { trail, back: get(path) }

  const sent = trail.sent
  trail.sent = null
  if (sent && fromPath === sent.form && path !== sent.form) {
    if (asked.document && now - sent.at <= FOLLOW_MS) {
      set(path, after(sent.form, path))
      return { trail, back: get(path) }
    }
  } else if (sent && fromPath && fromPath !== sent.form) {
    set(fromPath, after(sent.form, fromPath))
  }
  if (!from) {
    if (asked.outside) trail.pages.delete(path)
    return { trail, back: asked.outside ? null : get(path) }
  }
  if (fromPath === path) return { trail, back: get(path) }
  const before = get(fromPath!)
  if (before && pathOf(before) === path) return { trail, back: get(path) }
  set(path, from)
  return { trail, back: from }
}

/**
 * The page a form (its path) was opened from, of the way back in the cookie, for its action to
 * lead back to once it saved: an action reads the cookie as the page does (null: none known).
 */
export function openerOf(form: string, cookie: string | undefined): string | null {
  return readTrail(cookie).pages.get(pathOf(form)) ?? null
}

const NAMES: [RegExp, string][] = [
  [/^\/(?:projects)?$/, 'Projects'],
  [/^\/projects\/browse$/, 'All national projects'],
  [/^\/projects\/past$/, 'Past projects'],
  [/^\/teams$/, 'Teams'],
  [/^\/map(?:\/|$)/, 'Map'],
  [/^\/messages(?:\/|$)/, 'Messages'],
  [/^\/resources$/, 'Resources'],
  [/^\/me$/, 'Your profile'],
  [/^\/feedback$/, 'Feedback'],
  [/^\/applications$/, 'Applications'],
  [/^\/announcements$/, 'Announcements'],
  [/^\/advanced$/, 'Advanced'],
]

/** What the link back says when it leads where one came from: that page's name, or "Back". */
export function backName(target: string): string {
  const path = pathOf(target)
  return NAMES.find(([page]) => page.test(path))?.[1] ?? 'Back'
}
