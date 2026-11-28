// The logo of the designs (README, Materials). Browser only.
import { SANS } from './fonts'
import type { Drawable } from './templates'
import type { WordmarkColors } from './themes'

/**
 * The wordmark, "People for a Pause.", as an image a design draws where PauseAI's drew its logo:
 * Schibsted Grotesk Black, tight as the website's display text, "People for" and "a Pause." in a
 * style's two colours (the hub's top bar has them blue and red: components/hub-frame.tsx). Drawn
 * once per pair of colours, big enough to stay sharp scaled onto a poster at print resolution,
 * and cropped to its letters, so that it lines up with what stands beside it. Draw it only once
 * the fonts have loaded (fonts.ts).
 */
export function wordmark(colors: WordmarkColors): Drawable {
  const key = `${colors.first} ${colors.second}`
  let mark = drawn.get(key)
  if (!mark) {
    mark = draw(colors)
    drawn.set(key, mark)
  }
  return mark
}

const drawn = new Map<string, Drawable>()

const FIRST = 'People for '
const SECOND = 'a Pause.'
const SIZE = 400
/** The website's display text: -0.035em (P4P's src/styles/global.css). */
const TRACKING = -0.035
/** Room around the letters for their anti-aliased edges, in px. */
const PAD = 4

function draw(colors: WordmarkColors): Drawable {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not supported in this browser')
  const setUp = () => {
    ctx.font = `900 ${SIZE}px ${SANS}`
    ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing =
      `${SIZE * TRACKING}px`
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
  }
  setUp()
  const whole = ctx.measureText(FIRST + SECOND)
  const firstWidth = ctx.measureText(FIRST).width
  const left = whole.actualBoundingBoxLeft
  canvas.width = Math.ceil(left + whole.actualBoundingBoxRight + 2 * PAD)
  canvas.height = Math.ceil(
    whole.actualBoundingBoxAscent + whole.actualBoundingBoxDescent + 2 * PAD,
  )
  // Sizing the canvas resets its state.
  setUp()
  const x = PAD + left
  const y = PAD + whole.actualBoundingBoxAscent
  ctx.fillStyle = colors.first
  ctx.fillText(FIRST, x, y)
  ctx.fillStyle = colors.second
  ctx.fillText(SECOND, x + firstWidth, y)
  return { source: canvas, width: canvas.width, height: canvas.height }
}
