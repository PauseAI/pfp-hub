import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { button } from '@/components/ui'
import {
  clampHeadlineScale,
  HEADLINE_SCALE_MAX,
  HEADLINE_SCALE_MIN,
  HEADLINE_SCALE_STEP,
  MAX_PARTNER_LOGOS,
  QR_SIZES,
  type QrSize,
} from '@/lib/materials/design'
import { downloadCanvasPdf, downloadCanvasPng, exportFilename } from '@/lib/materials/export'
import {
  BLEED_MM,
  DEFAULT_FORMAT_ID,
  FORMAT_GROUPS,
  FORMATS,
  formatDimensionLabel,
  getFormat,
  previewStyle,
  renderSize,
  type PrintFormat,
} from '@/lib/materials/formats'
import { sameIssues, type LintIssue } from '@/lib/materials/lint'
import {
  DEFAULT_PHOTO_VIEW,
  MAX_ZOOM,
  panPhoto,
  zoomPhoto,
  type PhotoView,
} from '@/lib/materials/photoTransform'
import {
  MAX_QR_CODES,
  QR_LABEL_MAX,
  QR_URL_MAX,
  qrPlan,
  usableQrCodes,
  type QrCode,
} from '@/lib/materials/qr'
import { fileToDrawable, renderDesign, type RenderOptions } from '@/lib/materials/render'
import {
  BACK,
  DEFAULT_TEMPLATE_ID,
  defaultValues,
  firstQrCode,
  getTemplate,
  LOGO_COVER_TITLE_CHARS,
  TEMPLATES,
  type Drawable,
  type Values,
} from '@/lib/materials/templates'
import { CLEAR_PHOTO_WORDMARK, DEFAULT_THEME_ID, getTheme, THEMES } from '@/lib/materials/themes'
import { wordmark } from '@/lib/materials/wordmark'
import {
  CharCount,
  Checks,
  Chips,
  Field,
  FilePick,
  INPUT,
  QUIET,
  Section,
  Status,
  Tick,
} from './parts'

/** The preview is drawn at most this big, and scaled down to the column by the browser. */
const PREVIEW_MAX_SIDE = 1400
/** Checks that mean the title size nudge may help. */
const TITLE_ISSUES = ['text-overflow', 'title-small']

type Named = { drawable: Drawable; name: string }

/**
 * Single image (the materials maker's first mode): a design in one format, its preview beside its
 * controls, redrawn as anything changes, with its checks and its downloads; a print format also
 * with a back side, when asked. Everything stays in the browser: an uploaded photo or logo is read
 * there and never sent. `head` is the page's head, with the main download as its call to action.
 */
