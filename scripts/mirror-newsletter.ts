// `npm run mirror-newsletter`
//
// Mirrors everyone who signed up to MailerLite's group "People for a Pause" (Spec 25): once
// for those who signed up before the mirror existed, and again whenever MailerLite failed a
// signup (the server logs "[newsletter] a signup could not be mirrored"). Safe to repeat: it
// sends nothing and changes no one who unsubscribed. Uses DATABASE_URL and MAILERLITE_API_KEY.
import './load-env'
import { listSubscribers } from '@/data/newsletter'
import { prisma } from '@/data/prisma'
import { mirror } from '@/lib/newsletter'

// MailerLite allows 120 requests a minute; this stays at half, beside the live signups.
const PAUSE_MS = 1000

async function main() {
  if (!process.env.MAILERLITE_API_KEY) throw new Error('MAILERLITE_API_KEY is not set')
  const people = await listSubscribers()
  const counts = { subscribed: 0, unsubscribed: 0, skipped: 0, failed: 0 }
  for (const person of people) {
    try {
      counts[await mirror(person)]++
    } catch (error) {
      counts.failed++
      console.error(`failed: ${person.email}`, error)
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
  }
  console.log(`${people.length} people:`, counts)
  if (counts.failed > 0) process.exitCode = 1
}

main().finally(() => prisma.$disconnect())
