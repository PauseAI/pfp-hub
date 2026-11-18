import { notFound, redirect } from 'next/navigation'
import { FormActions, FormCard, TextArea } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Markdown } from '@/components/markdown'
import { button, Crumb, PageHead, PrivacyLink } from '@/components/ui'
import { getGroup } from '@/data/groups'
import {
  answerField,
  APPLICATION_MAX,
  isOptional,
  questionsOf,
  soleQuestion,
} from '@/lib/applications'
import { firstNameOf } from '@/lib/format'
import { isProject } from '@/lib/kinds'
import { groupPath } from '@/lib/links'
import { requireOnboarded } from '@/lib/session'
import { sendApplication } from './actions'

// Why the form came back: the browser asks for the same before it sends (components/form.tsx).
const NOTICE = {
  text: 'Write a few lines, and tick the box.',
  questions: 'Answer every question, and tick the box.',
}

// The apply page of what is joined by application (a project, a local group, a national
// team, a vacancy): what the lead expects, the questions that were set for it in Manage or,
// where there are none, one text, and for a project the commitment ticked. Whoever cannot
// apply here (one they are in, wait on or lead; a project that has ended) is sent to its page;
// what anybody joins and a quest nobody joins have no apply page.
export default async function ApplyPage({ params, searchParams }: PageProps<'/apply/[slug]'>) {
  const person = await requireOnboarded()
  const group = await getGroup(person, (await params).slug)
  if (!group || !group.byApplication || group.enrolls !== null) notFound()
  const { error } = await searchParams
  const closed =
    group.membership === 'member' ||
    group.membership === 'pending' ||
    group.lead?.id === person.id ||
    group.hidden ||
    group.ended !== null
  if (closed) redirect(groupPath(group))
  const isVacancy = group.kind === 'vacancy'
  const questions = questionsOf(group)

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
        notice={error ? NOTICE[questions.length > 0 ? 'questions' : 'text'] : undefined}
        testId="apply-form"
      >
        <input type="hidden" name="slug" value={group.slug} />
        {questions.map((question) => (
          <TextArea
            key={question}
            name={answerField(question)}
            label={question}
            defaultValue=""
            rows={3}
            required={!isOptional(question)}
            maxLength={APPLICATION_MAX}
            testId="answer"
          />
        ))}
        {questions.length === 0 && (
          <TextArea
            name="text"
            label={soleQuestion(group.kind)}
            defaultValue=""
            rows={6}
            required
            maxLength={APPLICATION_MAX}
            testId="application-text"
          />
        )}
        {isProject(group.kind) && (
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
        {/* Questions make a long form: its red button comes when the page's blue title is out
            of sight, so a blue rule stands above it (Spec 27). */}
        <div className={questions.length > 0 ? 'border-t-[6px] border-blue pt-5' : undefined}>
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
