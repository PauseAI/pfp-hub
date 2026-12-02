import { handleResendWebhook } from '@/lib/email-alerts'

export function POST(request: Request) {
  return handleResendWebhook(request)
}
