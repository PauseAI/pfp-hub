// One address in the form people actually have: no spaces, no control or invisible
// characters, nothing a mail system could read as a list or a display name, and a domain
// that ends in a name, not a number.
const LOCAL = /^[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+(\.[\p{L}\p{N}!#$%&'*+/=?^_`{|}~-]+)*$/u
const DOMAIN =
  /^([\p{L}\p{N}]([\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?=[\p{L}\p{N}-]*\p{L})[\p{L}\p{N}-]{2,}$/u

/**
 * An email address as the hub stores and compares it: trimmed and lower-cased. Null if it
 * cannot be one.
 */
export function normalizeEmail(value: string): string | null {
  const email = value.trim().toLowerCase()
  const at = email.lastIndexOf('@')
  const [local, domain] = [email.slice(0, at), email.slice(at + 1)]
  const valid =
    at > 0 && email.length <= 254 && local.length <= 64 && LOCAL.test(local) && DOMAIN.test(domain)
  return valid ? email : null
}

/**
 * What a limit on an address is counted by: the address without a "+tag", since every tag
 * of one address lands in the same inbox.
 */
export function inboxOf(email: string): string {
  return email.replace(/\+[^@]*@/, '@')
}
