// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials).
/**
 * The faces business cards draw with: the grotesk's bold for headings and the first name, its regular for the last
 * name, and the serif for the title, as on the website (fonts.ts).
 */
import type { CardFont } from './businessCards'
import { SANS, SERIF } from './fonts'

const CSS: Record<CardFont, { weight: number; stack: string }> = {
  display: { weight: 800, stack: SANS },
  displayLight: { weight: 400, stack: SANS },
  bodyLight: { weight: 400, stack: SERIF },
}

/** The canvas `font` string for `font` at `size` px. */
export function cardFontCss(font: CardFont, size: number): string {
  const { weight, stack } = CSS[font]
  return `${weight} ${size}px ${stack}`
}
