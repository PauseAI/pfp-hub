import { claimWelcome, releaseWelcome } from '@/data/welcome'
import { WELCOME_FROM, WelcomeEmail, welcomeSubject } from '@/emails/welcome'
import { sendEmail } from './email'
import { greetingNameOf } from './format'
import { createSignInUrl, LINK_LIFETIME } from './sign-in'

/**
 * Sends the welcome email (Spec 5) to the person with this address, if they are to get it
 * (`claimWelcome`): 'sent', or 'skipped'. Throws if it could not be sent; the person is then
 * left to welcome again. `email` is lower-cased.
 */
export async function sendWelcome(email: string): Promise<'sent' | 'skipped'> {
  const person = await claimWelcome(email)
  if (!person) return 'skipped'
  try {
    const url = await createSignInUrl(person.id, LINK_LIFETIME.welcome)
    await sendEmail({
      from: WELCOME_FROM,
      to: person.email,
      subject: welcomeSubject,
      body: WelcomeEmail({ url, name: greetingNameOf(person.name) }),
      // A retry within a day after an answer that got lost is not sent twice.
      idempotencyKey: `welcome/${person.id}`,
    })
    return 'sent'
  } catch (error) {
    await releaseWelcome(person.id)
    throw error
  }
}
