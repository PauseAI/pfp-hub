// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials).
// Edge cases of the materials tool's smaller modules: unusual input,
// fallbacks and the less common branches their own test files don't reach.
import { describe, expect, it } from 'vitest'
import { FORMATS, formatDimensionLabel, previewStyle } from './formats'
import { panPhoto, zoomPhoto } from './photoTransform'
import { contrastRatio } from './themes'
import { wrapLines, type Measure } from './text'

const measure: Measure = (text, size) => text.length * size * 0.5

describe('photo panning and zooming', () => {
  const square = { w: 500, h: 500 }

  it('only pans along the direction the photo overflows', () => {
    const tall = { w: 500, h: 1000 }
    // A tall photo in a square box can move up and down, not sideways.
    expect(panPhoto(tall, square, { zoom: 1, focalX: 0.5, focalY: 0.5 }, 100, 100)).toEqual({
      zoom: 1,
      focalX: 0.5,
      focalY: 0.3,
    })
  })

  it('centres an axis with nothing to scroll after zooming', () => {
    const wide = { w: 1000, h: 500 }
    const out = zoomPhoto(wide, square, { zoom: 1, focalX: 0.5, focalY: 0.5 }, 1, {
      x: 250,
      y: 250,
    })
    expect(out.focalY).toBe(0.5)
    expect(out.focalX).toBeCloseTo(0.5)
  })
})

describe('format labels', () => {
  const print = FORMATS.find((f) => f.kind === 'print')!
  const shown = FORMATS.find((f) => f.kind === 'digital' && f.shownAtPx)!
  const unshown = FORMATS.find((f) => f.kind === 'digital' && !f.shownAtPx)!

  it('gives print sizes in inches and screen sizes in pixels', () => {
    expect(formatDimensionLabel(print)).toMatch(/^[\d.]+ × [\d.]+ in$/)
    expect(formatDimensionLabel(unshown)).toMatch(/^\d+ × \d+ px$/)
    expect(formatDimensionLabel(shown)).toMatch(/^\d+ × \d+ px · shown ~\d+ px$/)
  })

  it('previews a format at the size the platform shows it, when it says', () => {
    expect(previewStyle(shown)).toEqual({ width: shown.kind === 'digital' ? shown.shownAtPx : 0 })
    expect(previewStyle(unshown)).toBeUndefined()
    expect(previewStyle(print)).toBeUndefined()
  })
})

describe('small fallbacks', () => {
  it("treats a colour it can't read as black", () => {
    expect(contrastRatio('not a colour', '#ffffff')).toBe(21)
  })

  it('keeps blank lines when wrapping', () => {
    expect(wrapLines(measure, 'One\n\nTwo', 10, 1000)).toEqual(['One', '', 'Two'])
  })
})

describe('zooming a photo that fits exactly', () => {
  it('keeps it centred on both axes', () => {
    const square = { w: 500, h: 500 }
    expect(
      zoomPhoto(square, square, { zoom: 1, focalX: 0.2, focalY: 0.8 }, 1, { x: 0, y: 0 }),
    ).toEqual({
      zoom: 1,
      focalX: 0.5,
      focalY: 0.5,
    })
  })
})

describe('contrast of two unreadable colours', () => {
  it('treats both as black', () => {
    expect(contrastRatio('nope', 'also nope')).toBe(1)
  })
})
