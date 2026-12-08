import { describe, expect, it } from 'vitest'
import {
  allTasksPath,
  applyPath,
  backTo,
  directLinkPath,
  groupOfPage,
  groupPath,
  isNoted,
  leadsToDeletion,
  pageAfterSignIn,
  rendersAgain,
  roleFormPath,
  rolePath,
  stepFormPath,
  stepPath,
  taskFormPath,
  thenAfterLink,
  threadPath,
  THREADS_PATH,
  withBack,
  withNext,
} from './links'

// Anybody can write a link to the sign-in page with a `next` of their own, and mail it to
// somebody who trusts the hub's address: wherever it is read, `next` is a page of the hub or
// nothing.
describe('the page that signing in leads on to', () => {
  it('is the page that was asked for', () => {
    for (const page of [
      '/groups',
      '/s/town-halls',
      '/s/town-halls/2',
      '/manage/town-halls',
      '/manage/town-halls/step?id=0b0e7c0a-6d0c-4d2e-9a53-2f5d7c1b9e11',
      '/teams/new?kind=local_group',
      '/p/0b0e7c0a-6d0c-4d2e-9a53-2f5d7c1b9e11',
    ]) {
      expect(pageAfterSignIn(page)).toBe(page)
    }
  })

  it('is the main page for whatever a browser could read as another site', () => {
    for (const elsewhere of [
      'https://evil.example/',
      'http://evil.example',
      '//evil.example',
      '//evil.example/s/town-halls',
      '/\\evil.example',
      '\\\\evil.example',
      '/..//evil.example',
      '/./evil.example',
      '/s//evil.example',
      '/%2F/evil.example',
      '/%5Cevil.example',
      '/\t/evil.example',
      '/\n/evil.example',
      '/s/town-halls\n',
      ' /s/town-halls',
      'javascript:alert(1)',
      'data:text/html,x',
      '/s/town-halls@evil.example',
      '/s/town-halls?to=https://evil.example',
      's/town-halls',
      '',
    ]) {
      expect(pageAfterSignIn(elsewhere)).toBe('/')
    }
  })

  it('is no route that acts by being opened, and no sign-in link of somebody else', () => {
    for (const not of [
      '/api/discord/connect?back=/me',
      '/api/discord/connect',
      '/api',
      '/sign-in',
      '/sign-in?next=/groups',
      '/sign-in/link?token=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    ]) {
      expect(pageAfterSignIn(not)).toBe('/')
    }
    // Pages whose addresses only begin like those are pages.
    expect(pageAfterSignIn('/apply/town-halls')).toBe('/apply/town-halls')
    expect(pageAfterSignIn('/applications')).toBe('/applications')
  })

  it('is the main page for what is no text, or too long to be an address of the hub', () => {
    for (const not of [undefined, null, 7, ['/groups'], { next: '/groups' }, new File([], 'x')]) {
      expect(pageAfterSignIn(not)).toBe('/')
    }
    expect(pageAfterSignIn(`/s/${'a'.repeat(200)}`)).toBe('/')
  })
})

describe('an address that carries the page to go on to', () => {
  it('names it in `next`, escaped', () => {
    expect(withNext('/sign-in', '/manage/town-halls')).toBe('/sign-in?next=%2Fmanage%2Ftown-halls')
    expect(withNext('/sign-in/link?token=abc', '/manage/x/step?id=1')).toBe(
      '/sign-in/link?token=abc&next=%2Fmanage%2Fx%2Fstep%3Fid%3D1',
    )
  })

  it('names nothing where that is the main page, or no page of the hub', () => {
    expect(withNext('/sign-in', '/')).toBe('/sign-in')
    expect(withNext('/sign-in', undefined)).toBe('/sign-in')
    expect(withNext('/welcome?error=1', 'https://evil.example/')).toBe('/welcome?error=1')
  })
})

describe('the way back of a page opened from Messages', () => {
  it('names a page of Messages, which it leads back to, read as `next` is', () => {
    const thread = threadPath('a1b2', 'c3d4')
    const task = withBack('/projects/movie-night/2', thread)
    expect(task).toBe('/projects/movie-night/2?back=%2Fmessages%2Fa1b2%3Fthread%3Dc3d4')
    expect(backTo(new URL(task, 'http://hub').searchParams.get('back'))).toBe(thread)
    expect(withBack(thread, THREADS_PATH)).toBe(`${thread}&back=%2Fmessages%2Fthreads`)
    expect(backTo('/messages')).toBe('/messages')
    expect(backTo('/messages/dm/e5f6')).toBe('/messages/dm/e5f6')
  })

  it('names nothing but a page of Messages: no other site, no other page of the hub', () => {
    for (const not of [
      undefined,
      ['/messages', '/messages/threads'],
      'https://evil.example/messages',
      '//evil.example/messages',
      '/\\evil.example',
      '/map',
      '/messagesx',
      '/api/messages/live',
      `/messages/${'a'.repeat(200)}`,
    ]) {
      expect(backTo(not), String(not)).toBeNull()
    }
  })
})

describe('the address of a group’s page', () => {
  it('is below Projects for a project and below Teams for a team, its apply page below it', () => {
    expect(groupPath({ kind: 'quest', slug: 'town-halls' })).toBe('/projects/town-halls')
    expect(groupPath({ kind: 'collab', slug: 'newsletter' })).toBe('/projects/newsletter')
    for (const kind of ['local_community', 'local_group', 'national_team'] as const) {
      expect(groupPath({ kind, slug: 'asheville' })).toBe('/teams/asheville')
      expect(applyPath({ kind, slug: 'asheville' })).toBe('/teams/asheville/apply')
    }
    expect(applyPath({ kind: 'quest', slug: 'town-halls' })).toBe('/projects/town-halls/apply')
  })

  // The vault's project ",get protest project template live on the hub" (since 2026-11-28).
  it('is below Templates for a template, its tasks and their page below it', () => {
    const template = { kind: 'collab', slug: 'rally-or-protest', template: true } as const
    expect(groupPath(template)).toBe('/templates/rally-or-protest')
    expect(stepPath(template, 3)).toBe('/templates/rally-or-protest/3')
    expect(allTasksPath(template)).toBe('/templates/rally-or-protest/tasks')
    expect(groupPath({ kind: 'quest', slug: 'town-halls', template: true })).toBe(
      '/templates/town-halls',
    )
    expect(groupPath({ ...template, template: false })).toBe('/projects/rally-or-protest')
    expect(pageAfterSignIn('/templates/rally-or-protest/3')).toBe('/templates/rally-or-protest/3')
  })

  it('is the application to lead a local group for its vacancy, and the admins’ list for any other', () => {
    const leading = { kind: 'vacancy', slug: 'start-a-local-group' } as const
    expect(groupPath(leading)).toBe('/teams/lead')
    expect(applyPath(leading)).toBe('/teams/lead')
    expect(groupPath({ kind: 'vacancy', slug: 'media-outreach-lead' })).toBe('/applications')
  })
})

// Manage's lines and "Add a step" or "Add a task" open the form there; the same buttons on a
// project's page open a new one's that leads back to that page, and is a page that signing in
// leads on to as much as Manage's.
describe('the address of a step’s or a task’s form', () => {
  const group = { slug: 'town-halls' }
  const id = '0b0e7c0a-6d0c-4d2e-9a53-2f5d7c1b9e11'

  it('names the step or task, or none for a new one', () => {
    expect(stepFormPath(group)).toBe('/manage/town-halls/step')
    expect(stepFormPath(group, id)).toBe(`/manage/town-halls/step?id=${id}`)
    expect(taskFormPath(group)).toBe('/manage/town-halls/task')
    expect(taskFormPath(group, id)).toBe(`/manage/town-halls/task?id=${id}`)
  })

  it('says so where the project’s page opened it', () => {
    expect(stepFormPath(group, undefined, true)).toBe('/manage/town-halls/step?from=page')
    expect(taskFormPath(group, '', true)).toBe('/manage/town-halls/task?from=page')
    expect(taskFormPath(group, id, true)).toBe(`/manage/town-halls/task?id=${id}&from=page`)
    expect(pageAfterSignIn(taskFormPath(group, undefined, true))).toBe(
      '/manage/town-halls/task?from=page',
    )
  })
})

// A team's role (rule 53): its page, below its team's, and its form in Manage, which Edit on
// that page opens too.
describe('the addresses of a team’s role', () => {
  const team = { slug: 'comms' }
  const id = '0b0e7c0a-6d0c-4d2e-9a53-2f5d7c1b9e11'

  it('are its page below its team’s, a page of the hub, and its form in Manage', () => {
    expect(rolePath(team, id)).toBe(`/teams/comms/roles/${id}`)
    expect(pageAfterSignIn(rolePath(team, id))).toBe(rolePath(team, id))
    expect(groupOfPage(rolePath(team, id))).toBe('team')
    expect(roleFormPath(team)).toBe('/manage/comms/role')
    expect(roleFormPath(team, id)).toBe(`/manage/comms/role?id=${id}`)
    expect(roleFormPath(team, id, true)).toBe(`/manage/comms/role?id=${id}&from=page`)
  })
})

// Resources marks a resource that opens a project's page or a team's (app/resources/page.tsx).
describe('whose page of the hub an address is', () => {
  it('is a project’s or a team’s by its address', () => {
    expect(groupOfPage('/projects/meet-with-congress')).toBe('project')
    expect(groupOfPage('/projects/town-halls/2')).toBe('project')
    expect(groupOfPage('/teams/new-york')).toBe('team')
  })

  it('is neither for the lists and the other pages', () => {
    for (const page of [
      '/',
      '/projects',
      '/projects/new',
      '/projects/browse?kind=quest',
      '/projects?kind=quest',
      '/teams/local',
      '/teams/lead',
      '/templates/rally',
      '/resources/comms-strategy',
    ]) {
      expect(groupOfPage(page)).toBeNull()
    }
  })
})

// What somebody opened is kept (data/people.ts, `noteOpened`): so no address that is a secret,
// and nothing that is not a page's path as the hub writes it.
describe('the pages whose opening is noted', () => {
  it('are the pages of the hub, by their path', () => {
    for (const page of [
      '/',
      '/projects',
      '/projects/town-halls/2',
      '/teams/comms/roles/comms-press-officer',
      '/people/0b0e7c0a-6d0c-4d2e-9a53-2f5d7c1b9e11',
      '/apply',
      '/join',
    ]) {
      expect(isNoted(page), page).toBe(true)
    }
  })

  it('are not a direct link’s page, whose address is its secret', () => {
    expect(isNoted(directLinkPath('uLq3mTn0c4Jx7yPz2aBd9eWf'))).toBe(false)
    expect(isNoted('/join/uLq3mTn0c4Jx7yPz2aBd9eWf/more')).toBe(false)
  })

  it('are not a page that renders again where it stands: its own script asks for it', () => {
    const page = '/messages/0b0e7c0a-6d0c-4d2e-9a53-2f5d7c1b9e11'
    const from = (address: string) => `https://hub.test${address}`
    expect(rendersAgain(page, from(page), true)).toBe(true)
    expect(rendersAgain('/map?shade=1', from('/map?shade=1'), true)).toBe(true)
    // A page that is loaded again, and one that a sent form leads back to: the browser asks.
    expect(rendersAgain(page, from(page), false)).toBe(false)
    // A link from another page, and one that changes the query alone.
    expect(rendersAgain(page, from('/messages'), true)).toBe(false)
    expect(rendersAgain(`${page}?thread=1`, from(page), true)).toBe(false)
    expect(rendersAgain('/map?shade=1', from('/map'), true)).toBe(false)
    // Whatever says nothing of where it comes from is read.
    expect(rendersAgain(page, null, true)).toBe(false)
    expect(rendersAgain(page, 'no address', true)).toBe(false)
  })

  it('are nothing of signing in or below /api, and nothing with a query', () => {
    for (const other of [
      '/sign-in',
      '/sign-in/link',
      '/api/discord/connect',
      '/projects?browse=1',
      '/sign-in/link?token=a-secret',
      '',
      'projects',
      '//evil.example',
      '/projects/',
      '/projects/a b',
      '/projects/%2e%2e',
      `/${'a'.repeat(200)}`,
    ]) {
      expect(isNoted(other), other).toBe(false)
    }
  })
})

describe('a direct link’s page that leads on to the profile’s form', () => {
  it('is a page that signing in leads on to, and sends whoever it lets in to the form', () => {
    const page = directLinkPath('uLq3mTn0c4Jx7yPz2aBd9eWf', 'profile')
    expect(page).toBe('/join/uLq3mTn0c4Jx7yPz2aBd9eWf?then=profile')
    expect(pageAfterSignIn(page)).toBe(page)
    expect(thenAfterLink('profile')).toBe('/me/edit')
  })

  it('leads on as the link does for anything else', () => {
    for (const then of [
      undefined,
      '',
      'Profile',
      '/me/edit',
      'https://evil.example',
      ['profile'],
    ]) {
      expect(thenAfterLink(then)).toBeNull()
    }
    expect(directLinkPath('uLq3mTn0c4Jx7yPz2aBd9eWf')).toBe('/join/uLq3mTn0c4Jx7yPz2aBd9eWf')
  })
})

describe('a sign-in link that leads on to the deletion of one’s account', () => {
  it('is one to that page alone, as it stands or with what it says of a failed try', () => {
    for (const next of ['/me/delete', '/me/delete?error=1']) {
      expect(pageAfterSignIn(next)).toBe(next)
      expect(leadsToDeletion(next), next).toBe(true)
    }
    for (const other of [
      undefined,
      '',
      '/',
      '/me',
      '/me/edit',
      '/me/delete/now',
      '/people/delete',
      '/join/me?then=profile',
    ]) {
      expect(leadsToDeletion(other), String(other)).toBe(false)
    }
  })
})
