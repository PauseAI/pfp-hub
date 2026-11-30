import type { Reply } from '@/data/feedback'
import { dayOf } from '@/lib/format'
import { quietAction } from './ui'

// The replies to a piece of feedback, in the order they went, as Feedback shows them under what
// was written, and the page of a reply by email between the feedback and its form (the vault's
// item `let admins reply to feedback by email from the hub`, Spec 7 and 8): a line each, who
// replied, how and on which day. One by email opens to its text as it went (`open`: open
// already, on the page of a reply, where whoever writes the next one reads the one before); one
// from before the hub kept the texts is its line alone, and so is an answer in a DM, whose words
// are its two people's (rule 57).

/** "<name> replied by email <day>", or "… in a DM …"; "Replied …" once whoever replied is gone. */
function lineOf({ by, how, at }: Reply): string {
  const replied = `replied ${how === 'email' ? 'by email' : 'in a DM'} ${dayOf(at)}`
  return by ? `${by} ${replied}` : `R${replied.slice(1)}`
}

export function Replies({ replies, open = false }: { replies: Reply[]; open?: boolean }) {
  if (replies.length === 0) return null
  return (
    <ul className="flex flex-col gap-1 text-[15px] text-muted" data-testid="replies">
      {replies.map((reply, index) => (
        <li key={index} data-testid="reply">
          {reply.how === 'email' && reply.text !== null ? (
            <details open={open}>
              <summary className={quietAction}>{lineOf(reply)}</summary>
              <p
                className="mt-1 mb-2 border-l-2 border-line pl-3 whitespace-pre-line text-ink [overflow-wrap:anywhere]"
                data-testid="reply-text"
              >
                {reply.text}
              </p>
            </details>
          ) : (
            lineOf(reply)
          )}
        </li>
      ))}
    </ul>
  )
}
