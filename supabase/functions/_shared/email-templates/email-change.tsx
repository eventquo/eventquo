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

const LOGO_URL = 'https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/eventquo-logo-dark.png'

interface EmailChangeEmailProps {
  siteName: string
  email: string
  newEmail: string
  confirmationUrl: string
}

export const EmailChangeEmail = ({ siteName, email, newEmail, confirmationUrl }: EmailChangeEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Confirm your email change for {siteName}</Preview>
    <Body style={main}>
      <Container style={card}>
        <Img src={LOGO_URL} alt="EventQuo" width="160" height="auto" style={logo} />
        <Heading style={h1}>Confirm your email change</Heading>
        <Text style={text}>
          You requested to change your email address for {siteName} from{' '}
          <Link href={`mailto:${email}`} style={link}>{email}</Link>{' '}to{' '}
          <Link href={`mailto:${newEmail}`} style={link}>{newEmail}</Link>.
        </Text>
        <Text style={text}>Click the button below to confirm this change:</Text>
        <Section style={btnWrap}>
          <Button style={button} href={confirmationUrl}>Confirm Email Change</Button>
        </Section>
        <Text style={footer}>If you didn't request this change, please secure your account immediately.</Text>
      </Container>
    </Body>
  </Html>
)

export default EmailChangeEmail

const main = { backgroundColor: '#ffffff', fontFamily: "'Poppins', Arial, sans-serif" }
const card = { maxWidth: '480px', margin: '40px auto', padding: '32px 28px', border: '1px solid #e2dad4', borderRadius: '6px' }
const h1 = { fontSize: '22px', fontWeight: '600' as const, color: '#131919', margin: '0 0 20px' }
const text = { fontSize: '14px', color: '#4a4a4a', lineHeight: '1.6', margin: '0 0 20px' }
const link = { color: '#131919', textDecoration: 'underline' }
const btnWrap = { textAlign: 'center' as const, margin: '8px 0 28px' }
const button = { backgroundColor: '#131919', color: '#e2dad4', fontSize: '14px', fontWeight: '500' as const, borderRadius: '6px', padding: '12px 24px', textDecoration: 'none' }
const logo = { margin: '0 0 24px' }
const footer = { fontSize: '12px', color: '#999999', margin: '20px 0 0' }
