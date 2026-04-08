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
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'

const LOGO_URL = 'https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/eventquo-logo-dark.png'

interface RecoveryEmailProps {
  siteName: string
  confirmationUrl: string
}

export const RecoveryEmail = ({ siteName, confirmationUrl }: RecoveryEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Reset your password for {siteName}</Preview>
    <Body style={main}>
      <Container style={card}>
        <Img src={LOGO_URL} alt="EventQuo" width="160" height="auto" style={logo} />
        <Heading style={h1}>Reset your password</Heading>
        <Text style={text}>
          We received a request to reset your password for {siteName}. Click the button below to choose a new password.
        </Text>
        <Section style={btnWrap}>
          <Button style={button} href={confirmationUrl}>Reset Password</Button>
        </Section>
        <Text style={footer}>If you didn't request a password reset, you can safely ignore this email.</Text>
      </Container>
    </Body>
  </Html>
)

export default RecoveryEmail

const main = { backgroundColor: '#ffffff', fontFamily: "'Poppins', Arial, sans-serif" }
const card = { maxWidth: '480px', margin: '40px auto', padding: '32px 28px', border: '1px solid #e2dad4', borderRadius: '6px' }
const h1 = { fontSize: '22px', fontWeight: '600' as const, color: '#131919', margin: '0 0 20px' }
const text = { fontSize: '14px', color: '#4a4a4a', lineHeight: '1.6', margin: '0 0 20px' }
const btnWrap = { textAlign: 'center' as const, margin: '8px 0 28px' }
const button = { backgroundColor: '#131919', color: '#e2dad4', fontSize: '14px', fontWeight: '500' as const, borderRadius: '6px', padding: '12px 24px', textDecoration: 'none' }
const logo = { margin: '0 0 24px' }
const footer = { fontSize: '12px', color: '#999999', margin: '20px 0 0' }
