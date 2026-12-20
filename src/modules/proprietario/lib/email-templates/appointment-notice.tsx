import * as React from 'react'
import { Body, Container, Head, Heading, Hr, Html, Preview, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props {
  action?: 'booked' | 'canceled'
  serviceLabel?: string
  day?: string
  time?: string
  durationMin?: number
  ownerName?: string
  ownerEmail?: string
  propertyName?: string
  subject?: string
}

const AppointmentNotice = ({ action = 'booked', serviceLabel, day, time, durationMin, ownerName, ownerEmail, propertyName, subject }: Props) => {
  const canceled = action === 'canceled'
  const who = ownerName || ownerEmail || 'Um proprietário'
  const when = [day, time ? `às ${time}` : ''].filter(Boolean).join(' ')
  return (
    <Html lang="pt-BR" dir="ltr">
      <Head />
      <Preview>{canceled ? `Agendamento cancelado: ${when}` : `Novo agendamento: ${when}`}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Text style={brand}>ANJO HOST</Text>
          <Heading style={h1}>{canceled ? 'Agendamento cancelado' : 'Novo agendamento'}</Heading>
          <Text style={text}>
            {canceled
              ? `${who} cancelou o atendimento abaixo. O horário voltou a ficar livre no painel.`
              : `${who} agendou um atendimento pelo painel do proprietário.`}
          </Text>
          <Section style={card}>
            <Text style={row}><b>Atendimento:</b> {serviceLabel || '—'}</Text>
            <Text style={row}><b>Dia e horário:</b> {when || '—'}{durationMin ? ` (${durationMin} min)` : ''}</Text>
            <Text style={row}><b>Proprietário:</b> {ownerName || '—'}</Text>
            {ownerEmail ? <Text style={row}><b>E-mail:</b> {ownerEmail}</Text> : null}
            <Text style={row}><b>Apartamento:</b> {propertyName || '—'}</Text>
            {subject ? <Text style={row}><b>Assunto:</b> {subject}</Text> : null}
          </Section>
          <Hr style={hr} />
          <Text style={footer}>Aviso automático do Hub Anjo Host. Responda este e-mail para falar com o proprietário.</Text>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: AppointmentNotice,
  subject: (d: Record<string, any>) =>
    `${d['action'] === 'canceled' ? 'Agendamento cancelado' : 'Novo agendamento'}: ${d['serviceLabel'] ?? 'atendimento'} · ${d['day'] ?? ''} ${d['time'] ?? ''}`.trim(),
  displayName: 'Aviso de agendamento do proprietário',
  previewData: {
    action: 'booked',
    serviceLabel: 'Call com Carlos',
    day: 'ter., 10/11',
    time: '09:00',
    durationMin: 30,
    ownerName: 'Márcio Feijó',
    ownerEmail: 'marcio@example.com',
    propertyName: 'Copa 01 - CM 05',
    subject: 'Dúvida sobre o repasse de outubro',
  },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Manrope, Arial, sans-serif' }
const container = { padding: '28px 24px', maxWidth: '560px' }
const brand = { color: '#e8912a', fontWeight: 700, letterSpacing: '0.12em', fontSize: '13px', margin: '0 0 8px' }
const h1 = { color: '#2a2526', fontSize: '22px', margin: '0 0 12px', fontFamily: '"Space Grotesk", Arial, sans-serif' }
const text = { color: '#2a2526', fontSize: '15px', lineHeight: '22px', margin: '0 0 16px' }
const card = { backgroundColor: '#faf6f1', borderRadius: '12px', padding: '14px 18px', borderLeft: '4px solid #e8912a' }
const row = { color: '#2a2526', fontSize: '14px', lineHeight: '20px', margin: '4px 0' }
const hr = { borderColor: '#eee7df', margin: '24px 0 12px' }
const footer = { color: '#8a8280', fontSize: '12px', margin: 0 }
