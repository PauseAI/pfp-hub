import { describe, expect, it } from 'vitest'
import { addressIn, peerOf } from './client-ip'

const peer = (forwarded: string) => peerOf(new Headers({ 'x-forwarded-for': forwarded }))

describe('peerOf', () => {
  it('is the first address Railway forwards', () => {
    expect(peer('203.0.113.7')).toBe('203.0.113.7')
    expect(peer('203.0.113.7, 10.0.0.1')).toBe('203.0.113.7')
    expect(peerOf(new Headers({ 'x-real-ip': '203.0.113.9' }))).toBe('203.0.113.9')
    expect(peerOf(new Headers())).toBe('unknown')
    expect(peer('not an address')).toBe('unknown')
  })

  it('is not whom the caller names as the visitor', () => {
    const headers = new Headers({
      'x-forwarded-for': '198.51.100.1',
      'x-nf-client-connection-ip': '203.0.113.7',
    })

    expect(peerOf(headers)).toBe('198.51.100.1')
  })

  it('counts an IPv6 address by its /48, which one holder can have', () => {
    expect(peer('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1::/48')
    expect(peer('2001:db8:1:2::9')).toBe('2001:db8:1::/48')
    expect(peer('2001:db8:1:ffff::9')).toBe('2001:db8:1::/48')
    expect(peer('2001:0DB8:0001:0002:ffff:ffff:ffff:ffff')).toBe('2001:db8:1::/48')
    expect(peer('[2001:db8:1:2::9]:443')).toBe('2001:db8:1::/48')
    expect(peer('2001:db8:2:2::9')).toBe('2001:db8:2::/48')
    expect(peer('2001:db8::1')).toBe('2001:db8:0::/48')
    expect(peer('::1')).toBe('0:0:0::/48')
    expect(peer('::ffff:203.0.113.7')).toBe('203.0.113.7')
  })
})

describe('addressIn', () => {
  it('reads the first address of a header, with or without a port', () => {
    expect(addressIn('203.0.113.7')).toBe('203.0.113.7')
    expect(addressIn('203.0.113.7:54321')).toBe('203.0.113.7')
    expect(addressIn('203.0.113.7, 198.51.100.9')).toBe('203.0.113.7')
    expect(addressIn('2001:db8:1:2::9')).toBe('2001:db8:1::/48')
  })

  it('reads none where there is none', () => {
    expect(addressIn(null)).toBeNull()
    expect(addressIn('')).toBeNull()
    expect(addressIn('not an address')).toBeNull()
    expect(addressIn('garbage, 203.0.113.7')).toBeNull()
  })
})
