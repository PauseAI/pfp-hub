'use client'

import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'

// How far the mouse goes, its button held, before it drags a row rather than clicks it.
const START = 5
// The row it holds.
const LIFTED = ['z-10', 'bg-paper', 'shadow-lg']

type Held = {
  pointer: number
  y: number
  rows: HTMLElement[]
  boxes: DOMRect[]
  from: number
  to: number
  moving: boolean
}

/**
 * A list of Manage (a quest's steps, a collab's tasks): the `<li>`s of the one list in
 * `children`, in the order of `ids`, which a mouse drags to another place (the vault's item
 * "let managers reorder a hub project's steps by drag and drop"). The row it holds follows it,
 * the others make room, and where it is let go the form sends `move` with the row's id and the
 * places it moved, as a row's arrows send theirs, which saves the form first. The arrows stay,
 * for the keyboard, a touch screen and a page without its script, and a click still opens the
 * row. The rows stand where they were dropped until the page comes back in its new order.
 */
export function Sortable({
  ids,
  move,
  children,
}: {
  ids: string[]
  move: (id: string, by: number, formData: FormData) => Promise<void>
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const held = useRef<Held | null>(null)
  // The click that ends a drag opens nothing.
  const dragged = useRef(false)
  const send = useRef<HTMLButtonElement>(null)
  // A drop that is sent, until the page comes back.
  const [dropped, setDropped] = useState<{ id: string; by: number; of: ReactNode } | null>(null)
  const sending = dropped !== null && dropped.of === children

  // The page anew: every row in its own place again, before it is painted.
  useLayoutEffect(() => {
    for (const row of rowsOf(box.current)) settle(row, false)
  }, [children])

  function lift(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || event.button !== 0 || sending) return
    const target = event.target as Element
    if (target.closest('[data-arrows]')) return
    const rows = rowsOf(box.current)
    const from = rows.findIndex((row) => row.contains(target))
    if (from < 0 || rows.length !== ids.length || rows.length < 2) return
    const boxes = rows.map((row) => row.getBoundingClientRect())
    held.current = {
      pointer: event.pointerId,
      y: event.pageY,
      rows,
      boxes,
      from,
      to: from,
      moving: false,
    }
  }

  function follow(event: PointerEvent<HTMLDivElement>) {
    const it = held.current
    if (!it || event.pointerId !== it.pointer) return
    const { rows, boxes, from } = it
    const own = boxes[from]
    if (!it.moving) {
      if (Math.abs(event.pageY - it.y) < START) return
      it.moving = true
      event.currentTarget.setPointerCapture(event.pointerId)
      event.currentTarget.style.userSelect = 'none'
      rows[from].classList.add(...LIFTED)
    }
    // Within the list.
    const y = Math.min(
      Math.max(event.pageY - it.y, boxes[0].top - own.top),
      boxes[boxes.length - 1].bottom - own.bottom,
    )
    // Its place: past every row whose middle its upper edge passed going up, or its lower going
    // down, so that it reaches either end of the list.
    const middle = (one: DOMRect) => (one.top + one.bottom) / 2
    it.to =
      from -
      boxes.slice(0, from).filter((one) => own.top + y < middle(one)).length +
      boxes.slice(from + 1).filter((one) => own.bottom + y > middle(one)).length
    rows.forEach((row, index) => {
      if (index === from) return place(row, y, false)
      const room =
        from < index && index <= it.to
          ? -own.height
          : it.to <= index && index < from
            ? own.height
            : 0
      place(row, room, true)
    })
  }

  function drop(event: PointerEvent<HTMLDivElement>) {
    const it = held.current
    if (!it || event.pointerId !== it.pointer) return
    held.current = null
    if (!it.moving) return
    event.currentTarget.style.userSelect = ''
    dragged.current = true
    setTimeout(() => (dragged.current = false))
    const { rows, boxes, from, to } = it
    rows[from].classList.remove(...LIFTED)
    if (to === from) {
      for (const row of rows) settle(row, true)
      return
    }
    // Where it was dropped.
    place(
      rows[from],
      to > from ? boxes[to].bottom - boxes[from].bottom : boxes[to].top - boxes[from].top,
      true,
    )
    flushSync(() => setDropped({ id: ids[from], by: to - from, of: children }))
    send.current?.form?.requestSubmit(send.current)
  }

  function cancel(event: PointerEvent<HTMLDivElement>) {
    const it = held.current
    if (!it || event.pointerId !== it.pointer) return
    held.current = null
    event.currentTarget.style.userSelect = ''
    for (const row of it.rows) settle(row, true)
  }

  return (
    <div
      ref={box}
      onPointerDown={lift}
      onPointerMove={follow}
      onPointerUp={drop}
      onPointerCancel={cancel}
      onClickCapture={(event) => {
        if (!dragged.current) return
        event.preventDefault()
        event.stopPropagation()
      }}
    >
      {children}
      {sending && <button ref={send} hidden formAction={move.bind(null, dropped.id, dropped.by)} />}
    </div>
  )
}

function rowsOf(box: HTMLDivElement | null): HTMLElement[] {
  return box ? [...box.querySelectorAll<HTMLElement>(':scope > ol > li, :scope > ul > li')] : []
}

function place(row: HTMLElement, y: number, eased: boolean) {
  row.style.transform = y ? `translateY(${y}px)` : ''
  row.style.transition = eased ? 'transform 150ms' : ''
}

function settle(row: HTMLElement, eased: boolean) {
  row.classList.remove(...LIFTED)
  place(row, 0, eased)
}
