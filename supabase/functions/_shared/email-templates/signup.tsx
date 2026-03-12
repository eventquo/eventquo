/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface SignupEmailProps {
  siteName: string
  siteUrl: string
  recipient: string
  confirmationUrl: string
}

export const SignupEmail = ({
  siteName,
  siteUrl,
  recipient,
  confirmationUrl,
}: SignupEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head>
      <meta name="color-scheme" content="light" />
      <meta name="supported-color-schemes" content="light" />
    </Head>
    <Preview>Verify your email for EventQuo</Preview>
    <Body style={main}>
      <Container style={card}>
        <Section style={logoSection}>
          <Img src="https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/logo.png" alt="EventQuo" width="160" height="auto" style={logo} />
        </Section>
        <Section style={divider} />
        <Heading style={h1}>Verify your email</Heading>
        <Text style={text}>
          Welcome to{' '}
          <Link href={siteUrl} style={link}>
            <strong>EventQuo</strong>
          </Link>
          ! We're excited to have you on board.
        </Text>
        <Text style={text}>
          Please confirm your email address ({recipient}) by clicking below:
        </Text>
        <Section style={buttonSection}>
          <Button style={button} href={confirmationUrl}>
            Verify Email
          </Button>
        </Section>
        <Section style={divider} />
        <Text style={footer}>
          If you didn't create an account, you can safely ignore this email.
        </Text>
        <Text style={footerBrand}>
          © EventQuo · Thoughtfully planned. Locally curated.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default SignupEmail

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
const link = { color: '#131919', textDecoration: 'underline' }
const buttonSection = { textAlign: 'center' as const, margin: '28px 0' }
const button = {
  backgroundColor: '#131919',
  color: '#e2dad4',
  fontSize: '14px',
  fontWeight: '600' as const,
  borderRadius: '6px',
  padding: '14px 28px',
  textDecoration: 'none',
  letterSpacing: '0.02em',
}
const footer = { fontSize: '12px', color: '#8a8f8f', margin: '0 0 8px', lineHeight: '1.5' }
const footerBrand = { fontSize: '11px', color: '#b0b5b5', margin: '0', letterSpacing: '0.02em' }
