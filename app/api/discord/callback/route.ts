import { finishConnect } from '@/lib/discord-connect'

export function GET(request: Request) {
  return finishConnect(request)
}
