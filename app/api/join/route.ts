import { handleJoin } from '@/lib/join'

// Not `POST = handleJoin`: Next passes the route's context as a second argument.
export function POST(request: Request) {
  return handleJoin(request)
}
