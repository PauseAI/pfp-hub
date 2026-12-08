import { Link, Text } from '@react-email/components'
import { NEARBY_MILES } from '@/lib/links'
import { ActionButton, EmailLayout, Foot, Paragraph } from './layout'

// The email of the local circles that started near its reader (rule 69 of data/rules.ts; since
// 2026-12-08, the vault's item "send a weekly email of new local circles near each member"), in
// the voice of the email on being added (Simon's of 2026-12-08): a greeting, no header. One
// circle is a sentence and its button; several are a list, each by its name, which opens its
// page. Each says how far it is, who started it (as the reader may read the name, rule 6;
// nobody for one an admin added) and how many others are in it. At the foot why it came, with
// the page that turns it off (`settings`, lib/email-links.ts). Its words are the core team's to
// change.

const ink = '#0e1116'
const blue = '#173a8f'

/** A circle as the email lists it: its name as the email says it, and its page. */
export type CircleItem = {
  name: string
  miles: number
  starter: string | null
  /** How many are in it besides its starter. */
  others: number
  url: string
}

export const circlesSubject = (circles: CircleItem[]) =>
  circles.length === 1
    ? `A new local circle near you: ${circles[0].name}`
    : `${circles.length} new local circles near you`

/** How far it is, in whole miles, 1 at least. */
function far(miles: number): string {
  const whole = Math.max(1, Math.round(miles))
  return `${whole} ${whole === 1 ? 'mile' : 'miles'} from you`
}

/** Who is in it besides its starter, as a list's line says it. */
function inIt({ starter, others }: CircleItem): string {
  if (others === 0) return starter ? 'nobody else in it yet' : 'nobody in it yet'
  return `${others} ${starter ? 'other ' : ''}${others === 1 ? 'person' : 'people'} in it`
}

/** The same as the sentences after the one circle's. */
function joinIt({ starter, others }: CircleItem): string {
  const other = starter ? 'other ' : ''
  if (others === 0)
    return `Nobody ${starter ? 'else ' : ''}is in it yet. Want to be the first to join?`
  const people = others === 1 ? 'person is' : 'people are'
  return `So far ${others === 1 ? 'one' : others} ${other}${people} in it. Want to join them?`
}

export function CirclesEmail({
  circles,
  name,
  settings,
}: {
  circles: CircleItem[]
  /** The reader's name to greet by (`greetingNameOf`); null: "Hi,". */
  name: string | null
  settings: string
}) {
  const [one] = circles
  const single = circles.length === 1
  const opening = single
    ? one.starter
      ? `${one.starter} started a local circle ${far(one.miles)}: ${one.name}.`
      : `There’s a new local circle ${far(one.miles)}: ${one.name}.`
    : 'These local circles started near you:'
  const preview = single ? opening : `${opening} ${circles.map((c) => c.name).join(', ')}`
  return (
    <EmailLayout preview={preview} header={false}>
      <Paragraph>{name ? `Hi ${name},` : 'Hi,'}</Paragraph>
      {single ? (
        <>
          <Paragraph>
            {opening} {joinIt(one)}
          </Paragraph>
          <ActionButton href={one.url}>Open {one.name}</ActionButton>
        </>
      ) : (
        <>
          <Paragraph>{opening}</Paragraph>
          {circles.map((circle) => (
            <div key={circle.url} style={{ margin: '0 0 20px' }}>
              <Text
                style={{ margin: '0 0 4px', fontSize: '18px', lineHeight: '26px', fontWeight: 700 }}
              >
                <Link href={circle.url} style={{ color: blue, textDecoration: 'underline' }}>
                  {circle.name}
                </Link>
              </Text>
              <Text style={{ margin: 0, fontSize: '16px', lineHeight: '24px', color: ink }}>
                {[far(circle.miles), circle.starter && `started by ${circle.starter}`, inIt(circle)]
                  .filter(Boolean)
                  .join(', ')}
              </Text>
            </div>
          ))}
          <Paragraph>Want to join one of them?</Paragraph>
        </>
      )}
      <Paragraph>The People for a Pause team</Paragraph>
      <Foot settings={settings}>
        {`We email you on Mondays when a local circle starts within ${NEARBY_MILES} miles of you.`}
      </Foot>
    </EmailLayout>
  )
}
