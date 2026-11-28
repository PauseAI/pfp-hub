import { redirect } from 'next/navigation'
import { TEMPLATES_PATH } from '@/lib/links'

// Below /templates/ stand the templates' pages (lib/project-page.ts; since 2026-11-28, the
// vault's project ",get protest project template live on the hub"); the templates themselves
// are listed on Resources, which this leads to.
export default function TemplatesPage() {
  redirect(TEMPLATES_PATH)
}
