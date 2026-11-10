import { isIP } from 'node:net'

export type Caller = {
  /** The network that connected to Railway. */
  peer: string
  /** The website visitor Netlify's proxy forwarded the request for, where it named one. */
  visitor: string | null
}

/**
 * Who is asking, for rate limits.
 *
 * Railway's edge strips the X-Forwarded-For a client sends and writes its own, whose first
 * entry is the address that connected to it: `peer` cannot be forged. For the website's
 * signup form that address is Netlify's proxy, the same for every visitor; Netlify names the
 * visitor in X-Nf-Client-Connection-Ip. A caller who skips Netlify can put anything into that
 * header, so `visitor` is only a claim: a limit on it needs one on `peer` behind it
 * (lib/join.ts). Requests to the hub's own pages come straight from browsers: only `peer`
 * counts for them.
 */
export function callerOf(headers: Headers): Caller {
  const peer =
    addressIn(headers.get('x-forwarded-for')) ?? addressIn(headers.get('x-real-ip')) ?? 'unknown'
  return { peer, visitor: addressIn(headers.get('x-nf-client-connection-ip')) }
}

/** The first address of a header's value, as the network it is counted by; null if none. */
function addressIn(value: string | null): string | null {
  const first =
    value
      ?.split(',')[0]
      .trim()
      .replace(/^\[(.*)\](:\d+)?$/, '$1') ?? ''
  const address = isIP(first) ? first : first.replace(/:\d+$/, '')
  return isIP(address) ? networkOf(address) : null
}

/**
 * An IPv4 address stands for itself. An IPv6 customer holds a /64 at least, and can change
 * the rest at will: all of it counts as one.
 */
function networkOf(address: string): string {
  if (isIP(address) === 4) return address
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)
  if (mapped) return mapped[1]
  const [head, tail] = address.split('::')
  const groups = head ? head.split(':') : []
  if (tail !== undefined) {
    const rest = tail ? tail.split(':') : []
    groups.push(...Array(Math.max(0, 8 - groups.length - rest.length)).fill('0'), ...rest)
  }
  const prefix = groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16))
  return `${prefix.join(':')}::/64`
}
