'use client'

import { useEffect, useRef, useState } from 'react'

// A file page in the hub's frame (README, Content security policy, 5; so far the comms
// strategy): the file in a frame as tall as the file, which sends its height whenever it
// changes and when asked (the lines its route adds), so that the page scrolls as one, under the
// hub's top bar. Until a height comes, the frame fills most of the window. Only this frame's own
// window is heard, and only a height. The frame is sandboxed as the file's policy is.
export function FileFrame({ src, title }: { src: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState<number | null>(null)
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow) return
      const sent = (event.data as { fileHeight?: unknown } | null)?.fileHeight
      if (typeof sent === 'number' && sent > 0 && sent < 100_000) setHeight(sent)
    }
    addEventListener('message', onMessage)
    // The file may have sent its height before this page listened.
    frame.current?.contentWindow?.postMessage('height', '*')
    return () => removeEventListener('message', onMessage)
  }, [])
  return (
    <iframe
      ref={frame}
      src={src}
      title={title}
      sandbox="allow-scripts"
      className="block w-full"
      style={{ height: height ? `${height}px` : '80dvh' }}
      data-testid="file-frame"
    />
  )
}
