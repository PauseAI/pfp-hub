// Ported from PauseAI's materials maker by Harry Turnbull (CC BY 4.0; README, Materials): its business card, after
// PauseAI's Figma design, in PFP's colours, with the wordmark for the logo.
/**
 * The PFP business card, US size (3.5 × 2 in), in red and blue in balance (README, Materials):
 *
 * - Side 1, White's: a red bar along the top edge, the wordmark, and the name (first name bold) with the title below
 *   it. Without a name it is the organisation's card: the wordmark bigger, in the middle, with the title below it, and
 *   no bar, as the wordmark's own red and blue balance each other.
 * - Side 2: navy below a red top bar, which holds the wordmark and the heading over the QR code. On the navy the email,
 *   with a line above it and one below it ("Email me at", "to connect": the volunteer's to change or empty), and the
 *   phone number; on white the QR code, with the address it opens printed under it, for whoever does not scan.
 *
 * The email prints on side 2 only, so it never appears twice. Only the email is required before download
 * (cardMissing); everything else is optional.
 *
 * The layout is worked out here without a canvas (text is measured through an injected function), so tests can check
 * that everything stays inside the crop-safe area whatever is typed. cardRender.ts paints it.
 */
import type { PrintFormat, RenderSize } from './formats'
import type { LintIssue } from './lint'
import { isQrLink, normaliseUrl, qrMatrix, qrMinPrintMm, qrTarget, qrTooLong } from './qr'
import { displayLink } from './qrCaption'
import { JOIN_URL, type FieldDef, type Values } from './templates'
import { wrapLines } from './text'
import { INK, MUTED, NAVY, PAPER, RED } from './themes'

/** Crop-safe margin inside the trim, ⅛ in. Text, logos and QR codes stay inside it, as cutting can wander this far. */
export const SAFE_MM = 3.175

/** Smallest text on a card, in points. Long details shrink to this, then are squeezed, never smaller. */
export const MIN_CARD_PT = 7

const PT_TO_MM = 25.4 / 72

/** The Figma frames are 490 × 280 px (3.5 × 2 in), so positions there are read as 280ths of the card's height. */
const FIGMA_W = 490
const FIGMA_H = 280

/** Side 1's red bar along the top edge, in Figma px: White's bar (templates.ts), in balance with the navy name. */
const CARD_BAR = 16

/** `name` is side 1 (name and title), `connect` side 2 (email, phone and QR code). */
export type CardFace = 'name' | 'connect'

/** The card's sides, in print order. */
export const CARD_SIDES: { face: CardFace; label: string }[] = [
  { face: 'name', label: 'Side 1' },
  { face: 'connect', label: 'Side 2' },
]

/** A card field, which may be needed before download. */
export type CardField = FieldDef & { required?: boolean }

