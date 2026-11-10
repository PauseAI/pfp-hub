import { notFound, redirect } from 'next/navigation'
import { FormActions, FormCard, TextArea } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Markdown } from '@/components/markdown'
import { button, Crumb, PageHead } from '@/components/ui'
import { getGroup } from '@/data/groups'
import { APPLICATION_MAX } from '@/lib/applications'
import { firstNameOf } from '@/lib/format'
import { groupPath } from '@/lib/links'
import { requireOnboarded } from '@/lib/session'
import { sendApplication } from './actions'

// The apply page of a stream, a local group or a vacancy (Spec 14, 16): what the lead expects,
// one text, for a stream the commitment ticked. Whoever cannot apply here (Quick actions,
// which needs no application; one they are in, wait on or lead) is sent to its page.
export default async function ApplyPage({ params, searchParams }: PageProps<'/apply/[slug]'>) {
  const person = await requireOnboarded()
  const group = await getGroup(person, (await params).slug)
  if (!group || group.kind === 'quick_actions') notFound()
  const { error } = await searchParams
  const closed =
    group.membership === 'member' ||
    group.membership === 'pending' ||
    group.lead?.id === person.id ||
    group.hidden
  if (closed) redirect(groupPath(group))
  const isVacancy = group.kind === 'vacancy'

  return (
    <HubFrame person={person}>
      <Crumb href={groupPath(group)}>{group.name}</Crumb>
      <PageHead eyebrow="Apply" title={group.name} />
      {group.expectations && !isVacancy && (
        <section className="mb-7" data-testid="expectations">
          <h2 className="mb-3 text-2xl leading-[1.2] font-extrabold tracking-[-0.02em]">
            {group.lead ? `What ${firstNameOf(group.lead.name)} expects` : 'What we expect'}
          </h2>
          <div className="border-l-4 border-blue py-1 pl-[18px]">
            <Markdown>{group.expectations}</Markdown>
          </div>
        </section>
      )}
      <FormCard
        action={sendApplication}
        notice={error ? 'Write a few lines, and tick the box.' : undefined}
        testId="apply-form"
      >
        <input type="hidden" name="slug" value={group.slug} />
        <TextArea
          name="text"
          label={isVacancy ? 'Why would you be a good fit?' : 'Why would you like to join?'}
          defaultValue=""
          rows={6}
          required
          maxLength={APPLICATION_MAX}
          testId="application-text"
        />
        {group.kind === 'stream' && (
          <label className="flex cursor-pointer items-start gap-3 font-semibold">
            <input
              type="checkbox"
              name="commit"
              required
              className="mt-0.5 size-5 flex-none accent-blue"
              data-testid="commit"
            />
            {group.commitment
              ? `I can commit ${group.commitment.charAt(0).toLowerCase()}${group.commitment.slice(1)}`
              : 'I can commit to what is expected'}
          </label>
        )}
        <FormActions>
          <button className={button.primary} data-testid="send-application">
            Send application
          </button>
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
