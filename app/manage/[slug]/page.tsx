import Link from 'next/link'
import { notFound } from 'next/navigation'
import { FormActions, FormCard, Marks, TextField } from '@/components/form'
import { MemberList } from '@/components/group-view'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Block, button, Crumb, Empty, PageHead, quietAction } from '@/components/ui'
import { getManaged, type ManagedGroup } from '@/data/manage'
import { listMembers } from '@/data/memberships'
import type { GroupKind } from '@/generated/prisma/client'
import { minutesLabel } from '@/lib/format'
import { contentFormPath, groupPath, stepFormPath } from '@/lib/links'
import { hasLead, hasSteps, SLUG_MAX } from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'
import { deleteGroup, moveStepDown, moveStepUp, saveSettings } from './actions'

// Manage (Spec 18): the page of a group's lead and of admins, one for a stream, a local group,
// Quick actions and a vacancy. Top to bottom: the members; the steps as a list; and for admins
// the lead, the page's address and the way out of the hub (Spec 15). What the group's pages
// show is changed in a form of its own, behind "Edit content", and so is each step: a long
// text shares its page with no other button that could take it away unsaved. Anybody else
// finds nothing here.
//
// Where the later slices attach: the applications that wait and those decided come first, above
// the members (slice 2); who of the members has connected Discord, and the group's channel,
// among what admins set (slice 3).

const NOTICES: Record<string, string> = {
  invalid: 'Check the address and the lead’s email.',
  'unknown-lead': 'Nobody has signed up with that email.',
  'address-taken': 'Another page has that address.',
}

// What goes with a group that is removed: the status line beside the button, after its name.
const LOST: Record<GroupKind, string> = {
  stream: 'with its steps, members and applications.',
  quick_actions: 'with its steps and members.',
  local_group: 'with its members and applications.',
  vacancy: 'with its applications.',
}

export default async function ManagePage({ params, searchParams }: PageProps<'/manage/[slug]'>) {
  const person = await requireOnboarded()
  const group = await getManaged(person, { slug: (await params).slug })
  if (!group) notFound()
  const { error } = await searchParams
  // A vacancy has applicants and no members (Spec 16).
  const members = group.kind === 'vacancy' ? null : await listMembers(person, group.id)
  const groupId = <input type="hidden" name="group" value={group.id} />

  return (
    <HubFrame person={person}>
      <Crumb href={groupPath(group)}>{group.name}</Crumb>
      <PageHead
        tool
        eyebrow="Manage"
        title={group.name}
        action={
          <Link href={contentFormPath(group)} className={button.tool} data-testid="edit-content">
            Edit content
          </Link>
        }
      />

      {members && (
        <Block title="Members" testId="manage-members">
          {members.length > 0 ? (
            <MemberList members={members} leadId={group.leadId ?? undefined} />
          ) : (
            <Empty testId="no-members">No members yet.</Empty>
          )}
        </Block>
      )}

      {hasSteps(group.kind) && <Steps group={group} />}

      {person.isAdmin && (
        <Block title="Admin" id="admin" testId="admin">
          <FormCard
            action={saveSettings}
            notice={
              typeof error === 'string' && Object.hasOwn(NOTICES, error)
                ? NOTICES[error]
                : undefined
            }
            testId="settings-form"
          >
            {groupId}
            <Marks of={{ slug: group.slug, leadEmail: group.leadEmail }} />
            {hasLead(group.kind) && (
              <TextField
                name="leadEmail"
                label="Lead’s email"
                type="email"
                defaultValue={group.leadEmail ?? ''}
                maxLength={254}
              />
            )}
            <TextField
              name="slug"
              label="Address"
              before={groupPath({ kind: group.kind, slug: '' })}
              defaultValue={group.slug}
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              maxLength={SLUG_MAX}
            />
            <FormActions>
              <button className={button.ink} data-testid="save-settings">
                Save
              </button>
            </FormActions>
          </FormCard>
          <details className="mt-5" data-testid="remove">
            <summary className={`${quietAction} text-red`}>Remove from the hub</summary>
            <form action={deleteGroup} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              {groupId}
              <button className={button.danger} data-testid="remove-confirm">
                Remove
              </button>
              <p className="text-[15px] text-muted" data-testid="remove-what">
                {group.name}, {LOST[group.kind]}
              </p>
            </form>
          </details>
        </Block>
      )}
    </HubFrame>
  )
}

/** The steps as a list (Spec 18): each opens its form; the arrows move it; below, a new one. */
function Steps({ group }: { group: ManagedGroup }) {
  const last = group.steps.length - 1
  return (
    <Block title="Steps" id="steps" testId="manage-steps">
      {group.steps.length > 0 && (
        <ol className="mb-4 border-2 border-ink bg-paper">
          {group.steps.map((step, index) => (
            <li
              key={step.id}
              className="relative flex items-center gap-3.5 border-line px-4 py-3 not-first:border-t"
              data-testid="manage-step"
            >
              <span className="grid size-7 flex-none place-items-center border-2 border-[#9a9b9f] bg-white text-sm font-extrabold text-muted">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <Link
                  href={stepFormPath(group, step.id)}
                  className="text-[17px] font-bold after:absolute after:inset-0 hover:underline"
                >
                  {step.title}
                </Link>
                {step.minutes !== null && (
                  <span className="block text-sm text-muted">{minutesLabel(step.minutes)}</span>
                )}
              </div>
              <div className="relative flex flex-none gap-1.5">
                <Move action={moveStepUp} step={step.id} off={index === 0} up />
                <Move action={moveStepDown} step={step.id} off={index === last} />
              </div>
            </li>
          ))}
        </ol>
      )}
      <Link href={stepFormPath(group)} className={button.tool} data-testid="add-step">
        Add a step
      </Link>
    </Block>
  )
}

/** A step's way one place up or down; at the end of the list it is there and does nothing. */
function Move({
  action,
  step,
  off,
  up = false,
}: {
  action: (formData: FormData) => Promise<void>
  step: string
  off: boolean
  up?: boolean
}) {
  return (
    <form action={action}>
      <input type="hidden" name="step" value={step} />
      <button
        disabled={off}
        className={`${button.tool} disabled:cursor-default disabled:opacity-25 disabled:hover:bg-white`}
        aria-label={up ? 'Move up' : 'Move down'}
        data-testid={up ? 'move-up' : 'move-down'}
      >
        <Icon name={up ? 'up' : 'down'} />
      </button>
    </form>
  )
}
