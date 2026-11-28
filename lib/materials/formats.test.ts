import { describe, expect, it } from 'vitest'
import {
  aspectClass,
  BLEED_MM,
  CARD_FORMAT,
  formatDimensionLabel,
  FORMATS,
  getFormat,
  MAX_CANVAS_PIXELS,
  mmToPx,
  renderSize,
  showsQrCodes,
} from './formats'

describe('formats', () => {
  it('has unique ids', () => {
    const ids = FORMATS.map((f) => f.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('falls back to the default format for unknown ids', () => {
    expect(getFormat('nope').id).toBe('ig-square')
  })

  it('uses exact pixel sizes for digital formats', () => {
    expect(renderSize(getFormat('story'))).toEqual({ width: 1080, height: 1920, bleedPx: 0 })
    expect(renderSize(getFormat('luma-cover'))).toEqual({ width: 1080, height: 1080, bleedPx: 0 })
  })

  it('leaves QR codes off social posts unless asked, off the Luma cover always, and on print and slides', () => {
    expect(showsQrCodes(getFormat('ig-square'), false)).toBe(false)
    expect(showsQrCodes(getFormat('ig-square'), true)).toBe(true)
    expect(showsQrCodes(getFormat('luma-cover'), true)).toBe(false)
    expect(showsQrCodes(getFormat('letter'), false)).toBe(true)
    expect(showsQrCodes(getFormat('slide'), false)).toBe(true)
  })

  it('renders US Letter at 300 dpi', () => {
    const size = renderSize(getFormat('letter'))
    expect(size.width).toBe(2550)
    expect(size.height).toBe(3300)
    expect(size.dpi).toBe(300)
    expect(size.bleedPx).toBe(0)
  })

  it('adds ⅛ in of bleed on every edge when asked', () => {
    const trim = renderSize(getFormat('letter'))
    const bleed = renderSize(getFormat('letter'), { bleed: true })
    expect(bleed.bleedPx).toBe(mmToPx(BLEED_MM, 300))
    expect(bleed.bleedPx).toBe(38)
    expect(bleed.width).toBe(mmToPx(215.9 + BLEED_MM * 2, 300))
    expect(bleed.width - trim.width).toBeGreaterThanOrEqual(bleed.bleedPx * 2 - 1)
  })

  it('names print sizes in inches, as US paper is named', () => {
    expect(formatDimensionLabel(getFormat('letter'))).toBe('8.5 × 11 in')
    expect(formatDimensionLabel(getFormat('tabloid'))).toBe('11 × 17 in')
    expect(formatDimensionLabel(CARD_FORMAT)).toBe('3.5 × 2 in')
  })

  it('keeps every print render under the mobile canvas limit', () => {
    for (const format of FORMATS.filter((f) => f.kind === 'print')) {
      for (const bleed of [false, true]) {
        const { width, height } = renderSize(format, { bleed })
        expect(width * height).toBeLessThanOrEqual(MAX_CANVAS_PIXELS)
      }
    }
  })

  it('drops Tabloid below 300 dpi to stay under the limit', () => {
    expect(renderSize(getFormat('tabloid'), { bleed: true }).dpi).toBeLessThan(300)
  })

  it('has US paper alone', () => {
    expect(FORMATS.filter((f) => f.kind === 'print').map((f) => f.id)).toEqual([
      'letter',
      'half-letter',
      'quarter-letter',
      'tabloid',
      'poster',
    ])
  })

  it('prints the 18 × 24 in poster at no less than 150 dpi', () => {
    expect(renderSize(getFormat('poster'), { bleed: true }).dpi).toBeGreaterThanOrEqual(150)
  })
})

describe('aspectClass', () => {
  it('classifies the standard shapes', () => {
    expect(aspectClass(1080, 1080)).toBe('square')
    expect(aspectClass(1080, 1350)).toBe('portrait')
    expect(aspectClass(1080, 1920)).toBe('story')
    expect(aspectClass(1600, 900)).toBe('landscape')
    expect(aspectClass(1500, 500)).toBe('banner')
    expect(aspectClass(2550, 3300)).toBe('portrait')
  })
})
