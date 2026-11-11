import { isIP } from 'node:net'

/**
 * Who is asking, for rate limits: the network that connected to Railway. Railway's edge strips
 * the X-Forwarded-For a client sends and writes its own, whose first entry is that address:
 * it cannot be forged. Requests to the hub's own pages come straight from browsers. The
 * website's signup form comes through Netlify's proxy, whose addresses carry every visitor:
 * there the visitor is counted, whom only a request that Netlify signed names (`visitorOf` in
 * lib/netlify.ts).
 */
export function peerOf(headers: Headers): string {
  return (
    addressIn(headers.get('x-forwarded-for')) ?? addressIn(headers.get('x-real-ip')) ?? 'unknown'
  )
}

/** The first address of a header's value, as the network it is counted by; null if none. */
export function addressIn(value: string | null): string | null {
  const first =
    value
      ?.split(',')[0]
      .trim()
      .replace(/^\[(.*)\](:\d+)?$/, '$1') ?? ''
  const address = isIP(first) ? first : first.replace(/:\d+$/, '')
  return isIP(address) ? networkOf(address) : null
}

/**
 * An IPv4 address stands for itself. In IPv6 one holder has a whole network and can change
 * the rest of the address at will: a /64 at home, and a /48 (65,536 of those) for whoever
 * asks, a free tunnel included. All of a /48 counts as one.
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
  const prefix = groups.slice(0, 3).map((group) => parseInt(group, 16).toString(16))
  return `${prefix.join(':')}::/48`
}
