// `npm run email-alert-test`
//
// A test alert about the hub's emails (lib/email-alerts.ts), so that the core team sees what one
// looks like: the bot sends it to each admin in the hub who connected Discord, as a real alert
// goes, and says plainly that it is a test. Uses DATABASE_URL and the four DISCORD_* variables.
//
// `-- --through-resend`: tries the whole way of an alert about a suppressed address instead.
// It sends one email, tagged `test`, to Resend's test address that bounces
// (bounced@resend.dev), and Resend's webhook should bring the hub's alert of it, marked as a
// test, within a minute. Uses RESEND_API_KEY alone; the hub that gets the webhook needs
// RESEND_WEBHOOK_SECRET.
import './load-env'
import { prisma } from '@/data/prisma'
import { discordOn } from '@/lib/discord'
import { alertCoreTeam } from '@/lib/email-alerts'
import { sendEmail } from '@/lib/email'
import { EmailLayout, Paragraph } from '@/emails/layout'

async function main() {
  if (process.argv.includes('--through-resend')) {
    if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set')
    const text = 'A test of the alerts about the hub’s emails. Nothing to do.'
    await sendEmail({
      kind: 'test',
      to: 'bounced@resend.dev',
      subject: 'Test of the hub’s alerts',
      body: EmailLayout({ preview: text, children: Paragraph({ children: text }) }),
    })
    console.log('Sent to bounced@resend.dev: the alert should come within a minute.')
    return
  }
  if (!discordOn()) throw new Error('A DISCORD_* variable is not set')
  const reached = await alertCoreTeam(
    '**Test, nothing is wrong.** This is what an alert about the hub’s emails looks like. ' +
      'One comes when Resend refuses the hub’s emails (its key, its domain, a pause, a quota), ' +
      'and when Resend stops mailing an address after a spam complaint or a bounce, with a link ' +
      'to whom it concerns and how to lift it.',
  )
  console.log(`Sent to ${reached} admin(s) on Discord.`)
  if (reached === 0) process.exitCode = 1
}

main().finally(() => prisma.$disconnect())
