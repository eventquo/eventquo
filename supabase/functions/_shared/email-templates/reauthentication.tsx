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
  Text,
} from 'npm:@react-email/components@0.0.22'

const LOGO_URL = 'https://wbidlizbdvoqneagxddb.supabase.co/storage/v1/object/public/email-assets/eventquo-logo-dark.png'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Your verification code</Preview>
    <Body style={main}>
      <Container style={card}>
        <Img src={LOGO_URL} alt="EventQuo" width="160" height="auto" style={logo} />
        <Heading style={h1}>Confirm reauthentication</Heading>
        <Text style={text}>Use the code below to confirm your identity:</Text>
        <Text style={codeStyle}>{token}</Text>
        <Text style={footer}>This code will expire shortly. If you didn't request this, you can safely ignore this email.</Text>
      </Container>
    </Body>
  </Html>
)

export default ReauthenticationEmail

const main = { backgroundColor: '#ffffff', fontFamily: "'Poppins', Arial, sans-serif" }
const card = { maxWidth: '480px', margin: '40px auto', padding: '32px 28px', border: '1px solid #e2dad4', borderRadius: '6px' }
const h1 = { fontSize: '22px', fontWeight: '600' as const, color: '#131919', margin: '0 0 20px' }
const text = { fontSize: '14px', color: '#4a4a4a', lineHeight: '1.6', margin: '0 0 20px' }
const codeStyle = { fontFamily: 'Courier, monospace', fontSize: '28px', fontWeight: '700' as const, color: '#131919', textAlign: 'center' as const, letterSpacing: '4px', margin: '0 0 28px' }
const logo = { margin: '0 0 24px' }
const footer = { fontSize: '12px', color: '#999999', margin: '20px 0 0' }
