// Ported from PauseAI's materials maker by Harry Turnbull (CC BY 4.0; README, Materials): its business card, after
// PauseAI's Figma design, in PFP's colours, with the wordmark for the logo and the full stop for the mark.
/**
 * The PFP business card, US size (3.5 × 2 in). Both sides are navy:
 *
 * - Side 1: the volunteer's name (first name bold) and title over a big faded full stop, the wordmark's mark, with
 *   the small wordmark.
 * - Side 2: the wordmark and "Email me at <address> to connect in the <area> area" (or just "to connect"), beside a
 *   red "Join us" heading over a QR code to join.
 *
 * The email, any address the volunteer types, prints on side 2 only, in its sentence, so it never appears twice. The
 * first name and email are required before download (cardMissing); the title and area are optional.
 *
 * The layout is worked out here without a canvas (text is measured through an injected function), so tests can check
 * that everything stays inside the crop-safe area whatever is typed. cardRender.ts paints it.
 */
import type { PrintFormat, RenderSize } from './formats'
import type { LintIssue } from './lint'
import { isQrLink, normaliseUrl, qrTarget, qrTooLong } from './qr'
import { JOIN_URL, type FieldDef, type Values } from './templates'
import { NAVY, PAPER, RED } from './themes'

/** Crop-safe margin inside the trim, ⅛ in. Text, logos and QR codes stay inside it, as cutting can wander this far. */
export const SAFE_MM = 3.175

/** Smallest text on a card, in points. Long details shrink to this, then are squeezed, never smaller. */
export const MIN_CARD_PT = 7

const PT_TO_MM = 25.4 / 72

/** The Figma frames are 490 × 280 px (3.5 × 2 in), so positions there are read as 280ths of the card's height. */
const FIGMA_W = 490
const FIGMA_H = 280

/** Light red on navy, and the title's light navy (themes.ts, the Navy style). */
const RED_LIGHT = '#ff8e9b'
const MUTED_ON_NAVY = '#d3dbf0'

/** `name` is side 1 (name and title), `connect` side 2 (email, area and QR code). */
export type CardFace = 'name' | 'connect'

/** The card's sides, in print order. */
export const CARD_SIDES: { face: CardFace; label: string }[] = [
  { face: 'name', label: 'Side 1' },
  { face: 'connect', label: 'Side 2' },
]

/** A card field, which may be needed before download. */
export type CardField = FieldDef & { required?: boolean }

export const CARD_FIELDS: CardField[] = [
  {
    key: 'firstName',
    label: 'First name',
    kind: 'text',
    maxLength: 30,
    required: true,
    default: '',
  },
  { key: 'lastName', label: 'Last name', kind: 'text', maxLength: 40, optional: true, default: '' },
  {
    key: 'title',
    label: 'Title or role',
    kind: 'text',
    maxLength: 60,
    optional: true,
    default: '',
  },
  { key: 'email', label: 'Email', kind: 'text', maxLength: 80, required: true, default: '' },
  { key: 'area', label: 'Area', kind: 'text', maxLength: 40, optional: true, default: '' },
  {
    key: 'qrHeading',
    label: 'Above the QR code',
    kind: 'text',
    maxLength: 40,
    optional: true,
    default: 'Join us',
  },
  {
    key: 'qr',
    label: 'QR code link',
    kind: 'text',
    maxLength: 200,
    optional: true,
    default: JOIN_URL,
  },
]

/** Every card field's default: the QR code opens the website's signup, as the other designs' buttons do. */
export function cardDefaults(): Values {
  return Object.fromEntries(CARD_FIELDS.map((f) => [f.key, f.default]))
}

/** An email split before the @, where a long address breaks onto a second line. */
export function emailParts(email: string): { local: string; domain: string } {
  const trimmed = email.trim()
  const at = trimmed.lastIndexOf('@')
  if (at <= 0) return { local: trimmed, domain: '' }
  return { local: trimmed.slice(0, at), domain: trimmed.slice(at) }
}

/** Whether `email` looks like an email address: something, an @, and a domain with a dot. Any domain will do. */
export function isEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

