import Link from 'next/link'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { FormActions, FormCard, Note, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { NameField, ZipField } from '@/components/profile'
import { button, ExternalMark, PageHead, PrivacyLink, textLink } from '@/components/ui'
import { AccountFoot, WhoSees } from '@/components/way-in'
import { enterByLink, findOpenLink, isTurnedAway } from '@/data/direct-links'
import { inHub } from '@/data/rules'
import { syncRolesLogged } from '@/lib/discord'
import { keptFor, type Kept } from '@/lib/kept'
import { groupPath, JOIN_URL, thenAfterLink } from '@/lib/links'
import { currentPerson } from '@/lib/session'
import { NAME_MAX } from '@/lib/text'
import { joinByDirectLink, signUpByDirectLink } from '../actions'

const NOTICES: Record<string, string> = {
  invalid: 'A name, a valid email address and a five-digit ZIP code are needed.',
  'rate-limited': 'Too many attempts. Try again later.',
}

// A direct link's page (the project ",create hub v2", Spec 8), for whoever a human has vetted
// already: it says who will see what, and lets into the hub without an application. Signed
// in, one button, "Join the volunteer hub": a trial member at once, and on to the page the
// link leads to. Signed out, the form to sign up or in right there (name, email, ZIP code),
// answered with "Check your inbox." for every address: the email's link carries the
// invitation, so that only a proven address gets in. The form records a new address as the
// website's does, newsletter included (lib/join.ts), and says so in the website's words. A link that leads to a project makes
// whoever it lets in a member of it (rule 49). Whoever is in the hub already goes straight
// on, a member of that project by having opened the link: the one page of the hub whose
// opening changes something, for whoever is signed in and in the hub alone. With `then`
// "profile", where a sign-in link that carries an account's invitation leads (rule 25), both
// go on to their profile's form instead (`thenAfterLink`). Whoever an admin
// rejected or took out of the hub in the last 30 days, the link turns away (rule 25): signed
// in, they get the application in place of the button. The page names nothing of the hub:
// not the link's label, not where it leads. A link that has ended, and one that never was
// (an address that arrived broken), say the same: that it no longer works, to ask whoever
// sent it for a new one, and the way in without it: the application for whoever is signed
// in, the website's signup for whoever is not (it mails a known address a sign-in link).
export default async function DirectLinkPage({ params, searchParams }: PageProps<'/join/[token]'>) {
  const { token } = await params
  const { sent, error, kept: keptId, then } = await searchParams
  const person = await currentPerson()
  if (person && inHub(person)) {
    const entered = await enterByLink(person, token)
    // A member of the link's project from here on: their Discord roles begin.
    if (entered) after(() => syncRolesLogged(person.id))
    redirect(thenAfterLink(then) ?? (entered?.to ? groupPath(entered.to) : '/'))
  }
  const link = await findOpenLink(token)
  if (link && person && (await isTurnedAway(person))) redirect('/apply')

  return (
    <HubFrame person={person}>
      <div className="mx-auto max-w-lg">
        <PageHead title="Join the volunteer hub" />
        {!link ? (
          <div role="status" className="flex flex-col gap-3 text-lg" data-testid="link-ended">
            <p>This link no longer works.</p>
            {person ? (
              <p>
                Ask whoever sent it to you for a new one, or{' '}
                <Link href="/apply" className={textLink} data-testid="link-ended-on">
                  apply to join
                </Link>
                .
              </p>
            ) : (
              <p>
                Ask whoever sent it to you for a new one, or{' '}
                <a href={JOIN_URL} className={textLink} data-testid="link-ended-on">
                  sign up on our website
                  <ExternalMark />
                </a>{' '}
                and apply to join.
              </p>
            )}
          </div>
        ) : person ? (
          <form
            action={joinByDirectLink}
            className="flex flex-col items-start gap-5"
            data-testid="join"
          >
            <input type="hidden" name="token" value={token} />
            {then === 'profile' && <input type="hidden" name="then" value={then} />}
            <WhoSees answers="what your profile says about you" />
            <button className={button.primary} data-testid="join-hub">
              Join the volunteer hub
            </button>
          </form>
        ) : sent ? (
          <p role="status" className="text-lg" data-testid="link-sent">
            Check your inbox.
          </p>
        ) : (
          <FormCard
            action={signUpByDirectLink}
            notice={
              typeof error === 'string' && Object.hasOwn(NOTICES, error)
                ? NOTICES[error]
                : undefined
            }
            testId="join"
          >
            <input type="hidden" name="token" value={token} />
            {/* A form that was refused comes back as it was typed (lib/kept.ts). */}
            <SignupFields kept={keptFor(null, keptId)} />
            <WhoSees answers="what your profile says about you" />
            <Note of="newsletter">We’ll add you to our newsletter. Unsubscribe anytime.</Note>
            <FormActions>
              <button className={button.primary} data-testid="join-hub">
                Join the volunteer hub
              </button>
              <PrivacyLink />
            </FormActions>
          </FormCard>
        )}
        {person && <AccountFoot />}
      </div>
    </HubFrame>
  )
}

/** The signup's fields, as they were typed into a form that came back (`kept`). */
function SignupFields({ kept }: { kept: Kept | null }) {
  return (
    <>
      <NameField defaultValue="" kept={kept} maxLength={NAME_MAX} />
      <TextField
        name="email"
        label="Email"
        defaultValue=""
        kept={kept}
        type="email"
        required
        autoComplete="email"
        maxLength={254}
      />
      <ZipField defaultValue="" kept={kept} />
    </>
  )
}
