import { afterEach, describe, expect, it } from 'vitest'
import { cronAuthorized } from './backup'

describe('cronAuthorized', () => {
  const saved = process.env.CRON_SECRET
  afterEach(() => {
    process.env.CRON_SECRET = saved
  })

  it('takes only Bearer and the secret', () => {
    process.env.CRON_SECRET = 'right'
    expect(cronAuthorized('Bearer right')).toBe(true)
    expect(cronAuthorized('Bearer wrong')).toBe(false)
    expect(cronAuthorized('right')).toBe(false)
    expect(cronAuthorized(null)).toBe(false)
  })

  it('refuses everything while no secret is set', () => {
    delete process.env.CRON_SECRET
    expect(cronAuthorized('Bearer ')).toBe(false)
    expect(cronAuthorized('Bearer undefined')).toBe(false)
  })
})
