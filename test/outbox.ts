import type { OutgoingEmail } from '@/lib/email'

/** Every email the code under test sent during the current test. */
export const outbox: OutgoingEmail[] = []
