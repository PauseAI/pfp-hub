import { EmailActions, EmailPage } from '@/components/email'
import { Act, Out } from '@/components/mock'
import { button } from '@/components/ui'
import { firstNameOf } from '@/lib/format'
import { at } from '@/lib/links'
import type { View } from '@/world'

/**
 * Sent to everyone who signs up on the website. Its first three paragraphs and its sign-off
 * are the live welcome email's, word for word. New: it leads to the application, and to the
 * events beside it.
 */
export function WelcomeEmailPage({ view }: { view: View }) {
  return (
    <EmailPage subject="Welcome to People for a Pause!">
      <p>Hi {firstNameOf(view.me.name)},</p>
      <p>Welcome to People for a Pause! We’re so glad you’re with us.</p>
      <p>
        We’re a community of Americans working to stop the race to superintelligent AI, to protect
        our lives, our communities, and our future.
      </p>
      <p>
        You don’t need any AI expertise to make a difference. Whatever your background or your
        politics, there’s a place for you here.
      </p>
      <p>
        Your personal link below takes you to the application for our volunteer hub, where our local
        teams and projects are. You can also meet us at an event first:
      </p>
      <EmailActions>
        <Act to={at(view.state, 'apply')} className={button.primary} testId="apply-link">
          Apply to join the volunteer hub
        </Act>
        <Out className={button.blue} solid testId="events-link">
          See our events
        </Out>
      </EmailActions>
      <p>We look forward to working with you!</p>
      <p>Thank you for standing with us,</p>
      <p>The People for a Pause team</p>
    </EmailPage>
  )
}
