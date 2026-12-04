import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormActions, FormCard } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { button, PageHead, quietAction } from '@/components/ui'
import { ownAccount } from '@/data/deletion'
import { hasMessaging, inHub } from '@/data/rules'
import { requirePerson } from '@/lib/session'
import { deleteAccount } from '../actions'

// Deleting your own account (rule 20), from your profile, and before acceptance from the foot
// of the way in (the project ",create hub v2", Spec 6): what goes, that the newsletter stays
// (it has its own way out), and the button that does it. An admin or a lead is told why it
// cannot be done yet, and how to get there. Whoever has messaging (rule 55) is told that what
// they wrote there stays, under "Deleted account", and how to take it away (the vault's project
// ",implement messaging in the hub", Spec 6, as Simon answered its checkpoint on 2026-12-01); so
// is whoever wrote there and has it no more (taken out of the hub), who can delete nothing there
// and asks us, as the privacy page says.
export default async function DeleteAccountPage({ searchParams }: PageProps<'/me/delete'>) {
  const person = await requirePerson()
  const account = await ownAccount(person)
  if (!account) notFound()
  const { error } = await searchParams
  const kept = account.isAdmin || account.leads.length > 0
  const messaging = hasMessaging(person)
  // Before acceptance there is no profile to go back to: `/` leads to the way in.
  const back = inHub(person) ? { href: '/me', label: 'Your profile' } : { href: '/', label: 'Back' }

  return (
    <HubFrame person={person}>
      <Crumb href={back.href}>{back.label}</Crumb>
      <PageHead title="Delete your account" />
      {kept ? (
        <div className="flex flex-col gap-3 panel p-[18px] sm:p-6" data-testid="delete-kept">
          {account.isAdmin && (
            <p>
              You’re an admin of the hub. To delete your account, ask the team to take away your
              admin rights first.
            </p>
          )}
          {account.leads.length > 0 && (
            <p>
              You lead {new Intl.ListFormat('en-US').format(account.leads)}. Before you can delete
              your account, someone else has to take over. Write to us with the Feedback button in
              the corner of a page of the hub.
            </p>
          )}
        </div>
      ) : (
        <FormCard
          action={deleteAccount}
          notice={
            error
              ? 'Your account couldn’t be deleted just now. Please try again in a few minutes.'
              : undefined
          }
          testId="delete-form"
        >
          <p data-testid="delete-what">
            This deletes everything the hub has about you: your profile, your applications, the
            teams and projects you’re in, and your progress. You can’t undo it.
          </p>
          {(messaging || account.rows.messages > 0) && (
            <p data-testid="delete-messages">
              Your messages stay where you wrote them, under “Deleted account”.{' '}
              {messaging
                ? 'Delete any you want gone first.'
                : 'To have them deleted too, write to us first.'}
            </p>
          )}
          <p data-testid="delete-newsletter">
            You stay on our newsletter. To leave it, use the unsubscribe link in any of its emails.
          </p>
          {account.discordUserId && (
            <p data-testid="delete-discord">
              On Discord you’ll lose the channels of your teams and projects, but you’ll stay on our
              server. You can leave it in Discord.
            </p>
          )}
          <FormActions>
            <button className={button.danger} data-testid="delete-confirm">
              Delete my account
            </button>
            <Link href={back.href} className={`${quietAction} px-1.5`}>
              Cancel
            </Link>
          </FormActions>
        </FormCard>
      )}
    </HubFrame>
  )
}
