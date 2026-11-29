import { notFound } from 'next/navigation'
import { pagesByState, pagesOf } from '@/app/pages'
import { PrototypeBar } from '@/components/prototype-bar'
import { isState, STATE_IDS } from '@/world'

// The one route: every page of every state (app/pages.tsx), all built ahead of time.
export const dynamicParams = false

export function generateStaticParams() {
  return STATE_IDS.flatMap((state) =>
    Object.keys(pagesOf(state)).map((page) => ({ state, page: page ? page.split('/') : [] })),
  )
}

export default async function StatePage({ params }: PageProps<'/[state]/[[...page]]'>) {
  const { state, page = [] } = await params
  const render = isState(state) && pagesOf(state)[page.join('/')]
  if (!render) notFound()
  // Messages fills the window and scrolls within its panes (screens/messages.tsx).
  const fill = page.length === 0 || page[0] === 'messages'
  return (
    <div className={fill ? 'flex h-dvh flex-col' : undefined}>
      <PrototypeBar current={state} pages={pagesByState()} />
      {render()}
    </div>
  )
}