/** What still needs filling in before the card can be downloaded, as a sentence, or null when nothing does. */
export function cardMissing(values: Values): string | null {
  const missing: string[] = []
  if (!values.firstName?.trim()) missing.push('your first name')
  const email = values.email?.trim() ?? ''
  if (!email) missing.push('your email address')
  else if (!isEmail(email)) missing.push('a full email address, like name@peopleforapause.org')
  if (!missing.length) return null
  return `To download, add ${missing.join(' and ')}.`
}

// ---------------------------------------------------------------------------
// Layout

/** The grotesk's bold (headings, the first name) and its regular (the last name), and the serif (the title). */
export type CardFont = 'display' | 'displayLight' | 'bodyLight'

/** Width of `text` at `size` px in `font`. */
export type CardMeasure = (text: string, size: number, font: CardFont) => number

/** Rough ascent and descent as shares of the font size, for keeping lines inside the safe area. */
export const TEXT_ASCENT = 0.78
export const TEXT_DESCENT = 0.24

export type CardItem =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill: string }
  /** Left-aligned text on an alphabetic baseline. `maxWidth` squeezes text that is still too long at the smallest size. */
  | {
      kind: 'text'
      text: string
      x: number
      y: number
      size: number
      font: CardFont
      fill: string
      maxWidth?: number
    }
  /** The wordmark, white and light red (the Navy style's). */
  | { kind: 'logo'; x: number; y: number; w: number; h: number }
  | { kind: 'qr'; url: string; x: number; y: number; size: number }
  /** The big faded full stop: a circle. */
  | { kind: 'mark'; cx: number; cy: number; r: number; fill: string; alpha: number }

export interface CardLayout {
  items: CardItem[]
  issues: LintIssue[]
}

/** The canvas a face is drawn on: its size in px, including bleed on each edge, and its px per mm. */
export interface CardBox {
  width: number
  height: number
  bleedPx: number
  pxPerMm: number
}

/** The box for a print render of `format`, scaled by `scale` (below 1 for the live preview). */
export function cardBox(format: PrintFormat, size: RenderSize, scale = 1): CardBox {
  const width = Math.max(1, Math.round(size.width * scale))
  const height = Math.max(1, Math.round(size.height * scale))
  const bleedPx = Math.round(size.bleedPx * scale)
  return { width, height, bleedPx, pxPerMm: (height - 2 * bleedPx) / format.heightMm }
}

interface Frame {
  box: CardBox
  /** Trim edges. */
  left: number
  top: number
  right: number
  bottom: number
  /** Crop-safe edges. */
  safe: { left: number; top: number; right: number; bottom: number }
  /** One Figma px at this size. */
  s: number
  minFont: number
  m: CardMeasure
  /** Width over height of the wordmark. */
  logoAspect: number
  issues: LintIssue[]
}

function frame(box: CardBox, m: CardMeasure, logoAspect: number): Frame {
  const left = box.bleedPx
  const top = box.bleedPx
  const right = box.width - box.bleedPx
  const bottom = box.height - box.bleedPx
  const inset = SAFE_MM * box.pxPerMm
  return {
    box,
    left,
    top,
    right,
    bottom,
    safe: { left: left + inset, top: top + inset, right: right - inset, bottom: bottom - inset },
    s: (bottom - top) / FIGMA_H,
    minFont: MIN_CARD_PT * PT_TO_MM * box.pxPerMm,
    m,
    logoAspect,
    issues: [],
  }
}

/** Lays out one face of the card. `logoAspect` is the wordmark's width over its height (wordmark.ts). */
export function layoutCardFace(
  face: CardFace,
  box: CardBox,
  values: Values,
  measure: CardMeasure,
  logoAspect: number,
): CardLayout {
  const f = frame(box, measure, logoAspect)
  const items = face === 'connect' ? layoutConnect(f, values) : layoutName(f, values)
  return { items, issues: f.issues }
}

function tooLong(f: Frame, what: string) {
  f.issues.push({
    id: `card-long-${what.toLowerCase().replace(/\W+/g, '-')}`,
    level: 'warn',
    message: `The ${what} is too long to print at a readable size, so it is squeezed. Shorten it if you can.`,
  })
}

/** A run of text in one font and colour; a line is one or more of them. */
type Segment = { text: string; font: CardFont; fill: string }

