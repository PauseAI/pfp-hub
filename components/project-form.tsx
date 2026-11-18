import Link from 'next/link'
import { CheckBox, Choice, FormActions, FormCard, Note, TextArea, TextField } from './form'
import { Act } from './mock'
import { button, quietAction } from './ui'

/**
 * The form that creates a project (Spec 15.4), on "Create a project" and wherever else one is
 * started: a team's project. `to` is the page that shows what Create made, where a state has
 * one; `back` is where Cancel leads. `defaults` fill it in ahead: a suggestion.
 */
export function ProjectForm({
  to,
  back,
  defaults = {},
}: {
  to?: string
  back: string
  defaults?: { name?: string; kind?: 'quest' | 'collab'; description?: string }
}) {
  return (
    <FormCard testId="project-form">
      <TextField name="name" label="Name" defaultValue={defaults.name} />
      <Choice
        name="kind"
        legend="Quest or Collab"
        options={{
          quest: 'Quest: everyone goes through the same steps',
          collab: 'Collab: people work on one goal',
        }}
        defaultValue={defaults.kind}
        testId="kind"
      />
      <TextArea
        name="description"
        label="Description"
        rows={3}
        defaultValue={defaults.description}
        testId="description"
      />
      <Choice
        name="join"
        legend="Joining"
        options={{ open: 'Anyone can join', application: 'By application' }}
        defaultValue="open"
        testId="join"
      />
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
