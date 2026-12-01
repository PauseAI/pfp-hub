'use client'

import { useState, type ReactNode } from 'react'

// "Create from template" (P 15.4; the project ",create hub v2", Spec 14.4), the first field of
// the form that creates a project: picking a template fills in the form as one picks, its name,
// description and kind replacing what was written there (which the line below the label says),
// and shows below the list what the template brings along. Each template is named with its
// kind, Collab or Quest, and a hidden one, which shows to whoever manages it alone, with
// "Hidden" (since 2026-11-28: the project ",get protest project template live on the hub", Spec
// 14 and 14.6). `picked` is picked from the start, the form filled in with it on the server
// ("Use this template", Spec 14.5 there). A client component, for filling in the form in place
// (CLAUDE.md, Layout, 7). Without a script the template is sent with the form all the same, and
// the project is made from it, with its kind.

export type TemplateChoice = {
  slug: string
  name: string
  kind: 'quest' | 'collab'
  /** What its kind is called: "Collab" or "Quest". */
  kindName: string
  hidden: boolean
  description: string
  /** Its line, its steps or tasks and its resources, rendered on the server. */
  brings: ReactNode
}

export function TemplatePicker({
  templates,
  picked: start = '',
}: {
  templates: TemplateChoice[]
  picked?: string
}) {
  const [picked, setPicked] = useState(start)
  const template = templates.find(({ slug }) => slug === picked)
  return (
    <div className="flex flex-col gap-1.5" data-field="template">
      <label htmlFor="template" className="text-[17px] font-bold">
        Create from template
      </label>
      <p className="text-[15px] text-muted" data-testid="template-note">
        Picking one replaces what you’ve written.
      </p>
      <select
        id="template"
        name="template"
        value={picked}
        onChange={(event) => {
          const { form, value } = event.currentTarget
          setPicked(value)
          if (form)
            fill(
              form,
              templates.find(({ slug }) => slug === value),
            )
        }}
        className="input-box w-full cursor-pointer px-3 py-2.5 leading-[1.45]"
        data-testid="template"
      >
        <option value="">No template</option>
        {templates.map(({ slug, name, kindName, hidden }) => (
          <option key={slug} value={slug}>
            {`${name} · ${kindName}${hidden ? ' · Hidden' : ''}`}
          </option>
        ))}
      </select>
      {template?.brings}
    </div>
  )
}

/**
 * The form's fields as the template has them. Its kind is the template's, which its steps or
 * tasks come with: picked, and out of sight while the template is.
 */
function fill(form: HTMLFormElement, template: TemplateChoice | undefined) {
  const kinds = form.elements.namedItem('kind')
  for (const radio of kinds instanceof RadioNodeList ? Array.from(kinds) : []) {
    if (!(radio instanceof HTMLInputElement)) continue
    if (template) radio.checked = radio.value === template.kind
    const choice = radio.closest('fieldset')
    if (choice) choice.hidden = template !== undefined
  }
  if (!template) return
  for (const [name, value] of [
    ['name', template.name],
    ['description', template.description],
  ]) {
    const field = form.elements.namedItem(name)
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      field.value = value
    }
  }
}
