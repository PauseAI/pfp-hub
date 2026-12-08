import { Link, Text } from '@react-email/components'
import { ActionButton, EmailLayout, Foot, Paragraph } from './layout'

// The email of the hub's new projects (rule 69 of data/rules.ts; since 2026-12-08, the vault's
// item "send a weekly digest of new hub projects"): each project listed for everyone since the
// reader's last one, by its name, which opens its page, with the line on its card and the time
// it takes; the button to all projects; and at the foot how often it comes, with the page that
// changes that (`settings`, lib/email-links.ts). It names nobody. Its words are the core team's
// to change.

const ink = '#0e1116'
const blue = '#173a8f'
const muted = '#5b6370'

/** A project as the email lists it: its name and line as the email says them, and its page. */
export type DigestProject = { name: string; line: string; commitment: string; url: string }

export const digestSubject = (projects: DigestProject[]) =>
  projects.length === 1
    ? `New project in the volunteer hub: ${projects[0].name}`
    : `${projects.length} new projects in the volunteer hub`

export function DigestEmail({
  projects,
  monthly,
  all,
  settings,
}: {
  projects: DigestProject[]
  /** It comes once a month, not once a week. */
  monthly: boolean
  /** The page of all projects. */
  all: string
  settings: string
}) {
  const span = monthly ? 'month' : 'week'
  const opening =
    projects.length === 1
      ? `This project is new in the volunteer hub this ${span}. You can join it from its page.`
      : `These projects are new in the volunteer hub this ${span}. You can join each from its page.`
  return (
    <EmailLayout preview={`${opening} ${projects.map(({ name }) => name).join(', ')}`}>
      <Paragraph>{opening}</Paragraph>
      {projects.map(({ name, line, commitment, url }) => (
        <div key={url} style={{ margin: '0 0 20px' }}>
          <Text
            style={{ margin: '0 0 4px', fontSize: '18px', lineHeight: '26px', fontWeight: 700 }}
          >
            <Link href={url} style={{ color: blue, textDecoration: 'underline' }}>
              {name}
            </Link>
          </Text>
          {line && (
            <Text style={{ margin: '0 0 4px', fontSize: '16px', lineHeight: '24px', color: ink }}>
              {line}
            </Text>
          )}
          {commitment && (
            <Text style={{ margin: 0, fontSize: '14px', lineHeight: '20px', color: muted }}>
              {commitment}
            </Text>
          )}
        </div>
      ))}
      <ActionButton href={all}>See all projects</ActionButton>
      <Paragraph>The People for a Pause team</Paragraph>
      <Foot settings={settings}>{`We email you the hub’s new projects once a ${span}.`}</Foot>
    </EmailLayout>
  )
}
