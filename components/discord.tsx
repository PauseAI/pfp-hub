import { button, textLink } from './ui'

// Discord's pieces on a group's page and on your profile (Spec 17, 23). The way in is
// app/api/discord/ (lib/discord-connect.ts), which brings the person back to where they were.

const NOTICES: Record<string, string> = {
  taken: 'That Discord account is connected to someone else in the hub.',
  failed: 'Discord could not be connected. Try again.',
}

/** How "Connect Discord" ended, from the page's `?discord=`; nothing when it went well. */
export function DiscordNotice({ status }: { status?: string | string[] }) {
  const notice =
    typeof status === 'string' && Object.hasOwn(NOTICES, status) ? NOTICES[status] : null
  return notice ? (
    <p
      role="status"
      className="mt-4 border-l-4 border-red pl-3 font-bold"
      data-testid="discord-notice"
    >
      {notice}
    </p>
  ) : null
}

/**
 * "Connect Discord", for whoever may connect (rule 15) and has not: Discord's own button, or
 * a link in a line. `back` is the page it returns to.
 */
export function ConnectDiscord({
  back,
  button: isButton = false,
}: {
  back: string
  button?: boolean
}) {
  return (
    <a
      href={`/api/discord/connect?back=${encodeURIComponent(back)}`}
      className={isButton ? `${button.discord} min-w-[150px]` : textLink}
      data-testid="connect-discord"
    >
      Connect Discord
    </a>
  )
}

/**
 * The one line beside "Connect Discord" (an exception to Spec 27, asked for): what Discord's
 * consent screen will ask. It has to match the scopes the hub requests (`identify`,
 * `guilds.join`: lib/discord.ts) and what it keeps of them (the id and the username).
 */
export function DiscordConsent() {
  return (
    <p className="mt-3 text-[15px] text-muted" data-testid="discord-consent">
      Discord will ask to let us add you to PFP’s server and see your username and avatar. Nothing
      else.
    </p>
  )
}
