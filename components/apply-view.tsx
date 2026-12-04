import { sendApplication } from '@/app/projects/actions'
import type { Person } from '@/data/people'
import type { GroupKind } from '@/generated/prisma/client'
import {
  answerField,
  COMMUNITY_QUESTION,
  isOptional,
  questionsOf,
  soleQuestion,
} from '@/lib/applications'
import { firstNameOf } from '@/lib/format'
import type { Kept } from '@/lib/kept'
import { isProject } from '@/lib/kinds'
import { groupPath } from '@/lib/links'
import { FormActions, FormCard, TextArea } from './form'
import { HubFrame } from './hub-frame'
import { Markdown } from './markdown'
import { Crumb } from './crumb'
import { button, PageHead, PrivacyLink } from './ui'

type Applied = {
  kind: GroupKind
  name: string
  slug: string
  expectations: string
  questions: string
  commitment: string
  /** Who reviews: its lead, or a project's creator. */
  lead: { name: string } | null
}

/**
 * The texts of an application, by the names of their fields, with their questions: what
 * stands to copy of one that came back where it can no longer be sent (lib/kept.ts).
 */
export function applicationTexts(group: Pick<Applied, 'kind' | 'questions'>) {
  const asked = questionsOf(group).map((question) => [answerField(question), question])
  return { text: soleQuestion(group.kind), ...Object.fromEntries(asked) }
}

/**
 * The apply page of what is joined by application (a project, a national team): what whoever
 * reviews expects, and its form, as it was sent where it came back (`kept`). Its page has
 * checked that the person may apply.
 */
export function ApplyView({
  person,
  group,
  kept,
}: {
  person: Person
  group: Applied
  kept: Kept | null
}) {
  return (
    <HubFrame person={person} tab={isProject(group.kind) ? 'projects' : 'teams'}>
      <Crumb href={groupPath(group)}>{group.name}</Crumb>
      <PageHead title="Apply to join" />
      {group.expectations && (
        <section className="mb-7" data-testid="expectations">
          <h2 className="mb-3 text-2xl leading-[1.2] font-extrabold tracking-[-0.02em]">
            {group.lead ? `What ${firstNameOf(group.lead.name)} expects` : 'What we expect'}
          </h2>
          <div className="border-l-4 border-blue py-1 pl-[18px]">
            <Markdown>{group.expectations}</Markdown>
          </div>
        </section>
      )}
      <ApplyForm group={group} kept={kept} />
    </HubFrame>
  )
}

/**
 * The form of an application (a project's, a team's, the vacancy's): the questions that were
 * set for it or, where there are none, one text, and for a project the commitment ticked. The
 * application to lead a local group also asks, optionally, which of `communities`, the local
 * communities the applicant is in, it is for (Spec 15). One that came back unsaved shows as
 * it was sent (`kept`), but for the answer to a question that is asked no more.
 */
export function ApplyForm({
  group,
  kept,
  communities = [],
}: {
  group: Pick<Applied, 'kind' | 'slug' | 'questions' | 'commitment'>
  kept: Kept | null
  communities?: { id: string; name: string }[]
}) {
  const questions = questionsOf(group)
  return (
    <FormCard action={sendApplication} kept={kept} testId="apply-form">
      <input type="hidden" name="slug" value={group.slug} />
      {questions.map((question) => (
        <TextArea
          key={question}
          name={answerField(question)}
          label={question}
          defaultValue=""
          kept={kept}
          rows={3}
          required={!isOptional(question)}
          testId="answer"
        />
      ))}
      {questions.length === 0 && (
        <TextArea
          name="text"
          label={soleQuestion(group.kind)}
          defaultValue=""
          kept={kept}
          rows={6}
          required
          testId="application-text"
        />
      )}
      {communities.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="community" className="text-[17px] font-bold">
            {COMMUNITY_QUESTION}
            <span className="font-normal text-muted"> (optional)</span>
          </label>
          <select
            id="community"
            name="community"
            defaultValue={kept?.value('community') ?? ''}
            className="input-box w-full cursor-pointer px-3 py-2.5 leading-[1.45]"
            data-testid="community"
          >
            <option value="">None</option>
            {communities.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
      )}
      {isProject(group.kind) && (
        <label className="flex cursor-pointer items-start gap-3 font-semibold">
          <input
            type="checkbox"
            name="commit"
            defaultChecked={kept?.value('commit') !== undefined}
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
  )
}
