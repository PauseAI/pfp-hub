'use client'

import Form from 'next/form'
import type { ReactNode } from 'react'

/**
 * A form of filters that sends itself on every change (Simon, 2026-11-29: no Filter button):
 * Next's `Form` fetches its own address with the query anew, without reloading the page, in
 * place of the entry in the browser's history and where the page stood. Without a script it is
 * the plain form it renders, and the button that the page puts in a `<noscript>` sends it.
 */
export function FilterForm({
  action,
  className,
  testId,
  children,
}: {
  action: string
  className: string
  testId: string
  children: ReactNode
}) {
  return (
    <Form
      action={action}
      replace
      scroll={false}
      prefetch={false}
      className={className}
      data-testid={testId}
      onChange={(event) => event.currentTarget.requestSubmit()}
    >
      {children}
    </Form>
  )
}
