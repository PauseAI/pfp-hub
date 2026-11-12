import { handleCspReport } from '@/lib/csp'

export function POST(request: Request) {
  return handleCspReport(request)
}
