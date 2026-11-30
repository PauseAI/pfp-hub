import Link from 'next/link'
import type { ReactNode } from 'react'
import { createProject, createTemplate } from '@/app/projects/actions'
import type { Template } from '@/data/projects'
import { openLabel } from '@/lib/format'
import type { Kept } from '@/lib/kept'
import { SHARE } from '@/lib/projects'
import { Choice, FormActions, NOT_BLANK, Refused, TextArea, TextField } from './form'
import { KIND } from './group-cards'
import { Markdown } from './markdown'
import { SizeCheck } from './size-check'
import { TemplatePicker } from './template-picker'
import { button, Chip, Folded, quietAction } from './ui'

const LABEL = 'text-[17px] font-bold'

/** A team whose project it may be, as the form names it. */
type TeamChoice = { slug: string; name: string }

/** The form's texts, by name, with their labels; what stands to copy of one that came back. */
export const PROJECT_TEXTS = {
  name: 'Name',
  description: 'Description',
  questions: 'Questions for applicants, one per line',
}

/**
 * The form that creates a project (P 15.4; rule 33), on "Create a project" and wherever else
 * one is started: a team's project (`team`). Its first field is "Create from template"
 * (components/template-picker.tsx), each template named with its kind: picking one fills in the
 * form, and names right below the list the template's line, and the steps or tasks and the
 * resources it brings along; its kind is the template's. `picked` is picked from the start:
 * "Use this template" on its page. Whoever picks "By application" can set the questions an
 * applicant answers. Its last field says who it is shared with (`Share`). `back` is where
 * Cancel leads. One that was not saved comes back as it was sent (`kept`, lib/kept.ts).
 */
