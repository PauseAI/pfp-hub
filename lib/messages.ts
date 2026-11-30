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
