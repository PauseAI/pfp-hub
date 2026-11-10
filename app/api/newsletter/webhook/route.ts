import { handleNewsletterWebhook } from '@/lib/newsletter'

export function POST(request: Request) {
  return handleNewsletterWebhook(request)
}