export function ProjectForm({
  templates,
  picked,
  teams = [],
  team,
  back,
  kept,
}: {
  templates: Template[]
  /** The address of the template picked from the start. */
  picked?: string
  /** The person's teams, whose project it may be (`listOwnTeams`). */
  teams?: TeamChoice[]
  /** The team it is a project of, picked and fixed: "Create team project" on its page. */
  team?: TeamChoice
  back: string
  kept?: Kept | null
}) {
  const start = templates.find(({ slug }) => slug === (kept?.value('template') ?? picked))
  return (
    <form
      action={createProject}
      className="flex flex-col gap-5 panel p-[18px] sm:p-6"
      data-testid="create-project-form"
    >
      <Refused kept={kept} />
      <SizeCheck />
      {templates.length > 0 && (
        <TemplatePicker
          templates={templates.map((template) => ({
            slug: template.slug,
            name: template.name,
            kind: template.kind,
            kindName: KIND[template.kind],
            hidden: template.hidden,
            description: template.description,
            brings: <Brings template={template} />,
          }))}
          picked={start?.slug}
        />
      )}
      <Start template={start} kept={kept} />
      <JoiningChoice byApplication={false} kept={kept}>
        <TextArea
          name="questions"
          label={PROJECT_TEXTS.questions}
          defaultValue=""
          kept={kept}
          optional
          rows={3}
          testId="questions"
        />
      </JoiningChoice>
      <Share teams={teams} team={team} kept={kept} />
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
 * How a project is joined (`join`, lib/projects.ts: `readJoining`): "Anyone can join" or "By
 * application", below which the questions an applicant answers show while it is picked (the
 * form's own field: `children`). In "Create a project", and in a project's Manage (rule 63;
 * since 2026-11-30), where "Anyone can join" says how many applications wait (`waiting`),
 * which picking it accepts.
 */
export function JoiningChoice({
  byApplication,
  waiting = 0,
  kept,
  children,
}: {
  byApplication: boolean
  waiting?: number
  kept?: Kept | null
  children: ReactNode
}) {
  return (
    <div className="group flex flex-col gap-5">
      <Choice
        name="join"
        legend="Joining"
        options={{ open: openLabel(waiting), application: 'By application' }}
        defaultValue={byApplication ? 'application' : 'open'}
        kept={kept}
        testId="join"
      />
      <div className="hidden group-has-[[value=application]:checked]:block">{children}</div>
    </div>
  )
}

/**
 * What the forms that create a project and a template ask first (lib/projects.ts, `readStart`):
 * a name, Quest or Collab, a description. A template that is picked (`template`) fills them in,
 * and its kind is out of sight: a copy gets the template's.
 */
function Start({ template, kept }: { template?: Template; kept?: Kept | null }) {
  return (
    <>
      <TextField
        name="name"
        label={PROJECT_TEXTS.name}
        defaultValue={template?.name ?? ''}
        kept={kept}
        required
        pattern={NOT_BLANK}
      />
      <Choice
        name="kind"
        legend="Quest or Collab"
        options={{
          quest: `${KIND.quest}: everyone goes through the same steps`,
          collab: `${KIND.collab}: people work on one goal`,
        }}
        defaultValue={template?.kind ?? null}
        kept={kept}
        hidden={template !== undefined}
        testId="kind"
      />
      <TextArea
        name="description"
        label={PROJECT_TEXTS.description}
        defaultValue={template?.description ?? ''}
        kept={kept}
        rows={3}
        markdown
        testId="description"
      />
    </>
  )
}

/** The texts of the form that creates a template, by name, with their labels (`NotSaved`). */
export const TEMPLATE_TEXTS = {
  name: PROJECT_TEXTS.name,
  description: PROJECT_TEXTS.description,
  templateLine: 'What it is a template for',
  resources: 'Resources',
}

/**
 * "Create a template", the admins' (rule 47; since 2026-11-29), from Resources' "Templates":
 * what "Create a project" asks first (`Start`), then what only a template has, the line on what
 * it is a template for, which its card on Resources shows, and its resources, which a copy
 * gets. Nothing of who it is shared with, its team or how it is joined: nobody joins a
 * template. "Create template" makes it hidden, and opens its Manage, where its steps or tasks
 * are added. `back` is where Cancel leads. One that was not saved comes back as it was sent
 * (`kept`, lib/kept.ts).
 */
export function TemplateForm({ back, kept }: { back: string; kept?: Kept | null }) {
  return (
    <form
      action={createTemplate}
      className="flex flex-col gap-5 panel p-[18px] sm:p-6"
      data-testid="create-template-form"
    >
      <Refused kept={kept} />
      <SizeCheck />
      <Start kept={kept} />
      <TextField
        name="templateLine"
        label={TEMPLATE_TEXTS.templateLine}
        defaultValue=""
        kept={kept}
        optional
      />
      <TextArea
        name="resources"
        label={TEMPLATE_TEXTS.resources}
        defaultValue=""
        kept={kept}
        optional
        rows={4}
        markdown
        testId="resources"
      />
      <FormActions>
        <button className={button.ink} data-testid="create">
          Create template
        </button>
        <Link href={back} className={`${quietAction} px-1.5`} data-testid="cancel">
          Cancel
        </Link>
      </FormActions>
    </form>
  )
}

/**
 * Who it is shared with (the vault's project ",get protest project template live on the hub",
 * Spec 14.7), one list in place of the box "List it for everyone": only the people its creator
 * invites, everyone once the core team has approved it (rule 34), or one of the creator's
 * teams, whose page it then stands on. From a team's page that team, picked and fixed: the list
 * shows it, and the form sends it.
 */
function Share({
  teams,
  team,
  kept,
}: {
  teams: TeamChoice[]
  team?: TeamChoice
  kept?: Kept | null
}) {
  if (team) {
    const value = `${SHARE.team}${team.slug}`
    return (
      <>
        <ShareWith value={value} fixed>
          <option value={value}>{team.name}</option>
        </ShareWith>
        <input type="hidden" name="share" value={value} />
      </>
    )
  }
  return (
    <ShareWith value={SHARE.private} kept={kept}>
      <option value={SHARE.private}>{SHARED.private}</option>
      <option value={SHARE.listed}>{SHARED.asked}</option>
      {teams.length > 0 && (
        <optgroup label="Your teams">
          {teams.map(({ slug, name }) => (
            <option key={slug} value={`${SHARE.team}${slug}`}>
              {name}
            </option>
          ))}
        </optgroup>
      )}
    </ShareWith>
  )
}

/** What "Share with" calls whom a project is shared with (`SHARE` in lib/projects.ts). */
export const SHARED = {
  private: 'Only the people you invite',
  /** Asked for, of the core team (rule 34). */
  asked: 'Everyone (needs approval)',
  /** Listed: an admin's choice, which holds at once (rule 47), and what a listed one is. */
  listed: 'Everyone',
}

/**
 * The list "Share with" (`share`), in the form that creates a project and in a project's Manage
 * (since 2026-11-29): its options, `value` picked, or of a form that came back what was sent
 * (`kept`). `fixed`: it shows what is picked, and the person changes nothing of it: the list is
 * disabled, and sends nothing.
 */
export function ShareWith({
  value,
  fixed = false,
  kept,
  children,
}: {
  value: string
  fixed?: boolean
  kept?: Kept | null
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5" data-field="share">
      <label htmlFor="share" className={LABEL}>
        Share with
      </label>
      <select
        id="share"
        name="share"
        defaultValue={fixed ? value : (kept?.value('share') ?? value)}
        disabled={fixed}
        className="input-box w-full cursor-pointer px-3 py-2.5 leading-[1.45] disabled:cursor-default disabled:text-muted"
        data-testid="share"
      >
        {children}
      </select>
    </div>
  )
}

/**
 * Below the list of templates, what the one that is picked brings along: its line on what it
 * is a template for (the vault's project ",get protest project template live on the hub", Spec
 * 14.8), its steps or tasks, and its resources folded, which can be long (a guide), so that
 * the form's fields stay near.
 */
function Brings({ template }: { template: Template }) {
  const titles = template.kind === 'quest' ? template.steps : template.tasks
  return (
    <div className="mt-2 flex flex-col gap-2" data-testid="template-brings">
      {template.templateLine && (
        <p className="text-[15px]" data-testid="template-line">
          {template.templateLine}
        </p>
      )}
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className={LABEL}>{template.kind === 'quest' ? 'Steps' : 'Tasks'}</span>
        <Chip>From the template</Chip>
      </p>
      <ul className="list-disc pl-[22px] marker:text-red">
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
