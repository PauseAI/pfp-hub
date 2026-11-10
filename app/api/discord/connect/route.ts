import { startConnect } from '@/lib/discord-connect'

export function GET(request: Request) {
  return startConnect(request)
}