function lineWidth(f: Frame, line: Segment[], size: number): number {
  return line.reduce((w, seg) => w + f.m(seg.text, size, seg.font), 0)
}

/** Largest size, up to `max`, at which every line fits `maxWidth`. Not below the smallest card text. */
function fitLines(f: Frame, lines: Segment[][], maxWidth: number, max: number): number {
  // Measured at the largest size, as a browser measures text at tiny sizes (1 px) only roughly.
  const widest = Math.max(...lines.map((l) => lineWidth(f, l, max)), 0)
  // A little slack when the width decides, as text measures a touch differently at each size.
  const size = widest > maxWidth ? ((max * maxWidth) / widest) * 0.98 : max
  return Math.max(f.minFont, size)
}

/** Whether `line` is noticeably wider than `maxWidth` at `size`, so it will be squeezed. */
function overflows(f: Frame, line: Segment[], size: number, maxWidth: number): boolean {
  return lineWidth(f, line, size) > maxWidth * 1.01
}

/** Emits the segments of `line` from `x`, squeezing the text if the line is still too wide. */
function emitLine(
  f: Frame,
  items: CardItem[],
  line: Segment[],
  x: number,
  baseline: number,
  size: number,
  maxWidth: number,
) {
  const natural = lineWidth(f, line, size)
  const squeeze = natural > maxWidth ? maxWidth / natural : 1
  let cx = x
  for (const seg of line) {
    const w = f.m(seg.text, size, seg.font) * squeeze
    items.push({
      kind: 'text',
      text: seg.text,
      x: cx,
      y: baseline,
      size,
      font: seg.font,
      fill: seg.fill,
      ...(squeeze < 1 ? { maxWidth: w } : {}),
    })
    cx += w
  }
}

