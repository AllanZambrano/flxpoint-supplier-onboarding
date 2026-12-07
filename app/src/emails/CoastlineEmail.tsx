import { Body, Button, Container, Head, Hr, Html, Img, Link, Preview, Section, Text } from '@react-email/components'
import { Fragment } from 'react'
import type { Mail } from '../lib/mail'

/**
 * The one branded template every demo email uses. It renders to real email HTML (tables, inline styles),
 * the same markup an email service like Resend would send; the demo inbox shows it in an iframe.
 */
const font = 'Helvetica, Arial, sans-serif'
const c = { ink: '#151b33', ink2: '#454c66', muted: '#6b7290', line: '#dde1ec', brand: '#3f62ec', paper: '#f5f6fa' }
const p = { fontFamily: font, fontSize: '15px', lineHeight: '24px', color: c.ink2, margin: '0 0 14px' }

/** Groups consecutive "• " lines into one list. */
export const blocks = (body: string[]) => body.reduce<(string | string[])[]>((out, line) => {
  const last = out[out.length - 1]
  if (!line.startsWith('• ')) return [...out, line]
  return Array.isArray(last) ? [...out.slice(0, -1), [...last, line.slice(2)]] : [...out, [line.slice(2)]]
}, [])

/** "Dana, Ops Manager…" or "Thanks, Dana": the button goes above it, not under it. */
const signOff = (b?: string | string[]) => typeof b === 'string' && /^(Dana|Thanks|Thank you|Best)\b/.test(b)
const cta = (label: string) => (
  <Section style={{ margin: '6px 0 18px' }}>
    <Button href="#cta" data-cta="1" style={{ backgroundColor: c.brand, color: '#ffffff', fontFamily: font, fontSize: '15px', fontWeight: 600, borderRadius: '999px', padding: '12px 22px', textDecoration: 'none' }}>{label}</Button>
  </Section>
)

export function CoastlineEmail({ m, origin }: { m: Mail; origin: string }) {
  const toSupplier = m.audience === 'supplier'
  const preview = m.body.find((l, i) => i > 0 && !l.startsWith('• ')) ?? m.subject
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: c.paper, margin: 0, padding: '28px 0' }}>
        <Container style={{ maxWidth: '560px', backgroundColor: '#ffffff', border: `1px solid ${c.line}`, borderRadius: '14px', padding: '28px 32px' }}>
          <Section>
            <Img src={`${origin}/email/coastline-logo.png`} width="28" height="28" alt="" style={{ display: 'inline-block', verticalAlign: 'middle' }} />
            <span style={{ fontFamily: font, fontSize: '17px', fontWeight: 700, color: c.ink, verticalAlign: 'middle', marginLeft: '10px' }}>Coastline Living</span>
          </Section>
          <Hr style={{ borderColor: c.line, margin: '18px 0 22px' }} />
          {blocks(m.body).map((b, i, all) => <Fragment key={i}>
            {m.cta && i === all.length - 1 && signOff(b) && cta(m.cta.label)}
            {Array.isArray(b)
            ? <Section style={{ backgroundColor: c.paper, borderRadius: '10px', padding: '12px 16px', margin: '0 0 14px' }}>
                {b.map((x) => <Text key={x} style={{ ...p, margin: '4px 0' }}>•&nbsp;&nbsp;{x}</Text>)}
              </Section>
            : <Text style={i === 0 ? { ...p, color: c.ink, fontWeight: 600 } : p}>{b}</Text>}
          </Fragment>)}
          {m.cta && !signOff(blocks(m.body).at(-1)) && cta(m.cta.label)}
          <Hr style={{ borderColor: c.line, margin: '22px 0 14px' }} />
          <Text style={{ ...p, fontSize: '12px', lineHeight: '18px', color: c.muted, margin: 0 }}>
            {toSupplier
              ? 'You’re getting this because Coastline Living invited you to sell through them. Coastline will never ask for a password, API key or tax ID by email.'
              : 'Sent from your Coastline supplier portal.'}
          </Text>
          <Text style={{ ...p, fontSize: '12px', lineHeight: '18px', color: c.muted, margin: '8px 0 0' }}>
            Coastline Living · Powered by <Link href="https://flxpoint.com" style={{ color: c.muted, textDecoration: 'underline' }}>Flxpoint</Link>
          </Text>
        </Container>
      </Body>
    </Html>
  )
}
