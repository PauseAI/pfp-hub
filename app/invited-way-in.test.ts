import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/data/prisma'
import { findSignInLink } from '@/data/sign-in-links'
import { auth } from '@/lib/auth'
import { createSignInUrl, deliverSignInLink, LINK_LIFETIME } from '@/lib/sign-in'
import { createGroup, createPerson } from '@/test/factories'
import { outbox } from '@/test/outbox'

// The way in of an account that carries a direct link's invitation (rule 25; the vault's item
// `let whoever has a prepared hub account in when they sign up with its address`), page by
// page: the landing of the link that is mailed to it, the direct link's page that it leads on
// to (`?then=profile`), the volunteer agreement and the profile's form; and the way to the
// account's deletion, which lets nobody in. The pages and actions run here as a request would
// run them: for the browser whose session `browser.cookie` holds, which asks for
// `browser.page`, as proxy.ts names it; Next's redirect is caught. No page is rendered: a test
// reads what the page itself wrote (`read`).

const browser = vi.hoisted(() => ({ cookie: '', page: '/' }))
vi.mock('next/headers', () => ({
  headers: async () =>
    new Headers({
      ...(browser.cookie && { cookie: browser.cookie }),
      'x-hub-asked-for': browser.page,
      'x-forwarded-for': '203.0.113.9',
    }),
  cookies: async () => ({ get: () => undefined, delete: () => {} }),
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`)
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
// What a page or an action leaves for after its response: `afterResponse` runs it.
const later = vi.hoisted(() => [] as (() => unknown)[])
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: (task: () => unknown) => {
    later.push(task)
  },
}))

const { default: SignInPage } = await import('@/app/sign-in/page')
const { default: SignInLinkPage } = await import('@/app/sign-in/link/page')
const { default: DirectLinkPage } = await import('@/app/join/[token]/page')
const { default: AgreementPage } = await import('@/app/agreement/page')
const { default: EditProfilePage } = await import('@/app/me/edit/page')
const { default: DeleteAccountPage } = await import('@/app/me/delete/page')
const { LinkRequestForm, SignInFrame, SubmitButton } = await import('@/app/sign-in/frame')
const { ApplicationForm } = await import('@/components/way-in')
const { redeemLink, requestLink } = await import('@/app/sign-in/actions')
const { joinByDirectLink } = await import('@/app/join/actions')
const { applyByLink } = await import('@/app/apply/actions')
const { sign } = await import('@/app/agreement/actions')
const { deleteAccount } = await import('@/app/me/actions')

beforeEach(() => {
  browser.cookie = ''
  browser.page = '/'
  later.length = 0
})

type PageElement = ReactElement<Record<string, unknown>>

// What these pages are built from that is a plain function of what it is handed: `pieces`
// reads through it. Any other component (the frame, a card) draws with data of its own.
const PLAIN: readonly unknown[] = [SignInFrame, LinkRequestForm, SubmitButton, ApplicationForm]

/** What a page returned, piece by piece, in its order: its elements and its words. */
function* pieces(node: ReactNode): Generator<PageElement | string> {
  if (typeof node === 'string' || typeof node === 'number') yield String(node)
  else if (Array.isArray(node)) for (const one of node) yield* pieces(one)
  else if (isValidElement<Record<string, unknown>>(node)) {
    yield node
    const drawn = PLAIN.includes(node.type)
      ? (node.type as (props: Record<string, unknown>) => ReactNode)(node.props)
      : (node.props.children as ReactNode)
    yield* pieces(drawn)
  }
}

/**
 * What a test asks of a page: its title, its words, where its links lead, its forms' actions
 * with the hidden fields they send, and what it marks for the smoke test (`data-testid`).
 */
function read(page: ReactNode) {
  const all = [...pieces(page)]
  const elements = all.filter((piece) => typeof piece !== 'string')
  const strings = (of: (props: Record<string, unknown>) => unknown) =>
    elements.map(({ props }) => of(props)).filter((value) => typeof value === 'string')
  const hidden = elements.filter(({ type, props }) => type === 'input' && props.type === 'hidden')
  return {
    title: strings((props) => props.title)[0],
    words: all.filter((piece) => typeof piece === 'string').join(''),
    links: strings((props) => props.href),
    actions: elements
      .map(({ props }) => props.action)
      .filter((action) => action instanceof Function),
    fields: Object.fromEntries(hidden.map(({ props }) => [props.name, props.value])),
    marks: [...new Set(strings((props) => props['data-testid'] ?? props.testId))],
  }
}

/** Where a caught redirect leads; anything else that was thrown is thrown on. */
function ledTo(error: unknown): string {
  const to = error instanceof Error ? /^redirect (.+)$/.exec(error.message)?.[1] : undefined
  if (to === undefined) throw error
  return to
}

/** Runs what was left for after the response, as the server does once it has answered. */
async function afterResponse(): Promise<void> {
  for (const task of later.splice(0)) await task()
}

type Query = Promise<Record<string, string>>
const NONE = Promise.resolve({})
const PAGES: Record<string, (searchParams: Query) => Promise<ReactNode>> = {
  '/sign-in': (searchParams) => SignInPage({ params: NONE, searchParams }),
  '/sign-in/link': (searchParams) => SignInLinkPage({ params: NONE, searchParams }),
  '/agreement': (searchParams) => AgreementPage({ params: NONE, searchParams }),
  '/me/edit': (searchParams) => EditProfilePage({ params: NONE, searchParams }),
  '/me/delete': (searchParams) => DeleteAccountPage({ params: NONE, searchParams }),
}

/** Asks for `address` as this browser does: what its page shows, or the address it leads on to. */
async function open(address: string): Promise<ReturnType<typeof read> | string> {
  const { pathname, search, searchParams } = new URL(address, 'https://hub.test')
  browser.page = pathname + search
  const query = Promise.resolve(Object.fromEntries(searchParams))
  const secret = /^\/join\/([\w-]+)$/.exec(pathname)?.[1]
  try {
    const page = secret
      ? DirectLinkPage({ params: Promise.resolve({ token: secret }), searchParams: query })
      : PAGES[pathname](query)
    return read(await page)
  } catch (error) {
    return ledTo(error)
  } finally {
    await afterResponse()
  }
}

/** Asks for `address` and goes where it leads, as a browser does: the way, and the page there. */
async function arrive(address: string) {
  const way: string[] = []
  for (let at = address; way.length < 8; way.push(at)) {
    const shown = await open(at)
    if (typeof shown !== 'string') return { way, ...shown }
    at = shown
  }
  throw new Error(`${address} leads round in a circle: ${way.join(' → ')}`)
}

/** Sends a form with these fields to its action, and returns where that leads. */
async function send(
  action: (form: FormData) => Promise<void>,
  fields: Record<string, unknown> = {},
): Promise<string> {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) form.set(name, String(value))
  try {
    await action(form)
  } catch (error) {
    return ledTo(error)
  } finally {
    await afterResponse()
  }
  throw new Error('The action led nowhere.')
}

/**
 * Sign in, on a link's landing, in this browser: the endpoint as the button's action calls it
 * (`redeemLink`), and the cookie of the session it opens, which Better Auth hands to Next on
 * the server (lib/auth.ts, `nextCookies`) and to a test with the answer's headers.
 */
async function signIn(token: string): Promise<void> {
  const { headers } = await auth().api.redeemSignInLink({
    body: { token },
    headers: new Headers(browser.cookie ? { cookie: browser.cookie } : undefined),
    returnHeaders: true,
  })
  const kept = headers.getSetCookie().map((line) => line.split(';')[0])
  if (kept.length > 0) browser.cookie = kept.join('; ')
}

const tokenOf = (url: string) => new URL(url).searchParams.get('token') ?? ''

/** This browser, signed in as `person` by a link that carries no invitation. */
async function signedInAs(person: { id: string }): Promise<void> {
  browser.cookie = ''
  await signIn(tokenOf(await createSignInUrl(person.id, LINK_LIFETIME.signIn)))
}

/** The link of the email that went out last: its address, its token and the page it leads on to. */
function mailedLink() {
  const url = new URL(/https:\/\/hub\.test\/sign-in\/link\?\S+$/m.exec(outbox.at(-1)!.text)![0])
  return {
    address: url.pathname + url.search,
    token: url.searchParams.get('token')!,
    next: url.searchParams.get('next'),
  }
}

const LAST_DAY = new Date('2099-01-01')
const LINK_PAGE = '/join/old-form?then=profile'
const AGREEMENT = '/agreement?next=%2Fme%2Fedit'

/** The link of the old volunteer form, and Jane, who answered it: her account carries it. */
async function invited() {
  const link = await prisma.directLink.create({
    data: { token: 'old-form', label: 'Old volunteer form', lastDay: LAST_DAY },
  })
  const jane = await createPerson({
    email: 'jane@example.com',
    name: 'Jane Doe',
    standing: 'signed_up',
    invitation: { connect: { id: link.id } },
  })
  return { link, jane }
}

const now = (person: { id: string }) => prisma.user.findUniqueOrThrow({ where: { id: person.id } })

describe('the link mailed to an account that carries a direct link’s invitation (rule 25)', () => {
  it('leads whoever is signed out through Sign in, the direct link’s page and the volunteer agreement to their profile’s form', async () => {
    const { link, jane } = await invited()
    await deliverSignInLink('jane@example.com')
    const mail = mailedLink()
    expect(mail.next).toBe(LINK_PAGE)

    // Its landing: her address, and Sign in, which takes the direct link's page along.
    const landing = await arrive(mail.address)
    expect(landing).toMatchObject({
      way: [],
      title: 'Sign in',
      actions: [redeemLink],
      fields: { token: mail.token, next: LINK_PAGE },
      marks: ['sign-in'],
    })
    expect(landing.words).toContain('jane@example.com')
    // Opening it changed nothing.
    expect(await now(jane)).toMatchObject({ standing: 'signed_up', emailVerified: false })

    await signIn(mail.token)
    expect(await now(jane)).toMatchObject({ standing: 'trial', directLinkId: link.id })

    // The direct link's page sends her on to her profile's form, not to where the link leads;
    // and that page, as every page of the hub, to the agreement first, which leads back to it.
    const agreement = await arrive(LINK_PAGE)
    expect(agreement).toMatchObject({
      way: ['/me/edit', AGREEMENT],
      title: 'Sign the volunteer agreement',
      actions: [sign],
      fields: { next: '/me/edit' },
    })
    const signed = { ...agreement.fields, signature: 'Jane Doe', agree: 'on', adult: 'on' }
    expect(await send(sign, signed)).toBe('/me/edit')

    const form = await arrive('/me/edit')
    expect(form).toMatchObject({ way: [], title: 'Edit your profile' })
    expect(form.marks).toContain('profile-form')
    // The email's button once more, signed in still: on to the form at once.
    expect((await arrive(mail.address)).way).toEqual([LINK_PAGE, '/me/edit'])
  })

  it('leads whoever is signed in to that account already to the direct link’s page, whose button leads to the form', async () => {
    const { link, jane } = await invited()
    // A session of hers from before the account carried the invitation.
    await signedInAs(jane)
    expect((await now(jane)).standing).toBe('signed_up')
    await deliverSignInLink('jane@example.com')
    const mail = mailedLink()

    // The landing leads on at once and leaves the link as it was; the direct link's page has
    // its button, which takes `then` along.
    const page = await arrive(mail.address)
    expect(page).toMatchObject({
      way: [LINK_PAGE],
      title: 'Join the volunteer hub',
      actions: [joinByDirectLink],
      fields: { token: 'old-form', then: 'profile' },
      marks: ['join', 'join-hub'],
    })
    expect((await findSignInLink(mail.token, LINK_PAGE))?.status).toBe('valid')
    expect((await now(jane)).standing).toBe('signed_up')

    expect(await send(joinByDirectLink, page.fields)).toBe('/me/edit')

    expect(await now(jane)).toMatchObject({ standing: 'trial', directLinkId: link.id })
    expect((await arrive('/me/edit')).way).toEqual([AGREEMENT])
  })

  it('leads to the profile’s form in place of the page the direct link leads to, only where its page is asked for with `then=profile`', async () => {
    const team = await createGroup({ kind: 'national_team', slug: 'comms', byApplication: true })
    await prisma.directLink.create({
      data: { token: 'workshop', label: 'Workshop', lastDay: LAST_DAY, groupId: team.id },
    })

    // In the hub already: the page leads on by being opened.
    await signedInAs(await createPerson({ standing: 'member' }))
    expect(await open('/join/workshop')).toBe('/teams/comms')
    expect(await open('/join/workshop?then=profile')).toBe('/me/edit')
    expect(await open('/join/workshop?then=teams')).toBe('/teams/comms')

    // Outside: the button, which sends `then` only where the page was asked for with it.
    for (const [address, to] of [
      ['/join/workshop', '/teams/comms'],
      ['/join/workshop?then=profile', '/me/edit'],
      ['/join/workshop?then=teams', '/teams/comms'],
    ]) {
      const person = await createPerson({ standing: 'signed_up' })
      await signedInAs(person)
      const page = await arrive(address)
      expect(page, address).toMatchObject({ way: [], actions: [joinByDirectLink] })
      expect(page.fields, address).toEqual(
        to === '/me/edit' ? { token: 'workshop', then: 'profile' } : { token: 'workshop' },
      )
      expect(await send(joinByDirectLink, page.fields), address).toBe(to)
      expect((await now(person)).standing, address).toBe('trial')
    }
  })

  it('signs in whom it was mailed to, and lets in nobody else, where somebody else is signed in', async () => {
    const { link, jane } = await invited()
    const bob = await createPerson({ email: 'bob@example.com', standing: 'signed_up' })
    await signedInAs(bob)
    await deliverSignInLink('jane@example.com')
    const mail = mailedLink()

    // The landing names whom the link signs in.
    const landing = await arrive(mail.address)
    expect(landing).toMatchObject({
      way: [],
      title: 'Sign in',
      actions: [redeemLink],
      fields: { token: mail.token, next: LINK_PAGE },
    })
    expect(landing.words).toContain('jane@example.com')
    expect(landing.words).not.toContain('bob@example.com')

    // Sign in, the action: Jane is signed in and let in, and it leads on to the link's page.
    expect(await send(redeemLink, landing.fields)).toBe(LINK_PAGE)

    expect(await now(jane)).toMatchObject({ standing: 'trial', directLinkId: link.id })
    expect(await prisma.session.count({ where: { userId: jane.id } })).toBe(1)
    expect(await now(bob)).toMatchObject({ standing: 'signed_up', directLinkId: null })
  })

  it('says that the link no longer works where the direct link ended after it was mailed', async () => {
    const { link, jane } = await invited()
    await deliverSignInLink('jane@example.com')
    const mail = mailedLink()
    await prisma.directLink.update({ where: { id: link.id }, data: { endedAt: new Date() } })

    // The landing still has Sign in, which signs her in and no more.
    const landing = await arrive(mail.address)
    expect(landing).toMatchObject({
      way: [],
      title: 'Sign in',
      actions: [redeemLink],
      fields: { token: mail.token, next: LINK_PAGE },
    })
    await signIn(mail.token)

    // The page it leads on to says so, with the way in that is left: the application.
    const ended = await arrive(LINK_PAGE)
    expect(ended).toMatchObject({
      way: [],
      title: 'Join the volunteer hub',
      actions: [],
      links: ['/apply'],
      marks: ['link-ended', 'link-ended-on'],
    })
    expect(ended.words).toContain('This link no longer works.')
    expect(await now(jane)).toMatchObject({
      standing: 'signed_up',
      directLinkId: null,
      emailVerified: true,
    })
  })

  it('is the application where an admin turned them away after it was mailed', async () => {
    const { jane } = await invited()
    await deliverSignInLink('jane@example.com')
    const mail = mailedLink()
    await prisma.request.create({
      data: { kind: 'hub', userId: jane.id, status: 'rejected', decidedAt: new Date() },
    })

    // The landing is the application, whose Apply uses the link up as Sign in does.
    const landing = await arrive(mail.address)
    expect(landing).toMatchObject({
      way: [],
      title: 'Apply to join',
      actions: [applyByLink],
      fields: { token: mail.token },
    })
    expect(landing.marks).toEqual(expect.arrayContaining(['application', 'apply']))
    await signIn(mail.token)

    expect(await now(jane)).toMatchObject({ standing: 'signed_up', directLinkId: null })
    // The page it would have led on to sends her to the application too.
    expect(await open(LINK_PAGE)).toBe('/apply')
  })
})

describe('the way to the deletion of an account that carries a direct link’s invitation', () => {
  it('lets nobody into the hub: the plain sign-in link, which leads to "Delete your account"', async () => {
    const { link, jane } = await invited()

    // "Delete your account", signed out: the sign-in page, which takes that page along.
    const asking = await arrive('/me/delete')
    expect(asking).toMatchObject({
      way: ['/sign-in?next=%2Fme%2Fdelete'],
      title: 'Sign in',
      actions: [requestLink],
      fields: { next: '/me/delete' },
    })
    expect(await send(requestLink, { ...asking.fields, email: 'jane@example.com' })).toBe(
      '/sign-in?sent=1',
    )

    expect(outbox).toMatchObject([
      { to: 'jane@example.com', subject: 'Your sign-in link for People for a Pause' },
    ])
    const mail = mailedLink()
    expect(mail.next).toBe('/me/delete')
    expect(await prisma.signInLink.findMany()).toMatchObject([
      { userId: jane.id, directLinkId: null },
    ])

    // Its landing has her address and Sign in, not the application; Sign in leads to the page.
    const landing = await arrive(mail.address)
    expect(landing).toMatchObject({
      way: [],
      title: 'Sign in',
      actions: [redeemLink],
      fields: { token: mail.token, next: '/me/delete' },
    })
    expect(landing.words).toContain('jane@example.com')
    await signIn(mail.token)

    const deletion = await arrive('/me/delete')
    expect(deletion).toMatchObject({
      way: [],
      title: 'Delete your account',
      actions: [deleteAccount],
    })
    expect(deletion.marks).toContain('delete-confirm')
    // Still outside the hub, where no volunteer saw her, with the invitation as it was.
    expect(await now(jane)).toMatchObject({
      standing: 'signed_up',
      acceptedAt: null,
      directLinkId: null,
      invitationId: link.id,
    })

    expect(await send(deleteAccount)).toBe('/sign-in?deleted=1')
    expect(await prisma.user.count({ where: { id: jane.id } })).toBe(0)
  })
})
