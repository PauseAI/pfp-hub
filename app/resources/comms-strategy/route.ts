import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { requireInHub } from '@/lib/session'

// The comms strategy (README, People and Resources, 7): Matilda's page of how our comms trace
// back to the theory of change, for everyone in the hub, as Resources is. It is an HTML file
// of its own, with its script and styles inline, served as it was made under a policy of its
// own (`FILE_PAGE_POLICY` in lib/csp.ts). A new version replaces comms-strategy.html beside
// this file, and nothing else.
const FILE = join(process.cwd(), 'app/resources/comms-strategy/comms-strategy.html')

export async function GET() {
  await requireInHub()
  return new Response(await readFile(FILE), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' },
  })
}
