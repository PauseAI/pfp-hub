import Link from 'next/link'
import { TEMPLATES, type Template } from '@/world'
import { CheckBox, Choice, FormActions, FormCard, LABEL, Note, TextArea, TextField } from './form'
import { Act, DocList } from './mock'
import { TemplateSelect } from './template-select'
import { button, Chip, quietAction } from './ui'

/**
 * The form that creates a project (Spec 15.4), on "Create a project" and wherever else one is
 * started: a team's project. Its first field is "Create from template": with a `template` the
 * form is filled in from it and names, right below, the tasks and the how-to it brings along. `pageOf` says
 * where the form filled in from a template stands, and where the empty one. `to` is the page
 * that shows what Create made, where a state has one; `back` is where Cancel leads. Whoever
 * picks "By application" can set the questions an applicant answers.
 */
export function ProjectForm({
  to,
  back,
  template,
  pageOf,
}: {
  to?: string
  back: string
  template?: Template
  pageOf: (template?: string) => string
}) {
  return (
    <FormCard key={template?.slug ?? ''} testId="project-form">
      <TemplateSelect
        current={template?.slug ?? ''}
        options={[
          { value: '', label: 'No template', href: pageOf() },
          ...TEMPLATES.map(({ slug, name }) => ({ value: slug, label: name, href: pageOf(slug) })),
        ]}
      />
      {template && (
        <div className="flex flex-col gap-2" data-testid="template-tasks">
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className={LABEL}>Tasks</span>
            <Chip>From the template</Chip>
          </p>
          <ul className="list-[square] pl-[22px] marker:text-red">
            {template.tasks.map((task) => (
              <li key={task}>{task}</li>
            ))}
          </ul>
          <DocList docs={[template.doc]} />
        </div>
      )}
      <TextField name="name" label="Name" defaultValue={template?.name} />
      <Choice
        name="kind"
        legend="Quest or Collab"
        options={{
          quest: 'Quest: everyone goes through the same steps',
          collab: 'Collab: people work on one goal',
        }}
        defaultValue={template && 'collab'}
        testId="kind"
      />
      <TextArea
        name="description"
        label="Description"
        rows={3}
        defaultValue={template?.line}
        testId="description"
      />
      <div className="group flex flex-col gap-5">
        <Choice
          name="join"
          legend="Joining"
          options={{ open: 'Anyone can join', application: 'By application' }}
          defaultValue="open"
          testId="join"
        />
        <div className="hidden group-has-[[value=application]:checked]:block">
          <TextArea
            name="questions"
            label="Questions for applicants, one per line"
            optional
            rows={3}
            testId="questions"
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <CheckBox name="listed" label="List it for everyone" testId="listed" />
        <Note of="listed">
          Needs the core team’s approval. Until then only you and the people you invite see it.
        </Note>
      </div>
      <FormActions>
        <Act to={to} className={button.primary} testId="create">
          Create project
        </Act>
        <Link href={back} className={`${quietAction} px-1.5`} data-testid="cancel">
          Cancel
        </Link>
      </FormActions>
    </FormCard>
  )
}
