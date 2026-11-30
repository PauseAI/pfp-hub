import { render } from '@react-email/components'
import type { ReactElement } from 'react'
import { Resend } from 'resend'
import { env } from './env'

// Every email of the hub leaves through this module (Spec 2, 22): templates in emails/ are
// rendered here and handed to one transport.

/** Replies go to this address too, unless a mail names its own Reply-To; it forwards to Felix. */
const ADDRESS = 'hello@peopleforapause.org'
export const FROM = `People for a Pause <${ADDRESS}>`

/**
 * From one of the core team at the hub's address, as the welcome of whoever an admin accepted
 * comes (the vault's item `make the hub's acceptance email a personal welcome from the admin
 * who accepted`, Spec 3): "Matilda from People for a Pause". `name` is `greetingNameOf` of
 * their name; null: the hub's own `FROM`.
 */
export function fromOf(name: string | null): string {
  return name ? `${name} from People for a Pause <${ADDRESS}>` : FROM
}

export type OutgoingEmail = {
  from: string
  to: string
  subject: string
  html: string
  text: string
  /** Where a reply goes, if not to the sender. */
  replyTo?: string
  /** Resend sends one email per key within 24 hours, however often it is handed over. */
  idempotencyKey?: string
  /** Headers of its own: the `List-Unsubscribe` of messaging's emails. */
  headers?: Record<string, string>
}

/**
 * What became of an email that the transport did not hand over as asked, as messaging's emails
 * need to know it (lib/message-emails.ts; the vault's project ",implement messaging in the hub",
 * Spec 17.4): `refused`, it did not go; `unknown`, no answer came, and it may have; `sent`, it
 * went before, under the same idempotency key with another body; `busy`, the same key is being
 * sent at this moment.
 */
export class EmailError extends Error {
  constructor(
    readonly outcome: 'refused' | 'unknown' | 'sent' | 'busy',
    message: string,
  ) {
    super(message)
  }
}

export interface EmailTransport {
  /** Throws if the email was not accepted for delivery: an `EmailError` where it can say how. */
  send(email: OutgoingEmail): Promise<void>
}

/** How long the transport waits for Resend's answer: after it, the email may have gone (`unknown`). */
const ANSWER_WITHIN = 30_000

class ResendTransport implements EmailTransport {
  private readonly resend: Resend

  constructor(apiKey: string) {
    this.resend = new Resend(apiKey)
  }

  async send({ idempotencyKey, ...email }: OutgoingEmail): Promise<void> {
    // `to` as a list of one: never a string the API could split into several recipients.
    const { error } = await this.resend.emails.send(
      { ...email, to: [email.to] },
      { ...(idempotencyKey && { idempotencyKey }), signal: AbortSignal.timeout(ANSWER_WITHIN) },
    )
    if (!error) return
    // Resend's answer, by its name and status (its documentation's "Errors" and "Idempotency
    // keys"): a key it has sent under (`invalid_idempotent_request`: the same key with another
    // body) or is sending under; no answer, or one of its servers' failures, where the email may
    // have gone; anything else refused it.
    const status = 'statusCode' in error ? (error.statusCode as number | null) : null
    const outcome =
      error.name === 'invalid_idempotent_request'
        ? 'sent'
        : error.name === 'concurrent_idempotent_requests'
          ? 'busy'
          : status === null || status >= 500
            ? 'unknown'
            : 'refused'
    throw new EmailError(outcome, `Resend refused the email: ${error.message}`)
  }
}

/**
 * Without a Resend key nothing is sent. In development the text is printed, so that a link in
 * it can be opened; in production it is not, because a sign-in link must not end up in a log.
 */
class LogTransport implements EmailTransport {
  async send({ to, subject, text }: OutgoingEmail): Promise<void> {
    console.log(`[email] not sent, RESEND_API_KEY is not set. To: ${to}. Subject: ${subject}`)
    if (!env.isProduction) console.log(text)
  }
}

let transport: EmailTransport | undefined

/** Replaces the transport (tests); `undefined` rebuilds it from the environment. */
export function setEmailTransport(next: EmailTransport | undefined): void {
  transport = next
}

/**
 * Whether an email handed over can go anywhere: a Resend key, or the tests' transport. Without
 * one messaging claims no email (the vault's project ",implement messaging in the hub", Spec
 * 17.4), which would else count as sent and go nowhere.
 */
export function canSendEmail(): boolean {
  return (
    env.RESEND_API_KEY !== undefined ||
    (transport !== undefined && !(transport instanceof LogTransport))
  )
}

export async function sendEmail(email: {
  to: string
  subject: string
  body: ReactElement
  from?: string
  replyTo?: string
  idempotencyKey?: string
  headers?: Record<string, string>
}): Promise<void> {
  const apiKey = env.RESEND_API_KEY
  transport ??= apiKey ? new ResendTransport(apiKey) : new LogTransport()
  await transport.send({
    from: email.from ?? FROM,
    to: email.to,
    subject: email.subject,
    ...(email.replyTo && { replyTo: email.replyTo }),
    ...(email.idempotencyKey && { idempotencyKey: email.idempotencyKey }),
    ...(email.headers && { headers: email.headers }),
    html: await render(email.body),
    text: await render(email.body, { plainText: true }),
  })
}
