import { EmailActions, EmailPage } from '@/components/email'
import { Act } from '@/components/mock'
import { button } from '@/components/ui'
import { firstNameOf } from '@/lib/format'
import { at } from '@/lib/links'
import type { View } from '@/world'

/** Sent when an application is accepted: the hub is open to them, as a trial member. */
export function AcceptanceEmailPage({ view }: { view: View }) {
  return (
    <EmailPage subject="Your application was accepted">
      <p>Hi {firstNameOf(view.me.name)},</p>
      <p>
        You’re in! You start as a trial member, and after your first month we’ll ask whether you
        want to renew your commitment and become a permanent member.
      </p>
      <EmailActions>
        <Act to={at(view.state, 'projects')} className={button.primary} testId="open-hub">
          Open the volunteer hub
        </Act>
      </EmailActions>
      <p>The People for a Pause team</p>
    </EmailPage>
  )
}
