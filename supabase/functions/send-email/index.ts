// Sends CourtLink's own emails through Brevo: asking a parent to approve a teen's account (and reminding them once), and telling
// the support inbox that a report or a pioneer claim came in, or that the nightly backup didn't run, and
// sending a report that an admin has reviewed to a constituted authority (with a copy to the support inbox).
//
// Only the database can call this: each request carries a secret that only the database knows.
// Brevo's key and the sender address are Edge Function secrets (BREVO_API_KEY, BREVO_SENDER_EMAIL),
// added in the Supabase dashboard. They never appear in code.
//
// A request with kind "check" sends nothing. It asks Brevo whether the key works and whether the
// sender address is verified, and answers only yes or no for each.

import { createClient } from 'npm:@supabase/supabase-js@2'

const SITE = 'https://courtlinkapp.pages.dev'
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

// The same email is used for the one reminder CourtLink sends two days later. A reminder says so,
// and says that it replaces the first link and that no more reminders will come.
function parentApproval(teen: string, link: string, expires: string, reminder = false) {
  const subject = reminder ? `Reminder: ${teen}'s CourtLink account is waiting for you` : `Please approve ${teen}'s CourtLink account`
  const opening = reminder
    ? `A reminder: ${teen} signed up for CourtLink and gave this email address as their parent or guardian. Their account is still waiting for your answer.`
    : `${teen} signed up for CourtLink and gave this email address as their parent or guardian.`
  const closing = reminder ? 'This link replaces the one in our first email. This is the only reminder we send.' : ''
  const text = [
    'Hello,',
    '',
    opening,
    'CourtLink is a free website for finding basketball courts and pickup games. Players under 18 need a parent or guardian to approve their account before they can ask to join games.',
    '',
    'Open this link to see what CourtLink keeps about them and what they can do, then approve or decline:',
    link,
    '',
    `The link works until ${expires}. If you decline, the account is deleted.`,
    `If you don't know ${teen}, you can ignore this email. The account stays locked.`,
    ...(closing ? [closing] : []),
    `Questions? Reply to this email or write to ${CONTACT_EMAIL}.`,
    '',
    'CourtLink',
    SITE,
  ].join('\n')
  const html = `<!doctype html><html><body style="margin:0;background:#f6f4f0;font-family:Arial,Helvetica,sans-serif;color:#111111">
<div style="max-width:520px;margin:0 auto;padding:24px">
<p style="font-size:20px;font-weight:bold;margin:0 0 16px">CourtLink</p>
<div style="background:#ffffff;border-radius:16px;padding:24px">
<p style="margin:0 0 12px">Hello,</p>
<p style="margin:0 0 12px">${reminder ? 'A reminder: ' : ''}<strong>${esc(teen)}</strong> signed up for CourtLink and gave this email address as their parent or guardian.${reminder ? ' Their account is still waiting for your answer.' : ''}</p>
<p style="margin:0 0 12px">CourtLink is a free website for finding basketball courts and pickup games. Players under 18 need a parent or guardian to approve their account before they can ask to join games.</p>
<p style="margin:20px 0"><a href="${esc(link)}" style="background:#ee6730;color:#111111;text-decoration:none;font-weight:bold;padding:12px 18px;border-radius:12px;display:inline-block">Review and approve</a></p>
<p style="margin:0 0 12px;font-size:14px;color:#5f5b55">The link works until ${esc(expires)}. If you decline, the account is deleted. If you don't know ${esc(teen)}, you can ignore this email and the account stays locked.${closing ? ' ' + closing : ''} Questions? Reply to this email or write to ${CONTACT_EMAIL}.</p>
<p style="margin:0;font-size:12px;color:#5f5b55;word-break:break-all">If the button doesn't work, copy this address into your browser: ${esc(link)}</p>
</div></div></body></html>`
  return { subject, text, html }
}

const REPORT_KINDS: Record<string, string> = { player: 'a player', game: 'a game', court: 'a court', chat: 'a chat' }
const REPORT_REASONS: Record<string, string> = {
  harassment: 'Harassment, threats or bullying',
  inappropriate: 'Offensive or inappropriate',
  unsafe: 'Unsafe, especially for young players',
  fake: 'Fake or misleading',
  spam: 'Spam or a scam',
  other: 'Something else',
}

