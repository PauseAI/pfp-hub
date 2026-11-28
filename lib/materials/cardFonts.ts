// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials).
/**
 * The faces business cards draw with: the grotesk's bold for headings, the first name and side 2's lines, its regular
 * for the last name, the serif for the title, as on the website (fonts.ts), and the grotesk as the designs print a web
 * address (templates.ts), for the address under the QR code.
 */
import type { CardFont } from './businessCards'
import { SANS, SERIF } from './fonts'

const CSS: Record<CardFont, { weight: number; stack: string }> = {
  display: { weight: 800, stack: SANS },
  displayLight: { weight: 400, stack: SANS },
  bodyLight: { weight: 400, stack: SERIF },
  link: { weight: 700, stack: SANS },
}

/** The canvas `font` string for `font` at `size` px. */
export function cardFontCss(font: CardFont, size: number): string {
  const { weight, stack } = CSS[font]
  return `${weight} ${size}px ${stack}`
}