export function DesignStudio({
  fontsReady,
  head,
}: {
  fontsReady: boolean
  head: (action: ReactNode) => ReactNode
}) {
  const [formatId, setFormatId] = useState(DEFAULT_FORMAT_ID)
  const [templateId, setTemplateId] = useState(DEFAULT_TEMPLATE_ID)
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID)
  // Each layout keeps its own text and QR codes, so switching layouts and back loses nothing.
  const [valuesByTemplate, setValuesByTemplate] = useState<Record<string, Values>>({})
  const [qrByTemplate, setQrByTemplate] = useState<Record<string, QrCode[]>>({})
  const [qrSize, setQrSize] = useState<QrSize>('m')
  // QR codes on a screen format (social posts), where they are left out unless asked for.
  const [screenQr, setScreenQr] = useState(false)
  const [photo, setPhoto] = useState<Named | null>(null)
  // A crop belongs to the photo it was set on, so a new photo starts centred and unzoomed.
  const [crop, setCrop] = useState<{ photo: Drawable | null; view: PhotoView }>({
    photo: null,
    view: DEFAULT_PHOTO_VIEW,
  })
  const [photoClear, setPhotoClear] = useState(false)
  const [coverTitle, setCoverTitle] = useState(true)
  const [partnerLogos, setPartnerLogos] = useState<Named[]>([])
  const [headlineScale, setHeadlineScale] = useState(1)
  // A print format's back side: asked for, and what was typed for it.
  const [backAsked, setBackAsked] = useState(false)
  const [backEdited, setBackEdited] = useState<Values>({})
  const [issues, setIssues] = useState<LintIssue[]>([])
  const [busy, setBusy] = useState<'png' | 'back' | 'pdf' | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const backCanvas = useRef<HTMLCanvasElement>(null)

  const format = getFormat(formatId)
  const template = getTemplate(templateId)
  const theme = getTheme(themeId)
  const values: Values = useMemo(
    () => ({ ...defaultValues(template), ...valuesByTemplate[template.id] }),
    [template, valuesByTemplate],
  )
  // Until its codes are changed, a print design of a layout that starts with a code has one to its web address.
  const qrCodes = useMemo(
    () =>
      qrByTemplate[template.id] ??
      (template.startsWithQr && format.kind === 'print' ? [firstQrCode(template, values)] : []),
    [qrByTemplate, template, values, format.kind],
  )
  const current = photo?.drawable ?? null
  const photoView = crop.photo === current ? crop.view : DEFAULT_PHOTO_VIEW
  const logo = useMemo(() => (fontsReady ? wordmark(theme.wordmark) : null), [fontsReady, theme])
  const ready = Boolean(logo) && !busy
  const withBack = format.kind === 'print' && backAsked
  // The back has the front's local group too.
  const backValues: Values = useMemo(
    () => ({ ...defaultValues(BACK), ...backEdited, group: values.group ?? '' }),
    [backEdited, values.group],
  )

  // Why QR codes are hidden or trimmed on this format, shown below them.
  const qrReason = useMemo(() => {
    const size = renderSize(format)
    return qrPlan({
      width: size.width,
      height: size.height,
      dpi: size.dpi,
      urls: usableQrCodes(qrCodes).map((c) => c.url),
      sizePref: qrSize,
    }).reason
  }, [format, qrCodes, qrSize])

  // What the preview and the downloads draw: null until the fonts, and so the wordmark, have loaded.
  const drawn: RenderOptions | null = useMemo(
    () =>
      logo && {
        format,
        template,
        theme,
        values,
        logo,
        photo: current,
        photoSettings: photoView,
        qrCodes,
        qrSize,
        photoClear,
        coverTitle,
        clearPhotoLogo: wordmark(CLEAR_PHOTO_WORDMARK),
        screenQr,
        headlineScale,
        partnerLogos: partnerLogos.map((l) => l.drawable),
      },
    [
      logo,
      format,
      template,
      theme,
      values,
      current,
      photoView,
      qrCodes,
      qrSize,
      photoClear,
      coverTitle,
      screenQr,
      headlineScale,
      partnerLogos,
    ],
  )

  // What the back draws: the front's style, wordmark and partner logos, with its own words and no photo.
  const drawnBack: RenderOptions | null = useMemo(
    () =>
      drawn && withBack
        ? {
            ...drawn,
            template: BACK,
            values: backValues,
            photo: null,
            qrCodes: [],
            headlineScale: 1,
          }
        : null,
    [drawn, withBack, backValues],
  )

  // The live preview and its checks, redrawn whenever anything it draws changes.
  useEffect(() => {
    if (!drawn || !canvas.current) return
    const found = renderDesign(canvas.current, {
      ...drawn,
      maxSide: PREVIEW_MAX_SIDE,
      lint: true,
    }).issues
    if (drawnBack && backCanvas.current) {
      const onBack = renderDesign(backCanvas.current, {
        ...drawnBack,
        maxSide: PREVIEW_MAX_SIDE,
        lint: true,
      }).issues
      for (const issue of onBack)
        found.push({ ...issue, id: `back-${issue.id}`, message: `Back: ${issue.message}` })
    }
    setIssues((before) => (sameIssues(before, found) ? before : found))
  }, [drawn, drawnBack])

  function setValue(key: string, value: string) {
    setValuesByTemplate((all) => ({
      ...all,
      [template.id]: { ...defaultValues(template), ...all[template.id], [key]: value },
    }))
  }

  function setQrCodes(update: (codes: QrCode[]) => QrCode[]) {
    setQrByTemplate((all) => ({ ...all, [template.id]: update(all[template.id] ?? qrCodes) }))
  }

  // The first code opens the design's own web address, since that is almost always where it should go.
  // Later codes start blank, so two codes never quietly point at the same place.
  function addQr() {
    const code = qrCodes.length > 0 ? { label: '', url: '' } : firstQrCode(template, values)
    setQrCodes((codes) => [...codes, code])
    setScreenQr(true)
  }

  const setPhotoView = useCallback(
    (update: (view: PhotoView) => PhotoView) =>
      setCrop((c) => ({
        photo: current,
        view: update(c.photo === current ? c.view : DEFAULT_PHOTO_VIEW),
      })),
    [current],
  )

  async function readFile(file: File, take: (named: Named) => void, failure: string) {
    setMessage(null)
    try {
      take({ drawable: await fileToDrawable(file), name: file.name })
    } catch {
      setMessage(failure)
    }
  }

  async function download(kind: 'png' | 'back' | 'pdf') {
    if (!drawn) return
    setBusy(kind)
    setMessage(null)
    const name = [template.id, format.id, theme.id]
    try {
      const c = document.createElement('canvas')
      if (kind === 'png') {
        renderDesign(c, drawn)
        await downloadCanvasPng(c, exportFilename(name, 'png'))
      } else if (kind === 'back' && drawnBack) {
        renderDesign(c, drawnBack)
        await downloadCanvasPng(c, exportFilename([...name, 'back'], 'png'))
      } else {
        // Two pages when the back is asked for: the front, then the back.
        renderDesign(c, { ...drawn, bleed: true })
        const pages = [c]
        if (drawnBack) {
          const b = document.createElement('canvas')
          renderDesign(b, { ...drawnBack, bleed: true })
          pages.push(b)
        }
        await downloadCanvasPdf(
          pages,
          format as PrintFormat,
          BLEED_MM,
          exportFilename(drawnBack ? [...name, 'two-sided'] : name, 'pdf'),
        )
      }
    } catch {
      setMessage(
        kind === 'pdf'
          ? 'Could not create the PDF. Try again, or download the PNG instead.'
          : 'Could not create the image. Try a smaller format.',
      )
    } finally {
      setBusy(null)
    }
  }

  const gestures = usePhotoGestures(canvas, current, photoView, setPhotoView)
  const titleFlagged = issues.some((i) => TITLE_ISSUES.includes(i.id))
  const shownAt = previewStyle(format)?.width

  // The main download, the page's call to action: a print format's PDF, else the PNG.
  const main =
    format.kind === 'print' ? (
      <button
        type="button"
        className={button.primary}
        disabled={!ready}
        onClick={() => void download('pdf')}
        data-testid="download-pdf"
      >
        {busy === 'pdf' ? 'Making the PDF…' : 'Download print PDF'}
      </button>
    ) : (
      <button
        type="button"
        className={button.primary}
        disabled={!ready}
        onClick={() => void download('png')}
        data-testid="download-png"
      >
        {busy === 'png' ? 'Making the image…' : 'Download PNG'}
      </button>
    )
  const preview = `block h-auto max-w-full rounded-control border border-line ${withBack ? 'max-h-[40vh] lg:max-h-[calc(100vh-330px)]' : 'max-h-[45vh] lg:max-h-[calc(100vh-280px)]'}`

  return (
    <>
      {head(main)}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
        <div className="flex flex-col gap-4 lg:sticky lg:top-24">
          <div className={`flex min-h-[200px] justify-center ${withBack ? 'gap-4' : ''}`}>
            <figure className="flex min-w-0 flex-col items-center gap-1.5">
              <canvas
                ref={canvas}
                aria-label={`Preview of the ${format.label}`}
                hidden={!logo}
                data-testid="preview"
                className={`${preview} w-auto ${photo ? 'cursor-grab touch-none select-none active:cursor-grabbing' : ''}`}
                style={shownAt ? { width: shownAt } : undefined}
                {...gestures}
              />
              {withBack && logo && (
                <figcaption className="text-[15px] text-muted">Front</figcaption>
              )}
            </figure>
            {withBack && (
              <figure className="flex min-w-0 flex-col items-center gap-1.5">
                <canvas
                  ref={backCanvas}
                  aria-label={`Preview of the back of the ${format.label}`}
                  hidden={!logo}
                  data-testid="preview-back"
                  className={`${preview} w-auto`}
                />
                {logo && <figcaption className="text-[15px] text-muted">Back</figcaption>}
              </figure>
            )}
            {!logo && <p className="grid place-items-center text-muted">Loading…</p>}
          </div>
          <p className="text-center text-[15px] text-muted">
            {format.label} · {formatDimensionLabel(format)}
          </p>
          <Checks issues={issues} />
          {format.kind === 'print' && (
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <button
                type="button"
                className={`${QUIET} disabled:cursor-default disabled:text-muted disabled:no-underline`}
                disabled={!ready}
                onClick={() => void download('png')}
                data-testid="download-png"
              >
                {busy === 'png' ? 'Making the image…' : withBack ? 'Front as PNG' : 'Download PNG'}
              </button>
              {withBack && (
                <button
                  type="button"
                  className={`${QUIET} disabled:cursor-default disabled:text-muted disabled:no-underline`}
                  disabled={!ready}
                  onClick={() => void download('back')}
                  data-testid="download-back-png"
                >
                  {busy === 'back' ? 'Making the image…' : 'Back as PNG'}
                </button>
              )}
            </div>
          )}
          {message && <Status>{message}</Status>}
        </div>

        <div className="flex flex-col gap-7 panel p-[18px] sm:p-6">
          <Section title="Format">
            <Field id="format" label="Where it will be used">
              <select
                id="format"
                className={INPUT}
                value={formatId}
                onChange={(e) => setFormatId(e.target.value)}
              >
                {FORMAT_GROUPS.map((group) => (
                  <optgroup key={group} label={group}>
                    {FORMATS.filter((f) => f.group === group).map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label} ({formatDimensionLabel(f)})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </Field>
            {format.kind === 'digital' && format.logoCover && (
              <>
                <Tick checked={coverTitle} onChange={setCoverTitle}>
                  Show the title on the Luma cover (up to {LOGO_COVER_TITLE_CHARS} characters)
                </Tick>
                {photo && (
                  <Tick checked={photoClear} onChange={setPhotoClear}>
                    Leave the photo clear, with no colour over it
                  </Tick>
                )}
              </>
            )}
          </Section>

          <Section title="Layout">
            <Chips
              name="layout"
              legend="Layout"
              options={TEMPLATES.map((t) => ({ id: t.id, label: t.label }))}
              value={template.id}
              onChange={setTemplateId}
            />
          </Section>

          <Section title="Style">
            <Chips
              name="style"
              legend="Style"
              options={THEMES.map((t) => ({
                id: t.id,
                label: (
                  <>
                    <span
                      aria-hidden="true"
                      className="inline-flex h-5 w-8 items-end rounded-tag border border-line p-[3px]"
                      style={{ backgroundColor: t.bg }}
                    >
                      <span
                        className="block h-1.5 w-1/2 rounded-full"
                        style={{ backgroundColor: t.accent }}
                      />
                    </span>
                    {t.label}
                  </>
                ),
              }))}
              value={theme.id}
              onChange={setThemeId}
            />
          </Section>

          <Section title="Text">
            {template.fields.map((field) => {
              const id = `${template.id}-${field.key}`
              const value = values[field.key] ?? ''
              const input = {
                id,
                value,
                className: INPUT,
                onChange: (e: { target: { value: string } }) => setValue(field.key, e.target.value),
              }
              return (
                <Field key={id} id={id} label={field.label} optional={field.optional}>
                  {field.kind === 'textarea' ? (
                    <textarea
                      {...input}
                      rows={2}
                      maxLength={field.maxLength}
                      className={`${INPUT} field-sizing-content resize-y`}
                    />
                  ) : field.kind === 'date' || field.kind === 'time' ? (
                    <input {...input} type={field.kind} />
                  ) : (
                    <input {...input} type="text" maxLength={field.maxLength} />
                  )}
                  <CharCount value={value} max={field.maxLength} />
                  {field.key === 'headline' && (
                    <TitleSize
                      value={headlineScale}
                      onChange={setHeadlineScale}
                      open={titleFlagged}
                    />
                  )}
                </Field>
              )
            })}
          </Section>

          <Section title="QR codes">
            {qrCodes.map((code, i) => (
              <div key={i} className="flex items-start gap-2" data-testid="qr-row">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <input
                    className={INPUT}
                    type="text"
                    aria-label={`QR code ${i + 1}: label`}
                    placeholder="Label under the code"
                    maxLength={QR_LABEL_MAX}
                    value={code.label}
                    onChange={(e) =>
                      setQrCodes((codes) =>
                        codes.map((c, j) => (j === i ? { ...c, label: e.target.value } : c)),
                      )
                    }
                  />
                  <input
                    className={INPUT}
                    type="text"
                    aria-label={`QR code ${i + 1}: web address`}
                    placeholder="Web address"
                    maxLength={QR_URL_MAX}
                    value={code.url}
                    onChange={(e) =>
                      setQrCodes((codes) =>
                        codes.map((c, j) => (j === i ? { ...c, url: e.target.value } : c)),
                      )
                    }
                  />
                </div>
                <button
                  type="button"
                  className={button.tool}
                  aria-label={`Remove QR code ${i + 1}`}
                  onClick={() => setQrCodes((codes) => codes.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              </div>
            ))}
            {qrCodes.length < MAX_QR_CODES && (
              <button
                type="button"
                className={`${button.tool} w-fit`}
                onClick={addQr}
                data-testid="add-qr"
              >
                {qrCodes.length === 0 ? 'Add a QR code' : 'Add another'}
              </button>
            )}
            {qrCodes.length > 0 && (
              <>
                <Chips
                  name="qr-size"
                  legend="QR code size"
                  options={QR_SIZES}
                  value={qrSize}
                  onChange={setQrSize}
                />
                {format.kind === 'digital' && format.screen && (
                  <Tick checked={screenQr} onChange={setScreenQr}>
                    Show the QR codes on the {format.label}
                  </Tick>
                )}
                {qrReason && (screenQr || format.kind === 'print' || !format.screen) && (
                  <p className="text-[15px] text-muted">{qrReason}</p>
                )}
              </>
            )}
          </Section>

          <Section title="Photo">
            <FilePick
              label={photo ? 'Another photo' : 'Upload a photo'}
              accept="image/*"
              onFile={(file) =>
                void readFile(file, setPhoto, 'Could not read that image. Try a JPG or PNG.')
              }
            />
            {photo && (
              <>
                <p className="flex flex-wrap items-baseline gap-x-3 text-[15px]">
                  <span className="min-w-0 break-all">{photo.name}</span>
                  <button type="button" className={QUIET} onClick={() => setPhoto(null)}>
                    Remove
                  </button>
                </p>
                <Crop
                  view={photoView}
                  onChange={(patch) => setPhotoView((v) => ({ ...v, ...patch }))}
                />
              </>
            )}
          </Section>

          <Section title="Partner logos">
            {partnerLogos.map((l, i) => (
              <p
                key={`${l.name}-${i}`}
                className="flex flex-wrap items-baseline gap-x-3 text-[15px]"
              >
                <span className="min-w-0 break-all">{l.name}</span>
                <button
                  type="button"
                  className={QUIET}
                  onClick={() => setPartnerLogos((all) => all.filter((_, j) => j !== i))}
                >
                  Remove
                </button>
              </p>
            ))}
            {partnerLogos.length < MAX_PARTNER_LOGOS && (
              <FilePick
                label="Upload a logo"
                accept="image/png,image/jpeg,image/webp"
                onFile={(file) =>
                  void readFile(
                    file,
                    (logo) => setPartnerLogos((all) => [...all, logo].slice(0, MAX_PARTNER_LOGOS)),
                    'Could not read that logo. Try a PNG with a transparent background.',
                  )
                }
              />
            )}
          </Section>

          {format.kind === 'print' && (
            <Section title="Back side">
              <Tick checked={backAsked} onChange={setBackAsked}>
                Print a back side
              </Tick>
              {backAsked &&
                BACK.fields.map((field) => {
                  const id = `back-${field.key}`
                  const value = backValues[field.key] ?? ''
                  return (
                    <Field key={id} id={id} label={field.label} optional={field.optional}>
                      {field.kind === 'textarea' ? (
                        <textarea
                          id={id}
                          value={value}
                          rows={field.key === 'sub' ? 4 : 2}
                          maxLength={field.maxLength}
                          className={`${INPUT} field-sizing-content resize-y`}
                          onChange={(e) =>
                            setBackEdited((all) => ({ ...all, [field.key]: e.target.value }))
                          }
                        />
                      ) : (
                        <input
                          id={id}
                          type="text"
                          value={value}
                          maxLength={field.maxLength}
                          className={INPUT}
                          onChange={(e) =>
                            setBackEdited((all) => ({ ...all, [field.key]: e.target.value }))
                          }
                        />
                      )}
                      <CharCount value={value} max={field.maxLength} />
                    </Field>
                  )
                })}
            </Section>
          )}
        </div>
      </div>
    </>
  )
}

/** The title size nudge, for when automatic sizing gets it wrong: open when the checks flag the title. */
function TitleSize({
  value,
  onChange,
  open,
}: {
  value: number
  onChange: (value: number) => void
  open: boolean
}) {
  return (
    <details className="text-[15px]" open={open || value !== 1 || undefined}>
      <summary className="cursor-pointer font-semibold">Adjust title size</summary>
      <div className="mt-2 flex items-center gap-2" role="group" aria-label="Title size">
        <button
          type="button"
          className={button.tool}
          aria-label="Smaller title"
          disabled={value <= HEADLINE_SCALE_MIN}
          onClick={() => onChange(clampHeadlineScale(value - HEADLINE_SCALE_STEP))}
        >
          −
        </button>
        <span className="min-w-24 text-center" aria-live="polite">
          {value === 1 ? 'Automatic' : `${Math.round(value * 100)}%`}
        </span>
        <button
          type="button"
          className={button.tool}
          aria-label="Bigger title"
          disabled={value >= HEADLINE_SCALE_MAX}
          onClick={() => onChange(clampHeadlineScale(value + HEADLINE_SCALE_STEP))}
        >
          +
        </button>
        {value !== 1 && (
          <button type="button" className={QUIET} onClick={() => onChange(1)}>
            Automatic
          </button>
        )}
      </div>
    </details>
  )
}

/** Zoom and position sliders: what dragging, scrolling and pinching the preview do, from a keyboard. */
function Crop({
  view,
  onChange,
}: {
  view: PhotoView
  onChange: (patch: Partial<PhotoView>) => void
}) {
  const sliders: { key: keyof PhotoView; label: string; min: number; max: number; step: number }[] =
    [
      { key: 'zoom', label: 'Zoom', min: 1, max: MAX_ZOOM, step: 0.05 },
      { key: 'focalX', label: 'Left / right', min: 0, max: 1, step: 0.01 },
      { key: 'focalY', label: 'Up / down', min: 0, max: 1, step: 0.01 },
    ]
  return (
    <details className="text-[15px]">
      <summary className="cursor-pointer font-semibold">Crop</summary>
      {sliders.map((s) => (
        <label key={s.key} className="mt-2 grid grid-cols-[7rem_1fr] items-center gap-3">
          <span>{s.label}</span>
          <input
            type="range"
            min={s.min}
            max={s.max}
            step={s.step}
            value={view[s.key]}
            onChange={(e) => onChange({ [s.key]: Number(e.target.value) })}
            className="w-full accent-ink"
          />
        </label>
      ))}
    </details>
  )
}

/**
 * Drag to move the photo, pinch or scroll to zoom it, on the preview. `setView` gets an updater,
 * so fast gestures never work from a stale view. Returns the canvas's pointer handlers.
 */
function usePhotoGestures(
  canvas: RefObject<HTMLCanvasElement | null>,
  photo: Drawable | null,
  view: PhotoView,
  setView: (update: (view: PhotoView) => PhotoView) => void,
) {
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)

  // Scroll wheel and trackpad pinch zoom the photo: a listener that is not passive, to stop the page scrolling.
  useEffect(() => {
    const c = canvas.current
    if (!c || !photo) return
    const img = { w: photo.width, h: photo.height }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = c.getBoundingClientRect()
      const k = c.width / rect.width
      const anchor = { x: (e.clientX - rect.left) * k, y: (e.clientY - rect.top) * k }
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      const factor = Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0015))
      setView((v) => zoomPhoto(img, { w: c.width, h: c.height }, v, v.zoom * factor, anchor))
    }
    c.addEventListener('wheel', onWheel, { passive: false })
    return () => c.removeEventListener('wheel', onWheel)
  }, [canvas, photo, setView])

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>) {
    if (!photo) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: view.zoom }
    }
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>) {
    const c = e.currentTarget
    const prev = pointers.current.get(e.pointerId)
    if (!photo || !prev) return
    const next = { x: e.clientX, y: e.clientY }
    pointers.current.set(e.pointerId, next)
    const img = { w: photo.width, h: photo.height }
    const box = { w: c.width, h: c.height }
    const rect = c.getBoundingClientRect()
    const k = c.width / rect.width
    if (pointers.current.size === 1) {
      setView((v) => panPhoto(img, box, v, (next.x - prev.x) * k, (next.y - prev.y) * k))
    } else if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      const mid = { x: ((a.x + b.x) / 2 - rect.left) * k, y: ((a.y + b.y) / 2 - rect.top) * k }
      const zoom = (pinch.current.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.current.dist
      setView((v) => zoomPhoto(img, box, v, zoom, mid))
    }
  }

  function onPointerEnd(e: PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(e.pointerId)
    pinch.current = null
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: onPointerEnd,
    onPointerCancel: onPointerEnd,
  }
}
