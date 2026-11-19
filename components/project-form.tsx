import Link from 'next/link'
import { createProject } from '@/app/projects/actions'
import type { Template } from '@/data/projects'
import { NAME_MAX, TEXT_MAX } from '@/lib/manage'
import { CheckBox, Choice, FormActions, NOT_BLANK, Note, TextArea, TextField } from './form'
import { KIND } from './group-cards'
import { Markdown } from './markdown'
import { button, Chip, quietAction } from './ui'

const LABEL = 'text-[17px] font-bold'

/**
 * The form that creates a project (P 15.4; rule 33), on "Create a project" and wherever else
 * one is started: a team's project (`team`). Its first field is "Create from template": each
 * choice is this page with the form filled in from that template (`pageOf`), so "Use
 * template" opens it, without a script; the form then names, right below, the steps or tasks
 * and the resources the template brings along, and its kind is the template's. Whoever picks
 * "By application" can set the questions an applicant answers. A project of no team can ask to
 * be listed for everyone. `back` is where Cancel leads.
 */
export function ProjectForm({
  templates,
  template,
  team,
  page,
  back,
  notice,
}: {
  templates: Template[]
  template?: Template
  /** The team it is a project of, by its address. */
  team?: string
  /** The address of this form, which "Use template" opens with the template it picked. */
  page: string
  back: string
  notice?: string
}) {
  const brings = template && (template.kind === 'quest' ? template.steps : template.tasks)
  return (
    <div
      className="flex flex-col gap-5 border-2 border-ink bg-paper p-[18px] sm:p-6"
      data-testid="project-form"
    >
      {notice && (
        <p role="status" className="border-l-4 border-red pl-3 font-bold" data-testid="notice">
          {notice}
        </p>
      )}
      {templates.length > 0 && (
        <form action={page} className="flex flex-col gap-1.5" data-field="template">
          <label htmlFor="template" className={LABEL}>
            Create from template
          </label>
          <div className="flex flex-wrap gap-2">
            <select
              id="template"
              name="template"
              defaultValue={template?.slug ?? ''}
              className="min-w-0 flex-1 cursor-pointer border-2 border-ink bg-white px-3 py-2.5 leading-[1.45] focus:border-blue focus:outline-none"
              data-testid="template"
            >
              <option value="">No template</option>
              {templates.map(({ slug, name }) => (
                <option key={slug} value={slug}>
                  {name}
                </option>
              ))}
            </select>
            <button className={`${button.tool} min-h-11`} data-testid="use-template">
              Use template
            </button>
          </div>
        </form>
      )}
      <form
        action={createProject}
        key={template?.slug ?? ''}
        className="flex flex-col gap-5"
        data-testid="create-project-form"
      >
        {template && <input type="hidden" name="template" value={template.slug} />}
        {team && <input type="hidden" name="team" value={team} />}
        {template && (
          <div className="flex flex-col gap-2" data-testid="template-brings">
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className={LABEL}>{template.kind === 'quest' ? 'Steps' : 'Tasks'}</span>
              <Chip>From the template</Chip>
            </p>
            <ul className="list-[square] pl-[22px] marker:text-red">
              {brings?.map((title, index) => (
                <li key={index}>{title}</li>
              ))}
            </ul>
            {template.resources && <Markdown>{template.resources}</Markdown>}
          </div>
        )}
        <TextField
          name="name"
          label="Name"
          defaultValue={template?.name ?? ''}
          required
          pattern={NOT_BLANK}
          maxLength={NAME_MAX}
        />
        {template ? (
          <input type="hidden" name="kind" value={template.kind} />
        ) : (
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
        )}
        <TextArea
          name="description"
          label="Description"
          defaultValue={template?.description ?? ''}
          rows={3}
          maxLength={TEXT_MAX}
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
    </div>
  )
}
