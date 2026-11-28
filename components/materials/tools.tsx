import { Block, Card, Grid } from '@/components/ui'

/** The tools, each with its line: written here, not in the Resources page's content (README, Materials). */
const TOOLS = [
  {
    href: '/resources/materials',
    title: 'Materials maker',
    line: 'Flyers, handouts, posters, social posts, event covers and business cards, in our look.',
  },
  {
    href: '/resources/qr',
    title: 'QR code generator',
    line: 'A QR code for any link, with our logo in the middle.',
  },
]

/**
 * Resources' "Tools", below its templates, for everyone in the hub: a small card per tool that
 * opens its page, as a template's card does.
 */
export function Tools() {
  return (
    <Block title="Tools" testId="tools">
      <Grid>
        {TOOLS.map((tool) => (
          <Card key={tool.href} href={tool.href} title={tool.title} small testId="tool">
            <p className="text-[15px]" data-testid="tool-line">
              {tool.line}
            </p>
          </Card>
        ))}
      </Grid>
    </Block>
  )
}
