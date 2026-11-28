import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { button } from '@/components/ui'
import {
  CARD_FIELDS,
  CARD_SIDES,
  cardDefaults,
  cardMissing,
  type CardFace,
} from '@/lib/materials/businessCards'
import { cardPreviewCanvas, renderCardFace } from '@/lib/materials/cardRender'
import { downloadCanvasPdf, downloadCanvasPng, exportFilename } from '@/lib/materials/export'
import { BLEED_MM, CARD_FORMAT, formatDimensionLabel } from '@/lib/materials/formats'
import { sameIssues, type LintIssue } from '@/lib/materials/lint'
import type { Values } from '@/lib/materials/templates'
import { getTheme } from '@/lib/materials/themes'
import { wordmark } from '@/lib/materials/wordmark'
import { CharCount, Checks, Field, INPUT, QUIET, Section, Status } from './parts'

const PREVIEW_MAX_SIDE = 900

/** The fields whose input is not plain text, so phones offer the right keyboard. */
const INPUT_TYPES: Record<string, string> = { email: 'email', phone: 'tel' }

/**
 * Business cards (the materials maker's second mode): both sides of a US card, their preview
 * beside the details, a print PDF of both sides with bleed, and a PNG of both to share.
 */
export function CardStudio({
  fontsReady,
  head,
}: {
  fontsReady: boolean
  head: (action: ReactNode) => ReactNode
}) {
  /** Only what the volunteer typed; the rest are the defaults. */
  const [edited, setEdited] = useState<Values>({})
  const [issues, setIssues] = useState<LintIssue[]>([])
  const [busy, setBusy] = useState<'png' | 'pdf' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const canvases = useRef<(HTMLCanvasElement | null)[]>([])

  const values = useMemo(() => ({ ...cardDefaults(), ...edited }), [edited])
  // The Navy style's wordmark, white, for side 2's red top bar, and the White style's for side 1's white.
  const logo = useMemo(
    () => (fontsReady ? wordmark(getTheme('navy').wordmark) : null),
    [fontsReady],
  )
  const logoOnPaper = useMemo(
    () => (fontsReady ? wordmark(getTheme('white').wordmark) : null),
    [fontsReady],
  )
  // The email is required: the downloads wait for it, and say what is missing.
  const missing = cardMissing(values)
  const ready = !busy && !missing && Boolean(logo && logoOnPaper)

  // The live preview of both sides, redrawn whenever anything changes.
  useEffect(() => {
    if (!logo || !logoOnPaper) return
    const found: LintIssue[] = []
    CARD_SIDES.forEach(({ face }, i) => {
      const canvas = canvases.current[i]
      if (!canvas) return
      const result = renderCardFace(canvas, {
        format: CARD_FORMAT,
        face,
        values,
        logo,
        logoOnPaper,
        maxSide: PREVIEW_MAX_SIDE,
      })
      for (const issue of result.issues)
        if (!found.some((f) => f.id === issue.id)) found.push(issue)
    })
    setIssues((before) => (sameIssues(before, found) ? before : found))
  }, [logo, logoOnPaper, values])

  function side(face: CardFace, bleed: boolean): HTMLCanvasElement {
    const c = document.createElement('canvas')
    renderCardFace(c, {
      format: CARD_FORMAT,
      face,
      values,
      logo: logo!,
      logoOnPaper: logoOnPaper!,
      bleed,
    })
    return c
  }

  async function download(kind: 'png' | 'pdf') {
    setBusy(kind)
    setMessage(null)
    try {
      if (kind === 'pdf') {
        const pages = CARD_SIDES.map(({ face }) => side(face, true))
        await downloadCanvasPdf(
          pages,
          CARD_FORMAT,
          BLEED_MM,
          exportFilename(['business-card'], 'pdf'),
        )
      } else {
        const [one, two] = CARD_SIDES.map(({ face }) => side(face, false))
        await downloadCanvasPng(
          cardPreviewCanvas(one, two),
          exportFilename(['business-card'], 'png'),
        )
      }
    } catch {
      setMessage(
        kind === 'pdf' ? 'Could not create the PDF. Try again.' : 'Could not create the image.',
      )
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      {head(
        <button
          type="button"
          className={button.primary}
          disabled={!ready}
          onClick={() => void download('pdf')}
          data-testid="download-card-pdf"
        >
          {busy === 'pdf' ? 'Making the PDF…' : 'Download print PDF'}
        </button>,
      )}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
        <div className="flex flex-col gap-4 lg:sticky lg:top-24">
          <div className="grid gap-4 sm:grid-cols-2">
            {CARD_SIDES.map(({ face, label }, i) => (
              <figure key={face} className="flex flex-col gap-1.5">
                <canvas
                  ref={(el) => {
                    canvases.current[i] = el
                  }}
                  aria-label={`${label} of the business card`}
                  hidden={!logo}
                  data-testid={`card-${face}`}
                  className="block h-auto w-full rounded-control border border-line"
                />
                <figcaption className="text-center text-[15px] text-muted">{label}</figcaption>
              </figure>
            ))}
            {!logo && <p className="text-muted">Loading…</p>}
          </div>
          <p className="text-center text-[15px] text-muted">
            {CARD_FORMAT.label} · {formatDimensionLabel(CARD_FORMAT)}
          </p>
          <Checks issues={issues} />
          {missing && <Status>{missing}</Status>}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={`${QUIET} disabled:cursor-default disabled:text-muted disabled:no-underline`}
              disabled={!ready}
              onClick={() => void download('png')}
            >
              {busy === 'png' ? 'Making the image…' : 'Download PNG'}
            </button>
          </div>
          {message && <Status>{message}</Status>}
        </div>

        <div className="flex flex-col gap-7 panel p-[18px] sm:p-6">
          <Section title="Your details">
            {CARD_FIELDS.map((field) => {
              const id = `card-${field.key}`
              const value = values[field.key] ?? ''
              return (
                <Field key={id} id={id} label={field.label} optional={field.optional}>
                  <input
                    id={id}
                    className={INPUT}
                    type={INPUT_TYPES[field.key] ?? 'text'}
                    maxLength={field.maxLength}
                    required={field.required}
                    value={value}
                    onChange={(e) => setEdited((all) => ({ ...all, [field.key]: e.target.value }))}
                  />
                  <CharCount value={value} max={field.maxLength} />
                </Field>
              )
            })}
            <button type="button" className={`${QUIET} w-fit`} onClick={() => setEdited({})}>
              Clear my details
            </button>
          </Section>
        </div>
      </div>
    </>
  )
}
