import type { ReactNode } from 'react'

// An email that an admin writes in the hub, on its page, as it will go (lib/admin-email.ts):
// whom it is from, where replies go and its subject, as its email has them; then its field
// (`children`), and below it what the hub adds to the text (`adds`), as it stands in the email,
// and a hairline that sets it apart from the buttons of the form. So nothing on the page has to
// say what the field is for (CLAUDE.md, rule 5). A reply to feedback gives no `adds`: what its
// email quotes below the text is the feedback, which stands above its form already.

export function EmailDraft({
  sender,
  subject,
  adds,
  children,
}: {
  sender: { from: string; replyTo: string }
  subject: string
  adds?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-line pb-5" data-testid="email-draft">
      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 text-[15px]">
        <dt className="text-muted">From</dt>
        <dd className="[overflow-wrap:anywhere]" data-testid="email-from">
          {sender.from}
        </dd>
        <dt className="text-muted">Replies to</dt>
        <dd className="[overflow-wrap:anywhere]" data-testid="email-reply-to">
          {sender.replyTo}
        </dd>
        <dt className="text-muted">Subject</dt>
        <dd data-testid="email-subject">{subject}</dd>
      </dl>
      {children}
      {adds && (
        <div className="flex flex-col items-start gap-3" data-testid="email-adds">
          {adds}
        </div>
      )}
    </div>
  )
}

/**
 * An email's button as it stands there, to look at, not to press: in ink, as what only admins
 * see is (CLAUDE.md, rule 5), where the email has it in blue.
 */
export function EmailButton({ children }: { children: ReactNode }) {
  return (
    <span
      className="inline-flex min-h-11 items-center rounded-control bg-ink px-[18px] py-2.5 font-bold text-paper select-none"
      data-testid="email-button"
    >
      {children}
    </span>
  )
}