// Tells the support inbox that a report came in. It carries no names or messages: those stay in CourtLink.
function reportAlert(kind: string, reason: string, open: number) {
  const what = REPORT_KINDS[kind]
  const why = REPORT_REASONS[reason]
  const link = `${SITE}/admin/reports`
  const subject = `New CourtLink report: ${why}`
  const text = [`Someone reported ${what} for: ${why}.`, `Open reports: ${open}.`, '', `Review it here: ${link}`].join('\n')
  const html = `<!doctype html><html><body style="margin:0;background:#f6f4f0;font-family:Arial,Helvetica,sans-serif;color:#111111">
<div style="max-width:520px;margin:0 auto;padding:24px"><div style="background:#ffffff;border-radius:16px;padding:24px">
<p style="margin:0 0 12px">Someone reported <strong>${esc(what)}</strong> for: ${esc(why)}.</p>
<p style="margin:0 0 12px">Open reports: ${open}.</p>
<p style="margin:20px 0 0"><a href="${link}" style="background:#ee6730;color:#111111;text-decoration:none;font-weight:bold;padding:12px 18px;border-radius:12px;display:inline-block">Review reports</a></p>
</div></div></body></html>`
  return { subject, text, html }
}

// Tells the support inbox that someone asked to lead a court.
function claimAlert(open: number) {
  const link = `${SITE}/admin/reports?tab=claims`
  const subject = 'New CourtLink pioneer claim'
  const text = ['Someone asked to become the pioneer of a court.', `Claims waiting: ${open}.`, '', `Review it here: ${link}`].join('\n')
  const html = `<!doctype html><html><body style="margin:0;background:#f6f4f0;font-family:Arial,Helvetica,sans-serif;color:#111111">
<div style="max-width:520px;margin:0 auto;padding:24px"><div style="background:#ffffff;border-radius:16px;padding:24px">
<p style="margin:0 0 12px">Someone asked to become the pioneer of a court.</p>
<p style="margin:0 0 12px">Claims waiting: ${open}.</p>
<p style="margin:20px 0 0"><a href="${link}" style="background:#ee6730;color:#111111;text-decoration:none;font-weight:bold;padding:12px 18px;border-radius:12px;display:inline-block">Review claims</a></p>
</div></div></body></html>`
  return { subject, text, html }
}

// Tells the support inbox that the nightly backup needs attention, and what to do about it.
const BACKUP_PROBLEMS: Record<string, string> = {
  no_token:
    'The database has no GitHub token to start backups with. Add one named github_backup_token in Supabase Vault (the README says how).',
  github_refused:
    'GitHub refused the backup check. The GitHub token in Supabase Vault (github_backup_token) has probably expired or lost its access. Make a new one and replace it.',
  no_recent_backup:
    'No backup has finished in the last day. Open the Nightly database backup runs on GitHub to see what went wrong, then run it by hand.',
}

function backupAlert(problem: string, lastSuccess: string, status: number) {
  const runs = 'https://github.com/nenesi147-byte/courtlink/actions/workflows/backup.yml'
  const last = lastSuccess ? `The last backup that finished was on ${lastSuccess}.` : 'No finished backup was found.'
  const extra = status ? ` (GitHub answered ${status}.)` : ''
  const subject = 'CourtLink backup needs attention'
  const text = [BACKUP_PROBLEMS[problem] + extra, last, '', `Backup runs: ${runs}`].join('\n')
  const html = `<!doctype html><html><body style="margin:0;background:#f6f4f0;font-family:Arial,Helvetica,sans-serif;color:#111111">
<div style="max-width:520px;margin:0 auto;padding:24px"><div style="background:#ffffff;border-radius:16px;padding:24px">
<p style="margin:0 0 12px">${esc(BACKUP_PROBLEMS[problem] + extra)}</p>
<p style="margin:0 0 12px">${esc(last)}</p>
<p style="margin:20px 0 0"><a href="${runs}" style="background:#ee6730;color:#111111;text-decoration:none;font-weight:bold;padding:12px 18px;border-radius:12px;display:inline-block">Open backup runs</a></p>
</div></div></body></html>`
  return { subject, text, html }
}

// A report to a constituted authority, exactly as the admin reviewed it. Plain words only: the letter is
// shown as written, and nothing is attached.
function authorityReport(reference: string, letter: string) {
  const subject = `Report of suspected illegal content on CourtLink (${reference})`
  const html = `<!doctype html><html><body style="margin:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#111111">
<div style="max-width:640px;margin:0 auto;padding:24px"><div style="white-space:pre-wrap;font-size:15px;line-height:1.5">${esc(letter)}</div></div></body></html>`
  return { subject, text: letter, html }
}

async function send(apiKey: string, sender: string, to: string, mail: { subject: string; text: string; html: string }, tag: string, replyTo?: string, cc?: string) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey.trim(), 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'CourtLink', email: sender.trim() },
      ...(replyTo ? { replyTo: { name: 'CourtLink', email: replyTo } } : {}),
      to: [{ email: to }],
      ...(cc && cc.toLowerCase() !== to.toLowerCase() ? { cc: [{ email: cc }] } : {}),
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
}

