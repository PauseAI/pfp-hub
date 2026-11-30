import { describe, expect, it } from 'vitest'
import { zoneIn } from './zone'

describe('the reader’s time zone, as a cookie holds it', () => {
  it('is one the hub words a time in', () => {
    for (const zone of [
      'America/New_York',
      'America/Los_Angeles',
      'Europe/Berlin',
      'UTC',
      'Etc/GMT+5',
    ]) {
      expect(zoneIn(zone)).toBe(zone)
    }
  })

  it('is none where the cookie holds none, or anything else', () => {
    for (const other of [
      undefined,
      '',
      'Mars/Olympus',
      'America/New York',
      'America%2FNew_York',
      '../x',
      'a'.repeat(65),
    ]) {
      expect(zoneIn(other), other).toBeUndefined()
    }
  })
})