/** The fields in the order they print: side 1's, then side 2's navy, then its QR code. */
export const CARD_FIELDS: CardField[] = [
  {
    key: 'firstName',
    label: 'First name',
    kind: 'text',
    maxLength: 30,
    optional: true,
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
  {
    key: 'emailAbove',
    label: 'Above the email',
    kind: 'text',
    maxLength: 50,
    optional: true,
    default: 'Email me at',
  },
  { key: 'email', label: 'Email', kind: 'text', maxLength: 80, required: true, default: '' },
  {
    key: 'emailBelow',
    label: 'Below the email',
    kind: 'text',
    maxLength: 50,
    optional: true,
    default: 'to connect',
  },
  { key: 'phone', label: 'Phone', kind: 'text', maxLength: 30, optional: true, default: '' },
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
  const email = values.email?.trim() ?? ''
  if (!email) return 'To download, add an email address.'
  if (!isEmail(email))
    return 'To download, add a full email address, like name@peopleforapause.net.'
  return null
}

// ---------------------------------------------------------------------------
// Layout

/**
 * The grotesk's bold (headings, the first name, side 2's lines) and its regular (the last name), the serif (the
 * title), and the grotesk as the designs print a web address (the address under the QR code).
 */
export type CardFont = 'display' | 'displayLight' | 'bodyLight' | 'link'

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
  /** The wordmark: white (the Navy style's) on red, or `paper`, navy and red (the White style's) on white. */
  | { kind: 'logo'; x: number; y: number; w: number; h: number; paper?: boolean }
  | { kind: 'qr'; url: string; x: number; y: number; size: number }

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
  const id = `card-long-${what.toLowerCase().replace(/\W+/g, '-')}`
  if (f.issues.some((i) => i.id === id)) return
  f.issues.push({
    id,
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

/**
 * `text` wrapped at its spaces into as few lines as fit `maxWidth` at `size`, where its words do, and those lines as
 * even as they can be, so that no last word stands alone.
 */
function wrap(
  f: Frame,
  text: string,
  font: CardFont,
  fill: string,
  size: number,
  maxWidth: number,
): Segment[][] {
  const measure = (t: string, px: number) => f.m(t, px, font)
  const count = wrapLines(measure, text, size, maxWidth).length
  // The narrowest width that takes no more lines.
  let [narrow, wide] = [0, maxWidth]
  for (let i = 0; i < 12; i++) {
    const mid = (narrow + wide) / 2
    if (wrapLines(measure, text, size, mid).length <= count) wide = mid
    else narrow = mid
  }
  return wrapLines(measure, text, size, wide).map((line) => [{ text: line, font, fill }])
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

/** Emits `line` centred on `cx`. */
function emitCentred(
  f: Frame,
  items: CardItem[],
  line: Segment[],
  cx: number,
  baseline: number,
  size: number,
  maxWidth: number,
) {
  const w = Math.min(maxWidth, lineWidth(f, line, size))
  emitLine(f, items, line, cx - w / 2, baseline, size, maxWidth)
}

/**
 * Side 2, after Figma: navy, with a white panel on the right and a red top bar across both. The bar holds the
 * wordmark and the heading over the QR code; the panel the code, with the address it opens under it; the navy the
 * email, its lines above and below, and the phone number.
 */
function layoutConnect(f: Frame, values: Values): CardItem[] {
  const { s, safe, box } = f
  const items: CardItem[] = []
  const trimW = f.right - f.left
  // The QR panel takes the same share of the width as in Figma.
  const panelX = f.right - (trimW * 239) / FIGMA_W
  items.push({ kind: 'rect', x: 0, y: 0, w: box.width, h: box.height, fill: NAVY })
  items.push({ kind: 'rect', x: panelX, y: 0, w: box.width - panelX, h: box.height, fill: PAPER })

  // The red top bar, across the card: the wordmark on the left, the heading over the QR code, inside the safe area.
  const headerBottom = f.top + Math.max(60 * s, safe.top - f.top + 28 * s)
  items.push({ kind: 'rect', x: 0, y: 0, w: box.width, h: headerBottom, fill: RED })
  const panelLeft = panelX + 10 * s
  const panelRoom = safe.right - panelLeft
  const panelCentre = panelLeft + panelRoom / 2
  const heading = values.qrHeading?.trim() ?? ''
  if (heading) {
    const line: Segment[] = [{ text: heading, font: 'display', fill: PAPER }]
    const size = Math.min(fitLines(f, [line], panelRoom, 24 * s), (headerBottom - safe.top) / 1.05)
    if (overflows(f, line, size, panelRoom)) tooLong(f, 'heading above the QR code')
    // On the bar's middle line, as the wordmark beside it, but inside the safe area.
    const mid = Math.max(
      (f.top + headerBottom) / 2,
      safe.top + (size * (TEXT_ASCENT + TEXT_DESCENT)) / 2,
    )
    const baseline = mid + (size * (TEXT_ASCENT - TEXT_DESCENT)) / 2
    emitCentred(f, items, line, panelCentre, baseline, size, panelRoom)
  }

  layoutCode(f, items, values.qr?.trim() ?? '', headerBottom, panelLeft, panelRoom)

  // Left side: everything centred in the navy, as in Figma.
  const cx = (f.left + panelX) / 2 + 4 * s
  const half = Math.min(cx - safe.left, panelX - 10 * s - cx)
  const maxWidth = 2 * half

  const logoW = Math.min(200 * s, maxWidth)
  const logoH = logoW / f.logoAspect
  const logoY = Math.max(safe.top, (f.top + headerBottom - logoH) / 2)
  items.push({ kind: 'logo', x: cx - logoW / 2, y: logoY, w: logoW, h: logoH })

  layoutContact(f, items, values, cx, maxWidth, headerBottom)
  return items
}

/** The QR code on the white panel, below the bar, with the address it opens under it; or nothing, without a link. */
function layoutCode(
  f: Frame,
  items: CardItem[],
  qr: string,
  headerBottom: number,
  left: number,
  room: number,
) {
  const { s, safe } = f
  if (!qr || !normaliseUrl(qr)) {
    f.issues.push({
      id: 'card-no-qr',
      level: 'warn',
      message: 'There is no QR code link, so the QR code is left out.',
    })
    return
  }
  // The address as the designs print theirs, without https:// (displayLink), in ink, as the QR code generator
  // prints it under a code.
  const caption: Segment[] = [{ text: displayLink(qr), font: 'link', fill: INK }]
  const captionSize = fitLines(f, [caption], room, 16 * s)
  if (overflows(f, caption, captionSize, room)) tooLong(f, 'QR code link')
  const captionH = captionSize * (TEXT_ASCENT + TEXT_DESCENT)
  const top = headerBottom + 10 * s
  const size = Math.min(room, safe.bottom - top - captionH)
  // The code and the address below it, centred under the bar; the code's own white margin keeps them apart.
  const y = top + (safe.bottom - top - size - captionH) / 2
  items.push({ kind: 'qr', url: qr, x: left + (room - size) / 2, y, size })
  emitCentred(
    f,
    items,
    caption,
    left + room / 2,
    y + size + captionSize * TEXT_ASCENT,
    captionSize,
    room,
  )

  const target = qrTarget(qr)
  if (!isQrLink(qr)) {
    f.issues.push({
      id: 'card-qr-link',
      level: 'warn',
      message: `"${qr}" doesn't look like a web address, so the QR code may go nowhere.`,
    })
  } else if (qrTooLong(target) || size / f.box.pxPerMm < qrMinPrintMm(qrMatrix(target).length)) {
    // Its dots get too small to scan reliably at the size the card has for it.
    f.issues.push({
      id: 'card-qr-long',
      level: 'warn',
      message: 'The QR code link is too long to scan reliably. Use a shorter link.',
    })
  }
}

/**
 * The navy side's lines, centred below the bar, all in one size and colour: the line above the email, the email, the
 * line below it, and a little apart the phone number. A line above or below wraps at its spaces; the email stays on
 * one line down to the smallest card text, then breaks before the @.
 */
function layoutContact(
  f: Frame,
  items: CardItem[],
  values: Values,
  cx: number,
  maxWidth: number,
  headerBottom: number,
) {
  const { s, safe } = f
  const line = (t: string): Segment[] => [{ text: t, font: 'display', fill: PAPER }]
  const above = values.emailAbove?.trim() ?? ''
  const below = values.emailBelow?.trim() ?? ''
  const phone = values.phone?.trim() ?? ''
  const { local, domain } = emailParts(values.email ?? '')
  const email = local + domain
  const emailLines =
    !email || !domain || lineWidth(f, line(email), f.minFont) <= maxWidth
      ? email
        ? [line(email)]
        : []
      : [line(local), line(domain)]
  // Half a line sets the phone number off from the email and its lines.
  const gap = phone ? 0.5 : 0
  const partsAt = (size: number) => ({
    above: above ? wrap(f, above, 'display', PAPER, size, maxWidth) : [],
    email: emailLines,
    below: below ? wrap(f, below, 'display', PAPER, size, maxWidth) : [],
    phone: phone ? [line(phone)] : [],
  })
  const rowsOf = (p: ReturnType<typeof partsAt>) => [...p.above, ...p.email, ...p.below, ...p.phone]

  const top = headerBottom + 12 * s
  const room = safe.bottom - top
  const LINE = 1.5
  // Figma's 22 px, or smaller where the email, the phone number, a word or the card's height needs it. A smaller size
  // may wrap the lines above and below into fewer rows, so it is worked out again until it holds.
  let size = 22 * s
  for (let i = 0; i < 5; i++) {
    const rows = rowsOf(partsAt(size))
    const byWidth = fitLines(f, rows, maxWidth, size)
    const byHeight = room / ((rows.length + gap) * LINE)
    const next = Math.max(f.minFont, Math.min(byWidth, byHeight))
    if (next >= size) break
    size = next
  }
  const parts = partsAt(size)
  const rows = rowsOf(parts)
  const squeezed = (lines: Segment[][]) => lines.some((l) => overflows(f, l, size, maxWidth))
  if (squeezed(parts.email)) tooLong(f, 'email')
  if (squeezed(parts.phone)) tooLong(f, 'phone number')
  if (squeezed([...parts.above, ...parts.below])) tooLong(f, 'line above or below the email')

  const lh = size * LINE
  const blockH = (rows.length + gap) * lh
  // Centred between the bar and the card's bottom edge, but kept inside the safe area.
  const centre = (headerBottom + f.bottom) / 2
  let y = Math.min(Math.max(top, centre - blockH / 2), safe.bottom - blockH)
  rows.forEach((row, i) => {
    if (phone && i === rows.length - 1) y += gap * lh
    const baseline = y + lh / 2 + (size * (TEXT_ASCENT - TEXT_DESCENT)) / 2
    emitCentred(f, items, row, cx, baseline, size, maxWidth)
    y += lh
  })
}

/** The title on side 1, in the serif, muted: on one line, or on two where one would shrink it a long way. */
function titleLines(
  f: Frame,
  title: string,
  maxWidth: number,
): { lines: Segment[][]; size: number } {
  const infoMax = 20 * f.s
  const seg = (text: string): Segment[] => [{ text, font: 'bodyLight', fill: MUTED }]
  const lines = [seg(title)]
  const size = fitLines(f, lines, maxWidth, infoMax)
  const words = title.split(/\s+/)
  if (size >= infoMax * 0.8 || words.length < 2) return { lines, size }
  const mid = Math.ceil(words.length / 2)
  const wrapped = [seg(words.slice(0, mid).join(' ')), seg(words.slice(mid).join(' '))]
  const wrappedSize = fitLines(f, wrapped, maxWidth, infoMax)
  return wrappedSize > size ? { lines: wrapped, size: wrappedSize } : { lines, size }
}

/**
 * Side 1, in the White style: a red bar along the top edge, the wordmark below it, and the name in navy and the
 * title below it at the foot, on white. Without a name, the organisation's: the wordmark bigger, in the middle.
 */
function layoutName(f: Frame, values: Values): CardItem[] {
  const { s, safe, box } = f
  const paper: CardItem = { kind: 'rect', x: 0, y: 0, w: box.width, h: box.height, fill: PAPER }
  const first = values.firstName?.trim() ?? ''
  const last = values.lastName?.trim() ?? ''
  const title = values.title?.trim() ?? ''
  if (!first && !last) return layoutOrganisation(f, [paper], title)

  const barBottom = f.top + CARD_BAR * s
  const items: CardItem[] = [
    paper,
    { kind: 'rect', x: 0, y: 0, w: box.width, h: barBottom, fill: RED },
  ]

  const x = Math.max(safe.left, f.left + 40 * s)
  const maxWidth = safe.right - x

  const logoW = Math.min(240 * s, maxWidth)
  const logoH = logoW / f.logoAspect
  const logoY = Math.max(safe.top, barBottom + 34 * s)
  items.push({ kind: 'logo', x, y: logoY, w: logoW, h: logoH, paper: true })

  const nameMax = 46 * s
  const anchor = safe.bottom - 8 * s

  // The title, at the foot. It is optional, so a blank one is left out. The email is on side 2 only, so it never
  // prints twice.
  const { lines: info, size: infoSize } = title
    ? titleLines(f, title, maxWidth)
    : { lines: [], size: 0 }
  if (info.some((l) => overflows(f, l, infoSize, maxWidth))) tooLong(f, 'title')
  const infoLh = infoSize * 1.35
  const infoTop = anchor - (info.length - 1) * infoLh
  info.forEach((line, i) => emitLine(f, items, line, x, infoTop + i * infoLh, infoSize, maxWidth))

  // The name: first name bold, last name regular, on one line, or two when that would shrink it a long way.
  const firstSeg: Segment = { text: first, font: 'display', fill: NAVY }
  const lastSeg: Segment = { text: last, font: 'displayLight', fill: NAVY }
  const oneLine: Segment[][] = [
    first && last
      ? [firstSeg, { text: ' ', font: 'displayLight', fill: NAVY }, lastSeg]
      : [first ? firstSeg : lastSeg],
  ]
  const twoLines: Segment[][] = [[firstSeg], [lastSeg]]
  const nameBottom = info.length
    ? infoTop - infoSize * TEXT_ASCENT - 12 * s
    : anchor + nameMax * TEXT_DESCENT
  const fitName = (lines: Segment[][]) => {
    const byWidth = fitLines(f, lines, maxWidth, nameMax)
    const byHeight = (nameBottom - (logoY + logoH) - 14 * s) / (lines.length * 1.05)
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
  return items
}

/**
 * The organisation's side 1: the wordmark bigger, in the middle of the white, with the title centred below it. No bar:
 * with no navy name to balance it, the wordmark's red and blue are in balance by themselves.
 */
function layoutOrganisation(f: Frame, items: CardItem[], title: string): CardItem[] {
  const { s, safe } = f
  const cx = (f.left + f.right) / 2
  const maxWidth = safe.right - safe.left
  const logoW = Math.min(360 * s, maxWidth)
  const logoH = logoW / f.logoAspect
  const { lines: info, size: infoSize } = title
    ? titleLines(f, title, maxWidth)
    : { lines: [], size: 0 }
  if (info.some((l) => overflows(f, l, infoSize, maxWidth))) tooLong(f, 'title')
  const infoLh = infoSize * 1.35
  const gap = 22 * s
  const infoH = info.length
    ? gap + (info.length - 1) * infoLh + infoSize * (TEXT_ASCENT + TEXT_DESCENT)
    : 0
  // Centred on the card, as far as the safe area allows.
  const top = Math.max(
    safe.top,
    Math.min((f.top + f.bottom - logoH - infoH) / 2, safe.bottom - logoH - infoH),
  )
  items.push({ kind: 'logo', x: cx - logoW / 2, y: top, w: logoW, h: logoH, paper: true })
  const firstBaseline = top + logoH + gap + infoSize * TEXT_ASCENT
  info.forEach((line, i) =>
    emitCentred(f, items, line, cx, firstBaseline + i * infoLh, infoSize, maxWidth),
  )
  return items
}
