import { markdown } from './text'

// Messages (the vault's project ",implement messaging in the hub"): what the box to write in
// may hold. A message is plain text, as long as it is (CLAUDE.md, Layout, the forms).

/**
 * What the box held, as a message: as it was typed, its line breaks and its spaces with it,
 * but for the empty lines and the spaces around it. Empty: nothing to send.
 */
export function readMessage(value: unknown): string {
  return markdown(value).trim()
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * The id the box made for the message it sends (Spec 14): a message that arrives twice, an
 * answer that got lost, a press sent twice, has it twice, and is stored once
 * (data/messages.ts). The browser makes it, and without scripts the page that holds the box. A
 * form without one gets one of its own.
 */
export function readKey(value: unknown): string {
  const key = typeof value === 'string' ? value.toLowerCase() : ''
  return UUID.test(key) ? key : crypto.randomUUID()
}
