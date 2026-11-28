import Link from 'next/link'
import { createProject } from '@/app/projects/actions'
import type { Template } from '@/data/projects'
import { NAME_MAX, TEXT_MAX } from '@/lib/manage'
import { CheckBox, Choice, FormActions, NOT_BLANK, Note, TextArea, TextField } from './form'
import { KIND } from './group-cards'
import { Markdown } from './markdown'
import { TemplatePicker } from './template-picker'
import { button, Chip, Folded, quietAction } from './ui'

const LABEL = 'text-[17px] font-bold'

/**
 * The form that creates a project (P 15.4; rule 33), on "Create a project" and wherever else
 * one is started: a team's project (`team`). Its first field is "Create from template"
 * (components/template-picker.tsx), each template named with its kind: picking one fills in the
 * form, and names right below the list the steps or tasks and the resources the template brings
 * along; its kind is the template's. Whoever picks "By application" can set the questions an
 * applicant answers. A
 * project of no team can ask to be listed for everyone. `back` is where Cancel leads.
 */
export function ProjectForm({
  templates,
  team,
  back,
  notice,
}: {
  templates: Template[]
  /** The team it is a project of, by its address. */
  team?: string
  back: string
  notice?: string
}) {
  return (
    <form
      action={createProject}
      className="flex flex-col gap-5 border-2 border-ink bg-paper p-[18px] sm:p-6"
      data-testid="create-project-form"
    >
      {notice && (
        <p role="status" className="border-l-4 border-red pl-3 font-bold" data-testid="notice">
          {notice}
        </p>
      )}
      {templates.length > 0 && (
        <TemplatePicker
          templates={templates.map((template) => ({
            slug: template.slug,
            name: template.name,
            kind: template.kind,
            kindName: KIND[template.kind],
            description: template.description,
            brings: <Brings template={template} />,
          }))}
        />
      )}
      {team && <input type="hidden" name="team" value={team} />}
      <TextField
        name="name"
        label="Name"
        defaultValue=""
        required
        pattern={NOT_BLANK}
        maxLength={NAME_MAX}
      />
      <Choice
        name="kind"
        legend="Quest or Collab"
        options={{
          quest: `${KIND.quest}: everyone goes through the same steps`,
          collab: `${KIND.collab}: people work on one goal`,
        }}
        defaultValue={null}
        testId="kind"
      />
      <TextArea
        name="description"
        label="Description"
        defaultValue=""
        rows={3}
        maxLength={TEXT_MAX}
        markdown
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
            defaultValue=""
            optional
            rows={3}
            maxLength={TEXT_MAX}
            testId="questions"
          />
        </div>
      </div>
      {!team && (
        <div className="flex flex-col gap-1.5">
          <CheckBox name="listed" label="List it for everyone" testId="listed" />
          <Note of="listed">
            Needs the core team’s approval. Until then only you and the people you invite see it.
          </Note>
        </div>
      )}
      <FormActions>
        <button className={button.primary} data-testid="create">
          Create project
        </button>
        <Link href={back} className={`${quietAction} px-1.5`} data-testid="cancel">
          Cancel
        </Link>
      </FormActions>
    </form>
  )
}

/**
 * Below the list of templates, what the one that is picked brings along: its steps or tasks,
 * and its resources folded, which can be long (a guide), so that the form's fields stay near.
 */
function Brings({ template }: { template: Template }) {
  const titles = template.kind === 'quest' ? template.steps : template.tasks
  return (
    <div className="mt-2 flex flex-col gap-2" data-testid="template-brings">
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className={LABEL}>{template.kind === 'quest' ? 'Steps' : 'Tasks'}</span>
        <Chip>From the template</Chip>
      </p>
      <ul className="list-[square] pl-[22px] marker:text-red">
        {titles.map((title, index) => (
          <li key={index}>{title}</li>
        ))}
      </ul>
      {template.resources && (
        <Folded title="Resources" testId="template-resources">
          <Markdown>{template.resources}</Markdown>
        </Folded>
      )}
    </div>
  )
}
