import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Fragment } from 'react'
import { HubFrame } from '@/components/hub-frame'
import { Markdown } from '@/components/markdown'
import { Crumb } from '@/components/crumb'
import { button, MetaItem, MetaList, PageHead, textLink } from '@/components/ui'
import { getRole } from '@/data/teams'
import { groupPath, profilePath, roleFormPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// A team's role's page (rule 53; since 2026-11-29; the vault's item "create a role feature
// within Teams in the hub", Spec 8), for whoever reads its team's page: its name; "Role", the
// first fact, and who holds it, each opening their profile, then "Open" where it shows as an
// open role while held (since 2026-12-09; the vault's item "let several people share a role of
// a hub team"), or "Open" alone, where nobody holds it; then its text, which says all else of it. Its crumb is its team. Whoever manages the team gets Edit, the role's
// form in Manage, which leads back here. A role gives no rights: nothing here is done.
export default async function RolePage({ params }: PageProps<'/teams/[slug]/roles/[id]'>) {
  const person = await requireInHub()
  const { slug, id } = await params
  const role = await getRole(person, slug, id)
  if (!role) notFound()
  const { holders } = role

  return (
    <HubFrame person={person} tab="teams">
      <Crumb
        href={groupPath(role.team)}
        aside={
          role.canManage && (
            <Link
              href={roleFormPath(role.team, role.id, true)}
              className={button.tool}
              data-testid="edit"
            >
              Edit
            </Link>
          )
        }
      >
        {role.team.name}
      </Crumb>
      <PageHead title={role.name}>
        <MetaList>
          <MetaItem>Role</MetaItem>
          {/* Whoever holds it and shows to the person; of one whose holders do not, neither. */}
          {(role.open || holders.length > 0) && (
            <MetaItem icon={holders.length > 1 ? 'users' : 'user'}>
              <span data-testid="holders">
                {holders.length === 0
                  ? 'Open'
                  : holders.map((holder, index) => (
                      <Fragment key={holder.id}>
                        {index > 0 && ', '}
                        <Link href={profilePath(holder.id)} className={textLink}>
                          {holder.name}
                        </Link>
                      </Fragment>
                    ))}
                {holders.length > 0 && role.open && ' · Open'}
              </span>
            </MetaItem>
          )}
        </MetaList>
      </PageHead>
      {role.description && (
        <div data-testid="role-text">
          <Markdown>{role.description}</Markdown>
        </div>
      )}
    </HubFrame>
  )
}
