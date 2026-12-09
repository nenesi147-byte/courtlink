// Emails a player about their claim to lead a court: one asking for proof when they claim, and one with
// CourtLink's decision. Replies go to the support inbox, where an admin reads the proof.
//
// It sits apart from send-email so that changing these player emails never touches the function that
// handles parent approvals and reports to the authorities.
//
// Only the database can call this: each request carries a secret that only the database knows.
// Brevo's key and the sender address are Edge Function secrets (BREVO_API_KEY, BREVO_SENDER_EMAIL),
// the same ones send-email uses. They never appear in code.

import { createClient } from 'npm:@supabase/supabase-js@2'

const SITE = 'https://courtlink-e49.pages.dev'
const CONTACT_EMAIL = 'courtlink.support@gmail.com' // keep in step with src/lib/site.js
const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

let webhookSecret: string | null = null
async function expectedSecret(): Promise<string | null> {
  if (webhookSecret) return webhookSecret
  const { data, error } = await supabase.rpc('push_config')
  if (error) throw error
  webhookSecret = (data as { webhook_secret?: string } | null)?.webhook_secret ?? null
  return webhookSecret
}

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

// Compares secrets without leaking how much of a guess was right.
function sameSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

// One layout for both emails: a greeting, paragraphs, an optional list, an optional button, a closing line.
function layout(name: string, parts: { paragraphs: string[]; list?: string[]; after?: string[]; button?: { label: string; link: string }; small: string }) {
  const text = [
    `Hello ${name},`,
    '',
    ...parts.paragraphs.flatMap((p) => [p, '']),
    ...(parts.list ? [...parts.list.map((x) => `- ${x}`), ''] : []),
    ...(parts.after ?? []).flatMap((p) => [p, '']),
    ...(parts.button ? [`${parts.button.label}: ${parts.button.link}`, ''] : []),
    parts.small,
    '',
    'CourtLink',
    SITE,
  ].join('\n')
  const p = (s: string) => `<p style="margin:0 0 12px">${esc(s)}</p>`
  const html = `<!doctype html><html><body style="margin:0;background:#f6f4f0;font-family:Arial,Helvetica,sans-serif;color:#111111">
<div style="max-width:520px;margin:0 auto;padding:24px">
<p style="font-size:20px;font-weight:bold;margin:0 0 16px">CourtLink</p>
<div style="background:#ffffff;border-radius:16px;padding:24px">
${p(`Hello ${name},`)}
${parts.paragraphs.map(p).join('\n')}
${parts.list ? `<ul style="margin:0 0 12px;padding-left:20px">${parts.list.map((x) => `<li style="margin:0 0 6px">${esc(x)}</li>`).join('')}</ul>` : ''}
${(parts.after ?? []).map(p).join('\n')}
${parts.button ? `<p style="margin:20px 0"><a href="${esc(parts.button.link)}" style="background:#ee6730;color:#111111;text-decoration:none;font-weight:bold;padding:12px 18px;border-radius:12px;display:inline-block">${esc(parts.button.label)}</a></p>` : ''}
<p style="margin:0;font-size:14px;color:#5f5b55">${esc(parts.small)}</p>
</div></div></body></html>`
  return { text, html }
}

function claimReceived(name: string, court: string) {
  return {
    subject: `Your claim to lead ${court}: reply with proof`,
    ...layout(name, {
      paragraphs: [
        `You asked to lead ${court} on CourtLink. Before we decide, we need to see that you lead this court.`,
        'Reply to this email with any of these:',
      ],
      list: [
        `A photo of you at the court, holding a paper with your CourtLink username (${name}) written on it.`,
        "A message from the court's own email address, phone number or social media page.",
        'The names of players on CourtLink who can confirm you lead there.',
      ],
      after: ['We read every reply and then approve or decline the claim. You will get an email with the decision.'],
      small: "If you didn't make this claim, ignore this email. Nothing changes unless we approve it.",
    }),
  }
}

function claimDecided(name: string, court: string, courtId: string, approved: boolean, reason: string) {
  const link = courtId ? `${SITE}/courts/${courtId}` : SITE
  if (approved) {
    return {
      subject: `You now lead ${court} on CourtLink`,
      ...layout(name, {
        paragraphs: [`We approved your claim. You are now the first pioneer of ${court}.`, 'As a pioneer you can:'],
        list: [
          'Approve players who ask to join the court, and remove members.',
          'Add up to 5 more pioneers to help you.',
          'Choose whether anyone can post a game at the court, or whether games need your approval first.',
          'Cancel a game at the court, with a reason the organizer and players see.',
        ],
        button: { label: 'Open your court', link },
        small: `Questions? Reply to this email or write to ${CONTACT_EMAIL}.`,
      }),
    }
  }
  return {
    subject: `Your claim to lead ${court} wasn't approved`,
    ...layout(name, {
      paragraphs: [
        `We looked at your claim to lead ${court} on CourtLink and couldn't approve it.`,
        ...(reason ? [`The reason: ${reason}`] : []),
        'You can claim the court again from its page and send more proof.',
      ],
      button: { label: 'Open the court', link },
      small: `If you think this is a mistake, reply to this email or write to ${CONTACT_EMAIL}.`,
    }),
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'Use POST' }, 405)
  try {
    const expected = await expectedSecret()
    if (!sameSecret(req.headers.get('x-courtlink-secret') ?? '', expected ?? '')) return reply({ error: 'Unauthorized' }, 401)
  } catch (e) {
    console.error('secret lookup failed', e)
    return reply({ error: 'Not ready' }, 503)
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return reply({ error: 'Bad request' }, 400)
  }

  const to = String(body.to ?? '').trim()
  const name = String(body.name ?? '').trim().slice(0, 60) || 'player'
  const court = String(body.court ?? '').trim().slice(0, 80) || 'your court'
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to) || to.length > 254) return reply({ error: 'Bad address' }, 400)

  let mail: { subject: string; text: string; html: string }
  let tag: string
  if (body.kind === 'claim_received') {
    mail = claimReceived(name, court)
    tag = 'claim-received'
  } else if (body.kind === 'claim_decided') {
    const courtId = /^[a-z0-9_]{1,80}$/.test(String(body.court_id ?? '')) ? String(body.court_id) : ''
    const reason = String(body.reason ?? '').trim().slice(0, 500)
    mail = claimDecided(name, court, courtId, body.approved === true, reason)
    tag = 'claim-decided'
  } else {
    return reply({ error: 'Unknown kind' }, 400)
  }

  const apiKey = Deno.env.get('BREVO_API_KEY')
  const sender = Deno.env.get('BREVO_SENDER_EMAIL')
  if (!apiKey || !sender) {
    console.error('BREVO_API_KEY or BREVO_SENDER_EMAIL is not set')
    return reply({ error: 'Email sending is not set up' }, 503)
  }

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey.trim(), 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'CourtLink', email: sender.trim() },
      replyTo: { name: 'CourtLink', email: CONTACT_EMAIL },
      to: [{ email: to }],
      subject: mail.subject,
      textContent: mail.text,
      htmlContent: mail.html,
      tags: [tag],
    }),
  })
  if (!res.ok) {
    console.error('brevo refused', res.status, (await res.text()).slice(0, 300))
    return reply({ error: 'Email not sent', status: res.status }, 502)
  }
  return reply({ sent: true })
})
