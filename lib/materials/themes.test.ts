// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CLEAR_PHOTO_WORDMARK, contrastRatio, getTheme, INK, NAVY, RED, THEMES } from './themes'

describe('contrastRatio', () => {
  it('is 21 for black on white and 1 for identical colours', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0)
    expect(contrastRatio(NAVY, NAVY)).toBeCloseTo(1, 5)
  })
})

describe.each(THEMES)('theme $id', (theme) => {
  it('has AA contrast for body text on the background', () => {
    expect(contrastRatio(theme.text, theme.bg)).toBeGreaterThanOrEqual(7)
    expect(contrastRatio(theme.muted, theme.bg)).toBeGreaterThanOrEqual(4.5)
  })

  it('has AA contrast for accent text and the line below the title on the background', () => {
    expect(contrastRatio(theme.accentText, theme.bg)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(theme.subtitle, theme.bg)).toBeGreaterThanOrEqual(4.5)
  })

  it('has AA contrast for text inside the button', () => {
    expect(contrastRatio(theme.onAccent, theme.accent)).toBeGreaterThanOrEqual(4.5)
  })

  it('has a wordmark that reads as large text where it stands: on the band, or the background', () => {
    const ground = theme.band?.fill ?? theme.bg
    expect(contrastRatio(theme.wordmark.first, ground)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(theme.wordmark.second, ground)).toBeGreaterThanOrEqual(3)
  })

  it('has an event date that reads as large text, on the background and over a photo', () => {
    expect(contrastRatio(theme.date, theme.bg)).toBeGreaterThanOrEqual(3)
    expect(contrastRatio(theme.onPhoto?.date ?? theme.date, theme.bg)).toBeGreaterThanOrEqual(3)
  })

  it('has AA contrast on its band, for its text and inside its button', () => {
    if (!theme.band) return
    expect(contrastRatio(theme.band.text, theme.band.fill)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(theme.band.onAccent, theme.band.accent)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('getTheme', () => {
  it('falls back to white, the default', () => {
    expect(getTheme('nope').id).toBe('white')
  })
})

describe('brand colours', () => {
  const css = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8').toLowerCase()

  // The designs take the hub's colours (app/globals.css, its light mode), so they must not drift apart.
  it.each([
    ['--color-blue', NAVY],
    ['--color-red', RED],
    ['--color-ink', INK],
  ])('%s is the hub’s', (name, value) => {
    expect(css).toContain(`${name}: ${value.toLowerCase()};`)
  })

  it('is the red button on every style', () => {
    for (const theme of THEMES) expect(theme.accent).toBe(RED)
  })

  it('has a light wordmark for an untinted photo', () => {
    expect(contrastRatio(CLEAR_PHOTO_WORDMARK.first, '#000000')).toBeGreaterThan(15)
  })
})

describe('on-photo text colours', () => {
  // A photo under Strong colour can be anywhere from the style colour blended with black to blended with white.
  // Small text over it should still reach AA against the style colour blended three parts to one with black.
  const blendWithBlack = (hex: string, visible: number) =>
    `#${[1, 3, 5]
      .map((i) =>
        Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - visible))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')}`

  it.each(THEMES.filter((t) => t.onPhoto))(
    '$id small text reads over a dark photo at Strong colour',
    (theme) => {
      const behind = blendWithBlack(theme.bg, 0.25)
      const muted = theme.onPhoto?.muted ?? theme.muted
      const accent = theme.onPhoto?.accentText ?? theme.accentText
      const subtitle = theme.onPhoto?.subtitle ?? theme.subtitle
      expect(contrastRatio(muted, behind)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(accent, behind)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(subtitle, behind)).toBeGreaterThanOrEqual(4.5)
    },
  )
})
