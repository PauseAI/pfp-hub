import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { requireInHub } from '@/lib/session'

// The comms strategy's file (README, People and Resources, 7), which its page frames: Matilda's
// HTML file with its script and styles inline, under a policy of its own (`FILE_PAGE_POLICY` in
// lib/csp.ts), for whoever may see the page. A new version replaces comms-strategy.html, and
// nothing else: what the frame needs is added here, as the file goes out.
const FILE = join(process.cwd(), 'app/resources/comms-strategy/comms-strategy.html')

// Added before the file's `</body>`: its own top bar hidden (the hub's stands above it), its
// height its content's rather than the window's at least, and that height sent to the page
// that frames it whenever it changes and whenever the page asks (`FileFrame`).
const IN_FRAME =
  '<style>.p4p-bar{display:none}.min-h-screen{min-height:0!important}</style>' +
  '<script>(()=>{const send=()=>parent.postMessage({fileHeight:Math.ceil(' +
  "document.body.getBoundingClientRect().height)},'*');" +
  "new ResizeObserver(send).observe(document.body);addEventListener('message',send)})()</script>"

export async function GET() {
  await requireInHub()
  const html = await readFile(FILE, 'utf8')
  const end = html.lastIndexOf('</body>')
  const framed = end < 0 ? html + IN_FRAME : html.slice(0, end) + IN_FRAME + html.slice(end)
  return new Response(framed, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' },
  })
}
