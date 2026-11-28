// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials).
import { describe, expect, it } from 'vitest'
import {
  CARD_FIELDS,
  CARD_SIDES,
  cardBox,
  cardDefaults,
  cardMissing,
  emailParts,
  isEmail,
  layoutCardFace,
  MIN_CARD_PT,
  SAFE_MM,
  TEXT_ASCENT,
  TEXT_DESCENT,
  type CardFace,
  type CardItem,
  type CardMeasure,
} from './businessCards'
import { cardFontCss } from './cardFonts'
import { SANS_FAMILY, SERIF_FAMILY } from './fonts'
import { CARD_FORMAT, renderSize } from './formats'
import { JOIN_URL, type Values } from './templates'

// The grotesk's bold is narrower than the serif, so the fake widths roughly follow the real faces.
const WIDTH: Record<string, number> = { display: 0.5, displayLight: 0.47, bodyLight: 0.5 }
const fakeMeasure: CardMeasure = (text, size, font) => text.length * size * WIDTH[font]
/** The wordmark's width over its height, about what the browser draws (wordmark.ts). */
const LOGO_ASPECT = 9.3

const layout = (face: CardFace, box: ReturnType<typeof cardBox>, values: Values, m = fakeMeasure) =>
  layoutCardFace(face, box, values, m, LOGO_ASPECT)

const FACES: CardFace[] = CARD_SIDES.map((side) => side.face)

const LONG: Values = {
  firstName: 'Maximiliana-Alexandra',
  lastName: 'Vanderbilt-Wolfeschlegelsteinhausen',
  title: 'National Coordinator for Policy, Lobbying and Volunteer Outreach',
  email: 'maximiliana.vanderbilt-wolfeschlegelsteinhausen@peopleforapause.org',
  area: 'Greater Asheville and the Mountains of Western North Carolina',
  qrHeading: 'Join People for a Pause today, please',
  qr: 'https://peopleforapause.org/join',
}

const FILLED: Values = {
  ...cardDefaults(),
  firstName: 'Jordan',
  lastName: 'Whitfield',
  title: 'Group lead',
  email: 'jordan@peopleforapause.org',
  area: 'Asheville',
}

const EMPTY: Values = cardDefaults()

function boxFor(bleed = true) {
  return cardBox(CARD_FORMAT, renderSize(CARD_FORMAT, { bleed }))
}

/** Where an item's ink lands, using the same fake measure. */
function extent(item: CardItem): { x0: number; y0: number; x1: number; y1: number } | null {
  switch (item.kind) {
    case 'text': {
      const w = Math.min(fakeMeasure(item.text, item.size, item.font), item.maxWidth ?? Infinity)
      return {
        x0: item.x,
        x1: item.x + w,
        y0: item.y - item.size * TEXT_ASCENT,
        y1: item.y + item.size * TEXT_DESCENT,
      }
    }
    case 'logo':
      return { x0: item.x, x1: item.x + item.w, y0: item.y, y1: item.y + item.h }
    case 'qr':
      return { x0: item.x, x1: item.x + item.size, y0: item.y, y1: item.y + item.size }
    default:
      // Backgrounds and the faded mark run into the bleed on purpose.
      return null
  }
}

describe('the business card', () => {
  it('is US size, 3.5 × 2 in', () => {
    expect([CARD_FORMAT.widthMm, CARD_FORMAT.heightMm]).toEqual([88.9, 50.8])
  })

  it('prints at 300 dpi with ⅛ in of bleed on each edge', () => {
    expect(renderSize(CARD_FORMAT, { bleed: true })).toEqual({
      width: 1125,
      height: 675,
      bleedPx: 38,
      dpi: 300,
    })
  })
})

