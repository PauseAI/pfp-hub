import { sendApplication } from '@/app/apply/[slug]/actions'
import type { Person } from '@/data/people'
import type { GroupKind } from '@/generated/prisma/client'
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
import { FormActions, FormCard, TextArea } from './form'
import { HubFrame } from './hub-frame'
import { Markdown } from './markdown'
import { button, Crumb, PageHead, PrivacyLink } from './ui'

// Why the form came back: the browser asks for the same before it sends (components/form.tsx).
const NOTICE = {
  text: 'Write a few lines, and tick the box.',
  questions: 'Answer every question, and tick the box.',
}

/**
 * The apply page of what is joined by application (a project, a local group, a national
 * team, a vacancy): what whoever reviews expects, the questions that were set for it or, where
 * there are none, one text, and for a project the commitment ticked. Its page has checked
 * that the person may apply.
 */
export function ApplyView({
  person,
  group,
  error,
}: {
  person: Person
  group: {
    kind: GroupKind
    name: string
    slug: string
    expectations: string
    questions: string
    commitment: string
    /** Who reviews: its lead, or a project's creator. */
    lead: { name: string } | null
  }
  /** The form came back. */
  error: boolean
}) {
  const isVacancy = group.kind === 'vacancy'
  const questions = questionsOf(group)
  return (
    <HubFrame person={person} tab={isProject(group.kind) ? 'projects' : undefined}>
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
