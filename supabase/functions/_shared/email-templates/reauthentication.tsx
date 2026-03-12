/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head>
      <meta name="color-scheme" content="light" />
      <meta name="supported-color-schemes" content="light" />
    </Head>
    <Preview>Your verification code for EventQuo</Preview>
    <Body style={main}>
      <Container style={card}>
        <Section style={logoSection}>
          <Img src="https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/logo.png" alt="EventQuo" width="160" height="auto" style={logo} />
        </Section>
        <Section style={divider} />
        <Heading style={h1}>Your verification code</Heading>
        <Text style={text}>Use the code below to confirm your identity:</Text>
        <Section style={codeContainer}>
          <Text style={codeStyle}>{token}</Text>
        </Section>
        <Section style={divider} />
        <Text style={footer}>
          This code will expire shortly. If you didn't request this, you can safely ignore this email.
        </Text>
        <Text style={footerBrand}>
          © EventQuo · Thoughtfully planned. Locally curated.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default ReauthenticationEmail

const main = {
  backgroundColor: '#ffffff',
  fontFamily: "'Poppins', 'Raleway', 'Helvetica Neue', Arial, sans-serif",
  padding: '40px 20px',
}
const card = {
  backgroundColor: '#ffffff',
  border: '1px solid #e2dad4',
  borderRadius: '8px',
  padding: '40px 32px',
  maxWidth: '480px',
  margin: '0 auto',
}
const logoSection = { textAlign: 'center' as const, marginBottom: '24px' }
const logo = { margin: '0 auto' }
const divider = { borderTop: '1px solid #f0ece8', margin: '24px 0' }
const h1 = {
  fontSize: '24px',
  fontWeight: '600' as const,
  color: '#131919',
  margin: '0 0 16px',
  letterSpacing: '-0.01em',
}
const text = {
  fontSize: '15px',
  color: '#4a4f4f',
  lineHeight: '1.6',
  margin: '0 0 16px',
}
const codeContainer = {
  textAlign: 'center' as const,
  margin: '24px 0',
  padding: '20px',
  backgroundColor: '#f0ece8',
  borderRadius: '8px',
}
const codeStyle = {
  fontFamily: "'SF Mono', 'Fira Code', Courier, monospace",
  fontSize: '28px',
  fontWeight: '700' as const,
  color: '#131919',
  letterSpacing: '0.15em',
  margin: '0',
}
const footer = { fontSize: '12px', color: '#8a8f8f', margin: '0 0 8px', lineHeight: '1.5' }
const footerBrand = { fontSize: '11px', color: '#b0b5b5', margin: '0', letterSpacing: '0.02em' }