describe('card fields', () => {
  it('have unique keys and defaults within their limits', () => {
    const keys = CARD_FIELDS.map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const f of CARD_FIELDS)
      if (f.maxLength) expect(f.default.length).toBeLessThanOrEqual(f.maxLength)
  })

  it('print side 1 (name) then side 2 (connect)', () => {
    expect(FACES).toEqual(['name', 'connect'])
  })

  // A field no side reads would sit in the form doing nothing.
  it.each(CARD_FIELDS.map((f) => f.key))('prints the %s field on one of the sides', (key) => {
    const box = boxFor()
    const out = (values: Values) =>
      JSON.stringify(FACES.map((face) => layout(face, box, values).items))
    expect(out({ ...FILLED, [key]: `${FILLED[key] || 'x'}changed` })).not.toEqual(out(FILLED))
  })

  it("default the QR code to the website's signup, as the other designs' buttons do", () => {
    expect(cardDefaults().qr).toBe(JOIN_URL)
  })

  it('start with the details blank', () => {
    expect(EMPTY).toMatchObject({ firstName: '', lastName: '', title: '', email: '', area: '' })
  })
})

describe('emailParts', () => {
  it.each([
    ['', { local: '', domain: '' }],
    ['jordan', { local: 'jordan', domain: '' }],
    ['  jordan@peopleforapause.org ', { local: 'jordan', domain: '@peopleforapause.org' }],
    ['sam@pfp-dc.org', { local: 'sam', domain: '@pfp-dc.org' }],
  ])('splits %j', (email, parts) => {
    expect(emailParts(email)).toEqual(parts)
  })
})

describe('isEmail', () => {
  it.each([
    'jordan@peopleforapause.org',
    'anne@pfp.example',
    'sam@pfp-dc.org',
    'me.too+cards@gmail.com',
  ])('accepts %s, whatever the domain', (email) => expect(isEmail(email)).toBe(true))

  it.each(['', 'jordan', 'jordan@', '@peopleforapause.org', 'jordan@pfp', 'jor dan@pfp.org'])(
    'rejects %j',
    (email) => expect(isEmail(email)).toBe(false),
  )
})

describe('cardMissing', () => {
  it('asks for the first name and email before download', () => {
    expect(cardMissing(EMPTY)).toBe('To download, add your first name and your email address.')
    expect(cardMissing({ ...FILLED, firstName: ' ' })).toBe('To download, add your first name.')
    expect(cardMissing({ ...FILLED, email: 'jordan' })).toBe(
      'To download, add a full email address, like name@peopleforapause.org.',
    )
  })

  it('lets a card with a name and email download, title and area being optional', () => {
    expect(cardMissing(FILLED)).toBeNull()
    expect(cardMissing({ ...FILLED, lastName: '', title: '', area: '' })).toBeNull()
  })
})

