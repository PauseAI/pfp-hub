import { describe, expect, it } from 'vitest'
import { isZip, stateOfZip } from './zip'

describe('isZip', () => {
  it('accepts five digits and nothing else', () => {
    expect(isZip('52240')).toBe(true)
    expect(isZip('00501')).toBe(true)
    for (const not of ['', '5224', '522400', '5224a', '52240-1234', ' 52240']) {
      expect(isZip(not)).toBe(false)
    }
  })
})

describe('stateOfZip', () => {
  it('derives the state from the ZIP', () => {
    expect(stateOfZip('52240')).toBe('IA')
    expect(stateOfZip('10001')).toBe('NY')
    expect(stateOfZip('90210')).toBe('CA')
    expect(stateOfZip('99501')).toBe('AK')
    expect(stateOfZip('20001')).toBe('DC')
    expect(stateOfZip('00901')).toBe('PR')
  })

  it('knows the ZIP codes that lie in another state than their region', () => {
    // Fishers Island, New York, is served from Connecticut.
    expect(stateOfZip('06390')).toBe('NY')
    expect(stateOfZip('06320')).toBe('CT')
  })

  it('has no state for a region the Census lists nothing in', () => {
    expect(stateOfZip('00000')).toBeNull()
    expect(stateOfZip('09012')).toBeNull()
  })
})