// Asks Brevo whether the key works and the sender is verified. Sends no email.
async function check(apiKey: string, sender: string) {
  const headers = { 'api-key': apiKey, accept: 'application/json' }
  const account = await fetch('https://api.brevo.com/v3/account', { headers })
  const accountText = await account.text()
  const result: Record<string, unknown> = {
    key_works: account.ok,
    key_status: account.status,
    ip_blocked: !account.ok && /ip address/i.test(accountText),
    sender_looks_like_email: /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(sender.trim()),
    sender_has_spaces: sender !== sender.trim(),
  }
  if (account.ok) {
    const senders = await fetch('https://api.brevo.com/v3/senders', { headers })
    if (senders.ok) {
      const list = ((await senders.json()) as { senders?: { email?: string; active?: boolean }[] }).senders ?? []
      const match = list.find((s) => (s.email ?? '').toLowerCase() === sender.trim().toLowerCase())
      result.sender_found = Boolean(match)
      result.sender_active = Boolean(match?.active)
    } else {
      result.senders_status = senders.status
    }
  }
  return result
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

  const apiKey = Deno.env.get('BREVO_API_KEY')
  const sender = Deno.env.get('BREVO_SENDER_EMAIL')
  if (body.kind === 'check') {
    if (!apiKey || !sender) return reply({ key_set: Boolean(apiKey), sender_set: Boolean(sender) })
    return reply({ key_set: true, sender_set: true, ...(await check(apiKey.trim(), sender)) })
  }
  if (!apiKey || !sender) {
    console.error('BREVO_API_KEY or BREVO_SENDER_EMAIL is not set')
    return reply({ error: 'Email sending is not set up' }, 503)
  }

  if (body.kind === 'report_alert') {
    const kind = String(body.target_kind ?? '')
    const reason = String(body.reason ?? '')
    if (!REPORT_KINDS[kind] || !REPORT_REASONS[reason]) return reply({ error: 'Bad report' }, 400)
    const open = Math.max(0, Math.min(100000, Number(body.open_reports) || 0))
    return send(apiKey, sender, CONTACT_EMAIL, reportAlert(kind, reason, open), 'report-alert')
  }

  if (body.kind === 'claim_alert') {
    const open = Math.max(0, Math.min(100000, Number(body.open_claims) || 0))
    return send(apiKey, sender, CONTACT_EMAIL, claimAlert(open), 'claim-alert')
  }

  if (body.kind === 'backup_alert') {
    const problem = String(body.problem ?? '')
    if (!BACKUP_PROBLEMS[problem]) return reply({ error: 'Bad problem' }, 400)
    const lastSuccess = /^\d{4}-\d{2}-\d{2}$/.test(String(body.last_success ?? '')) ? String(body.last_success) : ''
    const status = Math.max(0, Math.min(999, Number(body.status) || 0))
    return send(apiKey, sender, CONTACT_EMAIL, backupAlert(problem, lastSuccess, status), 'backup-alert')
  }

  if (body.kind === 'authority_report') {
    const to = String(body.to ?? '')
    const reference = String(body.reference ?? '')
    const letter = String(body.letter ?? '')
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to) || to.length > 120) return reply({ error: 'Bad address' }, 400)
    if (!/^CL-[0-9A-F]{8}$/.test(reference)) return reply({ error: 'Bad reference' }, 400)
    if (letter.length < 200 || letter.length > 8000) return reply({ error: 'Bad letter' }, 400)
    return send(apiKey, sender, to, authorityReport(reference, letter), 'authority-report', CONTACT_EMAIL, CONTACT_EMAIL)
  }

  if (body.kind !== 'parent_approval') return reply({ error: 'Unknown email' }, 400)
  const to = String(body.to ?? '')
  const teen = String(body.teen_name ?? '').slice(0, 40) || 'A player'
  const link = String(body.link ?? '')
  const expires = String(body.expires ?? '').slice(0, 30)
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to) || to.length > 120) return reply({ error: 'Bad address' }, 400)
  if (!/^https:\/\/(courtlinkapp|courtlink-e49)\.pages\.dev\/parent-approval#token=[0-9a-f]{48}$/.test(link)) return reply({ error: 'Bad link' }, 400)

  const reminder = body.reminder === true
  return send(apiKey, sender, to, parentApproval(teen, link, expires, reminder), reminder ? 'parent-reminder' : 'parent-approval', CONTACT_EMAIL)
})
