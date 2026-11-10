import { describe, expect, it } from 'vitest'
import { inboxOf, normalizeEmail } from './email-address'

describe('normalizeEmail', () => {
  it('trims and lower-cases an address', () => {
    expect(normalizeEmail('  Jane.Doe+pfp@Example.COM ')).toBe('jane.doe+pfp@example.com')
    expect(normalizeEmail("o'brien@sub.example.org")).toBe("o'brien@sub.example.org")
    expect(normalizeEmail('j_d-1@ex-ample.co.uk')).toBe('j_d-1@ex-ample.co.uk')
    expect(normalizeEmail('josé@exämple.de')).toBe('josé@exämple.de')
    expect(normalizeEmail('jane@example.xn--p1ai')).toBe('jane@example.xn--p1ai')
  })

  it.each([
    '',
    'jane',
    'jane@',
    '@example.com',
    'jane@example',
    'jane@example.c',
    'jane doe@example.com',
    'jane@example.com, joe@example.com',
    'jane@example.com,joe@example.com',
    'jane@example.com;joe@example.com',
    'jane@joe@example.com',
    'Jane <jane@example.com>',
    '"jane"@example.com',
    'jane@example.com\nbcc: joe@example.com',
    'jane\u0000@example.com',
    'ja​ne@example.com',
    'jane@exa​mple.com',
    '.jane@example.com',
    'jane.@example.com',
    'ja..ne@example.com',
    'jane@example..com',
    'jane@.example.com',
    'jane@-example.com',
    'jane@127.0.0.1',
    'jane@[127.0.0.1]',
    `${'a'.repeat(65)}@example.com`,
    `jane@${'a'.repeat(250)}.com`,
  ])('refuses %j', (value) => {
    expect(normalizeEmail(value)).toBeNull()
  })
})

describe('inboxOf', () => {
  it('drops a +tag, which changes the address but not the inbox', () => {
    expect(inboxOf('jane+pfp@example.com')).toBe('jane@example.com')
    expect(inboxOf('jane+a+b@example.com')).toBe('jane@example.com')
    expect(inboxOf('jane@example.com')).toBe('jane@example.com')
  })
})
