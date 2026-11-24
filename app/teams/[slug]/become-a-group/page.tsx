import { notFound, redirect } from 'next/navigation'
import { Choice, FormActions, FormCard, TextArea } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, PageHead, PrivacyLink } from '@/components/ui'
import { getTeam } from '@/data/teams'
import { APPLICATION_MAX } from '@/lib/applications'
import { groupPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { askLocalGroup } from '../../actions'

// A forming local group's application to become established (P 17.1, 19; Spec 15; rule 43),
// which any of its members sends: who would lead it, since a forming group has no lead and an
// established one has, and what the group has done so far. It goes to the core team. Whoever
// is no member of it, and everyone while an application waits, is sent to the group's page.
export default async function BecomeGroupPage({
  params,
  searchParams,
}: PageProps<'/teams/[slug]/become-a-group'>) {
  const person = await requireInHub()
  const team = await getTeam(person, (await params).slug)
  if (!team) notFound()
  if (team.becoming !== 'open') redirect(groupPath(team))

  return (
    <HubFrame person={person} tab="teams">
      <Crumb href={groupPath(team)}>{team.name}</Crumb>
      <PageHead eyebrow="Apply" title="Become an established group" />
      <p className="mb-7" data-testid="about">
        An established group is recognized by People for a Pause: it has a lead, it is on our
        website, and it gets more of our help.
      </p>
      <FormCard
        action={askLocalGroup}
        notice={(await searchParams).error ? 'Answer both questions.' : undefined}
        testId="apply-form"
      >
        <input type="hidden" name="slug" value={team.slug} />
        <Choice
          name="lead"
          legend="Who would lead the group?"
          options={Object.fromEntries(team.members.map(({ id, name }) => [id, name]))}
          defaultValue={null}
          testId="lead"
        />
        <TextArea
          name="done"
          label="What has your group done so far?"
          defaultValue=""
          rows={4}
          required
          maxLength={APPLICATION_MAX}
          testId="answer"
        />
        {/* The red button may come when the page's blue title is out of sight: a blue rule
            stands above it, as on an apply page. */}
        <div className="border-t-[6px] border-blue pt-5">
          <FormActions>
            <button className={button.primary} data-testid="send-application">
              Send application
            </button>
            <PrivacyLink />
          </FormActions>
        </div>
      </FormCard>
    </HubFrame>
  )
}
