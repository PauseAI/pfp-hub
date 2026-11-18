import { notFound } from 'next/navigation'
import { pagesOf, switchTo } from '@/app/pages'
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
  const path = page.join('/')
  const render = isState(state) && pagesOf(state)[path]
  if (!render) notFound()
  return (
    <>
      <PrototypeBar current={state} hrefOf={(other) => switchTo(other, path)} />
      {render()}
    </>
  )
}
