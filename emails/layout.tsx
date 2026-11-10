import { Body, Button, Container, Head, Html, Preview, Text } from '@react-email/components'
import type { ReactNode } from 'react'

// The frame and the pieces every email of the hub is built from. Mail clients ignore
// stylesheets, so the styles are inline.

const ink = '#0e1116'
const blue = '#173a8f'
const red = '#d7263d'

const text = { margin: '0 0 16px', fontSize: '16px', lineHeight: '24px', color: ink }

export function EmailLayout({ preview, children }: { preview: string; children: ReactNode }) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body
        style={{
          margin: 0,
          backgroundColor: '#ffffff',
          fontFamily: 'Helvetica, Arial, sans-serif',
        }}
      >
        <Container
          style={{ maxWidth: '520px', padding: '32px 24px', borderTop: `4px solid ${red}` }}
        >
          <Text style={{ ...text, fontWeight: 700 }}>People for a Pause</Text>
          {children}
        </Container>
      </Body>
    </Html>
  )
}

export function Paragraph({ children }: { children: ReactNode }) {
  return <Text style={text}>{children}</Text>
}

export function ActionButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button
      href={href}
      style={{
        margin: '8px 0 24px',
        padding: '12px 24px',
        backgroundColor: blue,
        color: '#ffffff',
        fontSize: '16px',
        fontWeight: 700,
        textDecoration: 'none',
      }}
    >
      {children}
    </Button>
  )
}