/** The navy side of Connect: wordmark and "Email me at…" on the left, a red heading over the QR code on the right. */
function layoutConnect(f: Frame, values: Values): CardItem[] {
  const { s, safe, box } = f
  const items: CardItem[] = []
  const trimW = f.right - f.left
  // The QR panel takes the same share of the width as in Figma.
  const panelX = f.right - (trimW * 239) / FIGMA_W
  items.push({ kind: 'rect', x: 0, y: 0, w: box.width, h: box.height, fill: NAVY })
  items.push({ kind: 'rect', x: panelX, y: 0, w: box.width - panelX, h: box.height, fill: PAPER })

  // Heading band, tall enough that its text sits inside the safe area.
  const headerBottom = f.top + Math.max(47 * s, safe.top - f.top + 28 * s)
  items.push({ kind: 'rect', x: panelX, y: 0, w: box.width - panelX, h: headerBottom, fill: RED })
  const heading = values.qrHeading?.trim() ?? ''
  if (heading) {
    const headingLeft = panelX + 10 * s
    const room = safe.right - headingLeft
    const line: Segment[] = [{ text: heading, font: 'display', fill: PAPER }]
    const size = Math.min(fitLines(f, [line], room, 24 * s), (headerBottom - safe.top) / 1.05)
    if (overflows(f, line, size, room)) tooLong(f, 'heading above the QR code')
    const w = Math.min(room, lineWidth(f, line, size))
    const mid = (safe.top + headerBottom) / 2
    const baseline = mid + (size * (TEXT_ASCENT - TEXT_DESCENT)) / 2
    emitLine(f, items, line, headingLeft + (room - w) / 2, baseline, size, room)
  }

  const qr = values.qr?.trim() ?? ''
  if (qr && normaliseUrl(qr)) {
    if (!isQrLink(qr)) {
      f.issues.push({
        id: 'card-qr-link',
        level: 'warn',
        message: `"${qr}" doesn't look like a web address, so the QR code may go nowhere.`,
      })
    } else if (qrTooLong(qrTarget(qr))) {
      f.issues.push({
        id: 'card-qr-long',
        level: 'warn',
        message: 'The QR code link is too long to scan reliably. Use a shorter link.',
      })
    }
    const areaLeft = panelX + 10 * s
    const areaTop = headerBottom + 10 * s
    const size = Math.min(safe.right - areaLeft, safe.bottom - areaTop)
    items.push({
      kind: 'qr',
      url: qr,
      x: areaLeft + (safe.right - areaLeft - size) / 2,
      y: areaTop + (safe.bottom - areaTop - size) / 2,
      size,
    })
  } else {
    f.issues.push({
      id: 'card-no-qr',
      level: 'warn',
      message: 'There is no QR code link, so the QR code is left out.',
    })
  }

  // Left side: everything centred in the navy, as in Figma.
  const cx = (f.left + panelX) / 2 + 4 * s
  const half = Math.min(cx - safe.left, panelX - 10 * s - cx)
  const maxWidth = 2 * half

  const logoW = Math.min(200 * s, maxWidth)
  const logoH = logoW / f.logoAspect
  const logoY = Math.max(safe.top, f.top + 28 * s)
  items.push({ kind: 'logo', x: cx - logoW / 2, y: logoY, w: logoW, h: logoH })

  const text = (t: string, fill = PAPER): Segment => ({ text: t, font: 'display', fill })
  const { local, domain } = emailParts(values.email ?? '')
  const area = values.area?.trim() ?? ''
  // The email line is light red, the rest white. Each detail prints on one line, or breaks before the @ (or before
  // "area") when that keeps it much bigger. Without an area the sentence ends "to connect".
  const emailChoices: Segment[][][] = !local
    ? [[]]
    : domain
      ? [[[text(local + domain, RED_LIGHT)]], [[text(local, RED_LIGHT)], [text(domain, RED_LIGHT)]]]
      : [[[text(local, RED_LIGHT)]]]
  const areaChoices: Segment[][][] = area
    ? [[[text(`${area} area`)]], [[text(area)], [text('area')]]]
    : [[]]
  const fixed: Segment[][] = [
    [text('Email me at')],
    [text(area ? 'to connect in the' : 'to connect')],
  ]

  const top = logoY + logoH + 14 * s
  const room = safe.bottom - top
  const LINE = 1.5
  // How big a choice prints, counting any squeeze of a line still too wide at the smallest size.
  const shown = (lines: Segment[][], size: number) =>
    size * Math.min(1, ...lines.map((l) => maxWidth / lineWidth(f, l, size)))
  const pick = (choices: Segment[][][], max: number) => {
    const [one, broken] = choices.map((lines) => ({
      lines,
      size: lines.length ? fitLines(f, lines, maxWidth, max) : max,
    }))
    return broken &&
      one.size < max * 0.8 &&
      shown(broken.lines, broken.size) > shown(one.lines, one.size)
      ? broken
      : one
  }
  // Figma's 22 px, or smaller where the fixed lines or the card's height need it. Long details then shrink on their
  // own, so one long address doesn't make the whole card small.
  let base = fitLines(f, fixed, maxWidth, 22 * s)
  let email = pick(emailChoices, base)
  let areaPick = pick(areaChoices, base)
  for (let i = 0; i < 3; i++) {
    const rows = fixed.length + email.lines.length + areaPick.lines.length
    if (rows * base * LINE <= room) break
    base = Math.max(f.minFont, room / (rows * LINE))
    email = pick(emailChoices, base)
    areaPick = pick(areaChoices, base)
  }
  const rows: { line: Segment[]; size: number }[] = [
    { line: fixed[0], size: base },
    ...email.lines.map((line) => ({ line, size: email.size })),
    { line: fixed[1], size: base },
    ...areaPick.lines.map((line) => ({ line, size: areaPick.size })),
  ]
  if (rows.some((r) => overflows(f, r.line, r.size, maxWidth))) tooLong(f, 'email or area')

  const lh = base * LINE
  const blockH = rows.length * lh
  // Centred between the wordmark and the card's bottom edge, as in Figma, but kept inside the safe area.
  const centre = (logoY + logoH + f.bottom) / 2
  const blockTop = Math.min(Math.max(top, centre - blockH / 2), safe.bottom - blockH)
  rows.forEach(({ line, size }, i) => {
    const w = Math.min(maxWidth, lineWidth(f, line, size))
    const baseline = blockTop + i * lh + lh / 2 + (size * (TEXT_ASCENT - TEXT_DESCENT)) / 2
    emitLine(f, items, line, cx - w / 2, baseline, size, maxWidth)
  })
  return items
}

