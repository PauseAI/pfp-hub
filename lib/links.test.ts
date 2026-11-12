import { describe, expect, it } from 'vitest'
import { pageAfterSignIn, withNext } from './links'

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
      '/manage?kind=local_group',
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
