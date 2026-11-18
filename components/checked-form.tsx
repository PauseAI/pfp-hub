'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, type ReactNode } from 'react'
import { FORM_CARD } from './form'

/**
 * A form whose button works only once what it requires is filled in: the application to join
 * the hub. The browser says which field is missing. `needOne` names the boxes of which at least
 * one has to be ticked, which `required` can't say. Nothing is sent: a form that is complete
 * leads to `to`, the page that shows its result. A client component for that alone; in the hub
 * the server checks the same.
 */
export function CheckedForm({
  to,
  needOne,
  testId,
  children,
}: {
  to: string
  needOne: string
  testId: string
  children: ReactNode
}) {
  const router = useRouter()
  const form = useRef<HTMLFormElement>(null)
  const check = () => {
    const boxes = [...form.current!.querySelectorAll<HTMLInputElement>(`input[name="${needOne}"]`)]
    boxes[0]?.setCustomValidity(boxes.some((box) => box.checked) ? '' : 'Pick at least one.')
  }
  useEffect(check)
  return (
    <form
      ref={form}
      className={FORM_CARD}
      onChange={check}
      onSubmit={(event) => {
        event.preventDefault()
        router.push(to)
      }}
      data-testid={testId}
    >
      {children}
    </form>
  )
}