describe('cards', () => {
  const box = boxFor()
  const inset = SAFE_MM * box.pxPerMm
  const safe = {
    left: box.bleedPx + inset,
    top: box.bleedPx + inset,
    right: box.width - box.bleedPx - inset,
    bottom: box.height - box.bleedPx - inset,
  }
  const minFont = MIN_CARD_PT * (25.4 / 72) * box.pxPerMm

  describe.each([
    ['blank', EMPTY],
    ['filled', FILLED],
    ['very long', LONG],
  ])('with %s details', (_, values) => {
    it.each(FACES)('keeps everything on the %s side inside the crop-safe area', (face) => {
      const { items } = layout(face, box, values)
      for (const item of items) {
        const e = extent(item)
        if (!e) continue
        const label = item.kind === 'text' ? item.text : item.kind
        expect(e.x0, label).toBeGreaterThanOrEqual(safe.left - 0.5)
        expect(e.x1, label).toBeLessThanOrEqual(safe.right + 0.5)
        expect(e.y0, label).toBeGreaterThanOrEqual(safe.top - 0.5)
        expect(e.y1, label).toBeLessThanOrEqual(safe.bottom + 0.5)
      }
    })

    it.each(FACES)('never prints text on the %s side below the smallest size', (face) => {
      const { items } = layout(face, box, values)
      for (const item of items) {
        if (item.kind === 'text')
          expect(item.size, item.text).toBeGreaterThanOrEqual(minFont - 0.01)
      }
    })

    it('keeps the Connect text clear of the QR panel', () => {
      const { items } = layout('connect', box, values)
      const panel = items.find((i) => i.kind === 'rect' && i.fill === '#FFFFFF')
      if (panel?.kind !== 'rect') throw new Error('no QR panel')
      const qr = items.find((i) => i.kind === 'qr')
      if (qr?.kind === 'qr') expect(qr.x).toBeGreaterThanOrEqual(panel.x)
      for (const item of items) {
        const e = extent(item)
        // The heading above the code is in the panel; everything else stays left of it.
        if (item.kind !== 'text' || !e || e.x0 >= panel.x) continue
        expect(e.x1, item.text).toBeLessThanOrEqual(panel.x)
      }
    })
  })

  it('prints the full email the volunteer typed, on any domain, with no fixed suffix', () => {
    const texts = (values: Values) =>
      layout('connect', box, values).items.flatMap((i) => (i.kind === 'text' ? [i.text] : []))
    expect(texts(FILLED)).toEqual(
      expect.arrayContaining(['Email me at', 'to connect in the', 'Asheville area']),
    )
    // Whole, or broken before the @.
    expect(texts(FILLED).join('')).toContain('jordan@peopleforapause.org')
    const other = texts({ ...FILLED, email: 'anne@pfp.example' })
    expect(other).toContain('anne@pfp.example')
    expect(other.join(' ')).not.toContain('peopleforapause.org')
  })

  it('ends the sentence "to connect" when there is no area', () => {
    const texts = layout('connect', box, { ...FILLED, area: '' }).items.flatMap((i) =>
      i.kind === 'text' ? [i.text] : [],
    )
    expect(texts).toContain('to connect')
    expect(texts.join(' ')).not.toContain('area')
  })

  it.each([
    'firstname.lastname@peopleforapause.org',
    'christopher.montgomery-wellington@pfp-dc.org',
    'a.very.long.personal.address.for.cards@some-long-provider-name.example.org',
  ])('fits the long address %s inside the card', (email) => {
    const { items } = layout('connect', box, { ...FILLED, email })
    const printed = items.flatMap((i) => (i.kind === 'text' ? [i.text] : [])).join('')
    expect(printed).toContain(email)
    for (const item of items) {
      const e = extent(item)
      if (!e) continue
      expect(e.x0).toBeGreaterThanOrEqual(safe.left - 0.5)
      expect(e.x1).toBeLessThanOrEqual(safe.right + 0.5)
      expect(e.y1).toBeLessThanOrEqual(safe.bottom + 0.5)
      if (item.kind === 'text') expect(item.size).toBeGreaterThanOrEqual(minFont - 0.01)
    }
  })

  it('shrinks a long email on its own, not the whole Connect card', () => {
    const sizeOf = (values: Values, text: string) => {
      const item = layout('connect', box, values).items.find(
        (i) => i.kind === 'text' && i.text === text,
      )
      return item?.kind === 'text' ? item.size : NaN
    }
    const long = { ...FILLED, email: LONG.email }
    const [local] = LONG.email.split('@')
    expect(sizeOf(long, 'Email me at')).toBeCloseTo(sizeOf(FILLED, 'Email me at'))
    expect(sizeOf(long, local)).toBeLessThan(sizeOf(FILLED, '@peopleforapause.org'))
  })

  it('breaks an email too long for one line before the @', () => {
    const { items } = layout('connect', box, LONG)
    const local = items.find((i) => i.kind === 'text' && LONG.email.startsWith(i.text + '@'))
    const domain = items.find((i) => i.kind === 'text' && i.text === '@peopleforapause.org')
    expect(local?.kind === 'text' && domain?.kind === 'text' && domain.y > local.y).toBe(true)
  })

  it('draws the QR code with the link it was given', () => {
    const { items } = layout('connect', box, FILLED)
    expect(items).toContainEqual(expect.objectContaining({ kind: 'qr', url: JOIN_URL }))
    // Big enough to scan easily: well over 2 cm.
    const qr = items.find((i) => i.kind === 'qr')
    expect(qr?.kind === 'qr' && qr.size / box.pxPerMm).toBeGreaterThan(30)
  })

  it('leaves the QR code out, and says so, when there is no link', () => {
    const { items, issues } = layout('connect', box, { ...FILLED, qr: '' })
    expect(items.some((i) => i.kind === 'qr')).toBe(false)
    expect(issues.map((i) => i.id)).toContain('card-no-qr')
  })

  it('prints the name with the first name bold and the last name regular', () => {
    const { items } = layout('name', box, FILLED)
    expect(items).toContainEqual(expect.objectContaining({ text: 'Jordan', font: 'display' }))
    expect(items).toContainEqual(
      expect.objectContaining({ text: 'Whitfield', font: 'displayLight' }),
    )
    expect(items).toContainEqual(expect.objectContaining({ text: 'Group lead', font: 'bodyLight' }))
  })

  it('prints the email once, on side 2, so it never repeats', () => {
    const texts = (face: CardFace) =>
      layout(face, box, FILLED).items.flatMap((i) => (i.kind === 'text' ? [i.text] : []))
    expect(texts('name').some((t) => t.includes('@'))).toBe(false)
    expect(texts('connect').join('')).toContain('jordan@peopleforapause.org')
  })

  it('leaves the name out of the preview until it is typed, with no lines to write on', () => {
    const { items } = layout('name', box, EMPTY)
    expect(items.some((i) => i.kind === 'text')).toBe(false)
    expect(items.map((i) => i.kind)).toEqual(['rect', 'rect', 'logo'])
  })

  it('breaks a long name onto two lines rather than shrinking it a long way', () => {
    const { items } = layout('name', box, LONG)
    const first = items.find((i) => i.kind === 'text' && i.text === LONG.firstName)
    const last = items.find((i) => i.kind === 'text' && i.text === LONG.lastName)
    expect(first?.kind === 'text' && last?.kind === 'text' && last.y > first.y).toBe(true)
  })

  it('warns when text has to be squeezed', () => {
    const { issues } = layout('connect', box, LONG)
    expect(issues.some((i) => i.id.startsWith('card-long'))).toBe(true)
    expect(layout('connect', box, FILLED).issues).toEqual([])
    expect(layout('name', box, FILLED).issues).toEqual([])
  })

  it("doesn't squeeze text that fits, though browsers measure tiny text roughly", () => {
    // Like a browser's canvas, which measures text at a pixel or two narrower than it draws it.
    const rough: CardMeasure = (text, size, font) =>
      fakeMeasure(text, size, font) * (size < 4 ? 0.8 : 1)
    for (const face of FACES) {
      const { items, issues } = layout(face, box, FILLED, rough)
      expect(issues, face).toEqual([])
      expect(items.filter((i) => i.kind === 'text' && i.maxWidth !== undefined)).toEqual([])
    }
  })

  it('leaves out a blank title', () => {
    const texts = layout('name', box, { ...FILLED, title: '' }).items.flatMap((i) =>
      i.kind === 'text' ? [i.text] : [],
    )
    expect(texts).toEqual(['Jordan', ' ', 'Whitfield'])
  })

  it('warns about a QR link that is not a web address, or too long to scan', () => {
    const ids = (qr: string) => layout('connect', box, { ...FILLED, qr }).issues.map((i) => i.id)
    expect(ids('peopleforapause org')).toContain('card-qr-link')
    expect(ids(`peopleforapause.org/${'ж'.repeat(120)}`)).toContain('card-qr-long')
    expect(ids(JOIN_URL)).toEqual([])
  })

  it('lays the preview out the same way at a smaller scale', () => {
    const small = cardBox(CARD_FORMAT, renderSize(CARD_FORMAT, { bleed: false }), 0.5)
    const { items } = layout('name', small, FILLED)
    const name = items.find((i) => i.kind === 'text' && i.text === 'Jordan')
    expect(name?.kind === 'text' && name.x).toBeGreaterThanOrEqual(SAFE_MM * small.pxPerMm)
  })
})

describe('card fonts', () => {
  // Canvas text in a face that isn't loaded is drawn in a fallback: every face is one of the two fonts.ts loads.
  it.each(['display', 'displayLight', 'bodyLight'] as const)(
    'draws %s text in a loaded face',
    (font) => {
      const css = cardFontCss(font, 10)
      expect(css.includes(`"${SANS_FAMILY}"`) || css.includes(`"${SERIF_FAMILY}"`)).toBe(true)
    },
  )
})
