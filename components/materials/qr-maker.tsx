'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { button } from '@/components/ui'
import { downloadCanvasPng, downloadText } from '@/lib/materials/export'
import { inlineFontCss, SANS_FAMILY } from '@/lib/materials/fonts'
import {
  isQrLink,
  QR_URL_MAX,
  qrFilenameStem,
  qrMinPrintMm,
  qrTarget,
  qrTooLong,
} from '@/lib/materials/qr'
import {
  captionFont,
  captionLayout,
  displayLink,
  type CaptionMeasure,
  type QrCaption,
} from '@/lib/materials/qrCaption'
import { qrShape, qrSvg } from '@/lib/materials/qrShape'
import { JOIN_URL, paintQr } from '@/lib/materials/templates'
import { INK, PAPER } from '@/lib/materials/themes'
import { Field, INPUT, Section, Status, Tick, useFonts } from './parts'

/** The preview's size, and the PNG's: big enough for print and slides. The SVG covers anything larger. */
const PREVIEW_SIZE = 1000
const PNG_SIZE = 2048

let measuring: CanvasRenderingContext2D | null = null
const measureCaption: CaptionMeasure = (kind, text, fontSize) => {
  measuring ??= document.createElement('canvas').getContext('2d')
  if (!measuring) return text.length * fontSize * 0.55
  measuring.font = captionFont(kind, fontSize)
  return measuring.measureText(text).width
}

/** The code with its caption below it, on white, `size` px wide. */
function paintCode(
  canvas: HTMLCanvasElement,
  target: string,
  size: number,
  logo: boolean,
  caption: QrCaption,
) {
  const layout = captionLayout(size, caption, measureCaption)
  canvas.width = size
  canvas.height = layout.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not supported in this browser')
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  paintQr(ctx, qrShape(target, size, logo), 0, 0, true)
  ctx.fillStyle = INK
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  for (const line of layout.lines) {
    ctx.font = captionFont(line.kind, line.fontSize)
    ctx.fillText(line.text, size / 2, line.baseline)
  }
  return layout
}

/**
 * The QR code generator (README, Materials): PauseAI's, by Harry Turnbull, for People for a
 * Pause. A code for any web address or email, with PFP's mark in the middle, as a PNG or an SVG.
 * A client component, since it draws in the browser (CLAUDE.md, Layout, 3).
 */
export function QrMaker() {
  const fonts = useFonts()
  const [url, setUrl] = useState(JOIN_URL)
  const [logo, setLogo] = useState(true)
  const [showLink, setShowLink] = useState(false)
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  // Accented and non-Latin letters take more room in a code, so a typed address can be too long to hold.
  const tooLong = isQrLink(url) && qrTooLong(qrTarget(url))
  const valid = isQrLink(url) && !tooLong
  const target = valid ? qrTarget(url) : ''
  const caption: QrCaption = useMemo(
    () => ({ label: label.trim(), link: showLink && target ? displayLink(target) : '' }),
    [label, showLink, target],
  )
  const modules = useMemo(() => (target ? qrShape(target, 100, false).modules : 0), [target])
  const [overflow, setOverflow] = useState(false)

  useEffect(() => {
    if (!target || fonts !== 'ready' || !canvas.current) return
    setOverflow(paintCode(canvas.current, target, PREVIEW_SIZE, logo, caption).overflow)
  }, [target, logo, caption, fonts])

  const stem = `pfp-qr-${qrFilenameStem(url)}`

  async function onPng() {
    setBusy(true)
    setMessage(null)
    try {
      const c = document.createElement('canvas')
      paintCode(c, target, PNG_SIZE, logo, caption)
      await downloadCanvasPng(c, `${stem}.png`)
    } catch {
      setMessage('Could not create the PNG. Try the SVG instead.')
    } finally {
      setBusy(false)
    }
  }

  async function onSvg() {
    setMessage(null)
    try {
      const hasCaption = Boolean(caption.label || caption.link)
      const svg = qrSvg(qrShape(target, PREVIEW_SIZE, logo), {
        background: PAPER,
        roundedPanel: false,
        caption: captionLayout(PREVIEW_SIZE, caption, measureCaption),
        // The caption's font goes into the file, so the text looks the same wherever it is opened.
        fontCss: hasCaption ? await inlineFontCss(SANS_FAMILY) : undefined,
      })
      downloadText(svg, `${stem}.svg`, 'image/svg+xml')
    } catch {
      setMessage('Could not load the font for the text. Check your connection and try again.')
    }
  }

  const ready = Boolean(target) && fonts === 'ready' && !busy
  // The smallest width that scans from arm's length, in inches.
  const minInches = Math.ceil((qrMinPrintMm(modules) / 25.4) * 10) / 10

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
      <div className="flex flex-col items-center gap-4">
        {target ? (
          <canvas
            ref={canvas}
            aria-label={`QR code that opens ${displayLink(target)}`}
            data-testid="qr-preview"
            className="block h-auto w-full max-w-[420px] rounded-control border border-line"
          />
        ) : (
          <div className="grid aspect-square w-full max-w-[420px] place-items-center rounded-control border border-dashed border-line-dashed text-muted">
            No code yet
          </div>
        )}
        {target && (
          <p className="text-center text-[15px] text-muted">
            Opens {displayLink(target)} · Print it at least {minInches} in wide.
          </p>
        )}
        {target && modules >= 53 && (
          <p className="text-center text-[15px] text-muted">
            A shorter link makes a less dense code, which scans more easily.
          </p>
        )}
        {overflow && (
          <Status>The text under the code is too long. Shorten the label or the link.</Status>
        )}
      </div>

      <div className="flex flex-col gap-7 panel p-[18px] sm:p-6">
        <Section title="Your code">
          <Field id="qr-url" label="Web address or email">
            <input
              id="qr-url"
              className={INPUT}
              type="text"
              inputMode="url"
              autoComplete="off"
              maxLength={QR_URL_MAX}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-invalid={url.trim() !== '' && !valid}
            />
          </Field>
          {tooLong ? (
            <Status>That address is too long for a code with the logo. Try a shorter link.</Status>
          ) : (
            url.trim() !== '' &&
            !valid && (
              <Status>That does not look like a web address. Try something like {JOIN_URL}.</Status>
            )
          )}
          <Tick checked={logo} onChange={setLogo}>
            PFP logo in the middle
          </Tick>
          <Tick checked={showLink} onChange={setShowLink}>
            The link under the code
          </Tick>
          <Field id="qr-label" label="Label under the code" optional>
            <input
              id="qr-label"
              className={INPUT}
              type="text"
              autoComplete="off"
              maxLength={60}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </Field>
        </Section>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className={button.primary}
            disabled={!ready}
            onClick={() => void onPng()}
            data-testid="download-qr-png"
          >
            {busy ? 'Making the image…' : 'Download PNG'}
          </button>
          <button
            type="button"
            className={button.secondary}
            disabled={!ready}
            onClick={() => void onSvg()}
          >
            Download SVG
          </button>
        </div>
        {message && <Status>{message}</Status>}
      </div>
    </div>
  )
}