/** Side 1: the faded full stop, name and title, and the small wordmark. */
function layoutName(f: Frame, values: Values): CardItem[] {
  const { s, safe, box } = f
  const items: CardItem[] = [
    { kind: 'rect', x: 0, y: 0, w: box.width, h: box.height, fill: NAVY },
    // Anchored to the right edge, so it crops the same way however wide the card is.
    { kind: 'mark', cx: f.right - 70 * s, cy: f.top + 95 * s, r: 150 * s, fill: PAPER, alpha: 0.1 },
  ]

  const x = Math.max(safe.left, f.left + 40 * s)
  const maxWidth = safe.right - x

  const logoH = 20 * s
  const logoW = Math.min(logoH * f.logoAspect, maxWidth)
  const logoY = Math.min(f.top + 228 * s, safe.bottom - logoW / f.logoAspect)
  items.push({ kind: 'logo', x, y: logoY, w: logoW, h: logoW / f.logoAspect })

  const first = values.firstName?.trim() ?? ''
  const last = values.lastName?.trim() ?? ''
  const title = values.title?.trim() ?? ''

  const nameMax = 46 * s
  const infoMax = 20 * s
  const anchor = logoY - 31 * s

  // The title, just above the wordmark. It is optional, so a blank one is left out. The email is on side 2 only, in
  // its sentence, so it never prints twice.
  const info: Segment[][] = title ? [[{ text: title, font: 'bodyLight', fill: MUTED_ON_NAVY }]] : []
  let infoSize = fitLines(f, info, maxWidth, infoMax)
  // A long title wraps onto a second line before it shrinks a long way.
  if (title && infoSize < infoMax * 0.8) {
    const words = title.split(/\s+/)
    const mid = Math.ceil(words.length / 2)
    if (words.length > 1) {
      const wrapped = [
        [{ text: words.slice(0, mid).join(' '), font: 'bodyLight', fill: MUTED_ON_NAVY }],
        [{ text: words.slice(mid).join(' '), font: 'bodyLight', fill: MUTED_ON_NAVY }],
      ] as Segment[][]
      const wrappedSize = fitLines(f, wrapped, maxWidth, infoMax)
      if (wrappedSize > infoSize) {
        info.splice(0, 1, ...wrapped)
        infoSize = wrappedSize
      }
    }
  }
  if (info.some((l) => overflows(f, l, infoSize, maxWidth))) tooLong(f, 'title')
  const infoLh = infoSize * 1.35
  const infoTop = anchor - (info.length - 1) * infoLh
  info.forEach((line, i) => emitLine(f, items, line, x, infoTop + i * infoLh, infoSize, maxWidth))

  // The name: first name bold, last name regular, on one line, or two when that would shrink it a long way.
  // The name is required before download (see cardMissing), so while it is still empty the preview leaves it out.
  if (first || last) {
    const firstSeg: Segment = { text: first, font: 'display', fill: PAPER }
    const lastSeg: Segment = { text: last, font: 'displayLight', fill: PAPER }
    const oneLine: Segment[][] = [
      first && last
        ? [firstSeg, { text: ' ', font: 'displayLight', fill: PAPER }, lastSeg]
        : [first ? firstSeg : lastSeg],
    ]
    const twoLines: Segment[][] = [[firstSeg], [lastSeg]]
    const nameBottom = info.length
      ? infoTop - infoSize * TEXT_ASCENT - 12 * s
      : anchor + nameMax * TEXT_DESCENT
    const fitName = (lines: Segment[][]) => {
      const byWidth = fitLines(f, lines, maxWidth, nameMax)
      const byHeight = (nameBottom - safe.top) / (lines.length * 1.05)
      return Math.max(f.minFont, Math.min(byWidth, byHeight))
    }
    let lines = oneLine
    let size = fitName(oneLine)
    if (first && last && size < nameMax * 0.75) {
      const twoSize = fitName(twoLines)
      if (twoSize > size) {
        lines = twoLines
        size = twoSize
      }
    }
    if (lines.some((l) => overflows(f, l, size, maxWidth))) tooLong(f, 'name')
    const lh = size * 1.05
    const lastBaseline = nameBottom - size * TEXT_DESCENT
    lines.forEach((line, i) =>
      emitLine(f, items, line, x, lastBaseline - (lines.length - 1 - i) * lh, size, maxWidth),
    )
  }
  return items
}
