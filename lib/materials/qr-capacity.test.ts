// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials).
import { describe, expect, it } from 'vitest'
import { qrTarget } from './qr'
import { qrShape } from './qrShape'

// The QR tool caps the web address at 200 characters (the QR code generator's input)
// and relies on any such address fitting in a code with the mark.
describe('QR capacity', () => {
  it('fits a 200-character web address with the mark in the middle', () => {
    const url = `example.us/${'a'.repeat(189)}`
    expect(url).toHaveLength(200)
    expect(() => qrShape(qrTarget(url), 1000, true)).not.toThrow()
  })
})
