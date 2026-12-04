import { notFound } from 'next/navigation'
import { NotSaved } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { TEMPLATE_TEXTS, TemplateForm } from '@/components/project-form'
import { Crumb } from '@/components/crumb'
import { PageHead } from '@/components/ui'
import { keptFor } from '@/lib/kept'
import { TEMPLATES_PATH } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// "Create a template" (rule 47; since 2026-11-29), for admins alone, from Resources' "Templates",
// under the tab Resources, which lists the templates: its form (components/project-form.tsx).
// "Create template" makes it, hidden, and opens its Manage; a form that was not saved comes back
// as it was sent (`?kept=`, lib/kept.ts), and whoever is no admin finds nothing here, or what
// they typed, to copy, where they were one when they sent it.
export default async function NewTemplatePage({ searchParams }: PageProps<'/templates/new'>) {
  const person = await requireInHub()
  const kept = keptFor(person, (await searchParams).kept)
  if (!person.isAdmin) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEMPLATE_TEXTS} />
    notFound()
  }

  return (
    <HubFrame person={person} tab="resources">
      <Crumb href={TEMPLATES_PATH}>Resources</Crumb>
      <PageHead title="Create a template" />
      <TemplateForm back={TEMPLATES_PATH} kept={kept} />
    </HubFrame>
  )
}
