import Link from 'next/link'
import { notFound } from 'next/navigation'
import { NOT_BLANK, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, Crumb, Empty, PageHead } from '@/components/ui'
import { getManaged } from '@/data/manage'
import { listAddable, listMembers } from '@/data/memberships'
import { isTeam } from '@/lib/kinds'
import { addMemberPath, managePath, profilePath } from '@/lib/links'
import { NAME_MAX, readSought } from '@/lib/profile'
import { requireInHub } from '@/lib/session'
import { placeOf } from '@/lib/zip'
import { addToTeam } from '../actions'

// "Add a member" (rule 51; since 2026-11-29), from the members in a team's Manage, for admins:
// a name, or a part of one, and Find; then whoever is in the hub by that name and not in the
// team yet, by name, each with where they live and Add, which makes them a team member at once
// and comes back here with the same name, saying whom it added. Nobody is emailed. Not for a
// hidden team, which whoever was added could not open (rule 14).
export default async function AddMemberPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/add-member'>) {
  const person = await requireInHub()
  const group = await getManaged(person, { slug: (await params).slug })
  if (!group || !person.isAdmin || !isTeam(group.kind) || group.hidden) notFound()
  const query = await searchParams
  const name = readSought(query.name)
  const [found, members] = await Promise.all([
    name ? listAddable(person, group.id, name) : null,
    typeof query.added === 'string' ? listMembers(person, group.id) : null,
  ])
  const added = members?.find(({ id }) => id === query.added)

  return (
    <HubFrame person={person}>
      <Crumb href={`${managePath(group)}#members`}>Manage</Crumb>
      <PageHead tool eyebrow={group.name} title="Add a member" />
      <form
        action={addMemberPath(group)}
        className="flex flex-wrap items-end gap-3 panel p-[18px] sm:p-6"
        data-testid="find-member"
      >
        <div className="min-w-0 flex-1 basis-[220px]">
          <TextField
            name="name"
            label="Name"
            defaultValue={name}
            required
            pattern={NOT_BLANK}
            maxLength={NAME_MAX}
          />
        </div>
        <button className={button.ink} data-testid="find">
          Find
        </button>
      </form>
      {added && (
        <p role="status" className="mt-5 border-l-4 border-blue pl-3 font-bold" data-testid="added">
          Added {added.name}.
        </p>
      )}
      {found &&
        (found.length > 0 ? (
          <ul className="mt-5 panel" data-testid="addable">
            {found.map((one) => {
              const place = placeOf(one)
              return (
                <li
                  key={one.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 border-line px-4 py-2.5 not-first:border-t"
                  data-testid="addable-person"
                >
                  <span>
                    <Link href={profilePath(one.id)} className="font-bold hover:underline">
                      {one.name}
                    </Link>
                    {place && <span className="text-muted"> · {place}</span>}
                  </span>
                  <form action={addToTeam.bind(null, one.id)} className="ml-auto">
                    <input type="hidden" name="group" value={group.id} />
                    <input type="hidden" name="name" value={name} />
                    <button className={button.tool} data-testid="add">
                      Add
                    </button>
                  </form>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="mt-5">
            <Empty testId="nobody-found">Nobody to add by that name.</Empty>
          </div>
        ))}
    </HubFrame>
  )
}
