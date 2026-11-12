import { button } from './ui'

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
 * "Connect Discord", for whoever may connect (rule 15) and has not: Discord's own button, white
 * on a blurple bar (`button.onDiscord`). `back` is the page it returns to.
 */
export function ConnectDiscord({
  back,
  className = button.discord,
}: {
  back: string
  className?: string
}) {
  return (
    <a
      href={`/api/discord/connect?back=${encodeURIComponent(back)}`}
      className={`${className} min-w-[150px]`}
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
export function DiscordConsent({ className = 'mt-3 text-muted' }: { className?: string }) {
  return (
    <p className={`text-[15px] ${className}`} data-testid="discord-consent">
      Discord will ask to let us add you to PFP’s server and see your username and avatar. Nothing
      else.
    </p>
  )
}
