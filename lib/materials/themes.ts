// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials), in PFP's colors.
import { contrastOf, hexToRgb, luminance } from './contrast'

export type ThemeId = 'navy' | 'white' | 'sky'

/** The wordmark's two parts, "People for" and "a Pause.", as the hub's top bar has them. */
export interface WordmarkColors {
  first: string
  second: string
}

export interface Theme {
  id: ThemeId
  label: string
  bg: string
  text: string
  /** Secondary text, e.g. blurbs and footers. */
  muted: string
  /** Fill colour for the button and rules. */
  accent: string
  /** Text colour to use on top of `accent`. */
  onAccent: string
  /** Accent colour that is safe to use as text on `bg`. */
  accentText: string
  /** The wordmark in colours that read on `bg`. */
  wordmark: WordmarkColors
  /**
   * Darker small-text colours for when a photo sits behind the text. A tinted photo is darker and busier than the
   * plain style colour, so colours that pass on `bg` alone can fail over it (measured by the contrast check).
   */
  onPhoto?: { muted?: string; accentText?: string }
}

// The website's and the hub's colours (peopleforapause.org; app/globals.css). Navy and red in about equal parts,
// never black and red, which reads as radical (Matilda, 2026-11-27).
export const NAVY = '#173a8f'
export const RED = '#d7263d'
/** The hub's red-deep: red that reads as small text on the light blue. */
const RED_DEEP = '#b01d31'
/** Red lightened until it reads as small text on navy (4.7:1), as the website's accent-light. */
const RED_LIGHT = '#ff8e9b'
export const INK = '#1b2232'
export const PAPER = '#FFFFFF'
const SKY = '#e9eef9'
/** The hub's muted text, and a darker one for over a photo. */
const MUTED = '#5a6172'
const MUTED_ON_PHOTO = '#343a48'

export const THEMES: Theme[] = [
  {
    id: 'navy',
    label: 'Navy',
    bg: NAVY,
    text: PAPER,
    muted: '#d3dbf0',
    accent: RED,
    onAccent: PAPER,
    accentText: RED_LIGHT,
    wordmark: { first: PAPER, second: RED_LIGHT },
  },
  {
    id: 'white',
    label: 'White',
    bg: PAPER,
    text: NAVY,
    muted: MUTED,
    accent: RED,
    onAccent: PAPER,
    accentText: RED,
    wordmark: { first: NAVY, second: RED },
    // Red reads on plain white only, so small text turns to navy over a photo.
    onPhoto: { muted: MUTED_ON_PHOTO, accentText: NAVY },
  },
  {
    id: 'sky',
    label: 'Light blue',
    bg: SKY,
    text: NAVY,
    muted: MUTED,
    accent: RED,
    onAccent: PAPER,
    accentText: RED_DEEP,
    wordmark: { first: NAVY, second: RED },
    onPhoto: { muted: MUTED_ON_PHOTO, accentText: NAVY },
  },
]

export const DEFAULT_THEME_ID: ThemeId = 'navy'

/** The wordmark drawn straight onto an untinted photo: light lettering, which reads on most photos with a shadow. */
export const CLEAR_PHOTO_WORDMARK: WordmarkColors = { first: PAPER, second: RED_LIGHT }

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME_ID)!
}

/** WCAG contrast ratio between two "#rrggbb" colours. */
export function contrastRatio(a: string, b: string): number {
  return contrastOf(luminance(hexToRgb(a) ?? [0, 0, 0]), luminance(hexToRgb(b) ?? [0, 0, 0]))
}
