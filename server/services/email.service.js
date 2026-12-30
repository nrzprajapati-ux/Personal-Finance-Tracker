/**
 * Transactional email through Brevo's HTTPS API.
 *
 * HTTPS rather than SMTP on purpose: Render's free web services block outbound
 * ports 25, 465 and 587, so an SMTP client works locally and times out in production.
 *
 * "Sent" always means the provider accepted the message and returned a message id.
 * Logs never contain recipients, message bodies, reset links or the API key.
 */
import { env } from '../config/env.js';

const API = 'https://api.brevo.com/v3';
const TIMEOUT_MS = 5000;
const CHECK_TTL_MS = 60_000;

export class EmailError extends Error {
  constructor(reason, detail, { status, code } = {}) {
    super(detail ? `${reason}: ${detail}` : reason);
    this.name = 'EmailError';
    this.reason = reason;
    this.status = status;
    this.code = code;
  }
}

/** Address of the website used in emailed links; null when production has no public HTTPS one. */
export function appUrl() {
  const origins = env.clientUrl.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean);
  if (!env.isProduction) return origins[0] ?? null;
  return origins.find((o) => /^https:\/\//i.test(o) && !/^https:\/\/(localhost|127\.)/i.test(o)) ?? null;
}

export const isEmailConfigured = () => Boolean(env.mail.apiKey && env.mail.from && appUrl());

async function brevo(method, path, body) {
  let res;
  let data;
  try {
    res = await fetch(API + path, {
      method,
      headers: { 'api-key': env.mail.apiKey, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = await res.json().catch(() => null);
  } catch (err) {
    throw new EmailError('provider_unreachable', err.name === 'TimeoutError' ? 'timed out' : err.cause?.code);
  }
  if (!res.ok) {
    // Only the status and Brevo's short error code: its message can quote addresses.
    const code = /^[a-z_]{1,40}$/i.test(data?.code ?? '') ? ` ${data.code}` : '';
    throw new EmailError('provider_rejected', `HTTP ${res.status}${code}`, { status: res.status, code: data?.code });
  }
  return data;
}

let checkedAt = 0;
let senderVerified = false;

/**
 * Confirms, without sending anything, that Brevo is reachable, accepts the key (and this
 * server's IP) and has MAIL_FROM as a verified sender. Throws EmailError otherwise.
 * A success is remembered for a minute; failures are always re-checked.
 *
 * Resolves to true when the sender is verified, or false when the key is restricted to
 * sending and may not read the sender list. Such a key is valid (and safer), so it passes;
 * an unverified sender then only shows up as a failed send in the log.
 */
export async function checkEmailService() {
  if (!env.mail.apiKey || !env.mail.from) throw new EmailError('not_configured', 'BREVO_API_KEY and MAIL_FROM must both be set');
  if (!appUrl()) throw new EmailError('not_configured', 'CLIENT_URL has no public https:// address for links');
  if (Date.now() - checkedAt < CHECK_TTL_MS) return senderVerified;
  try {
    const data = await brevo('GET', '/senders');
    const sender = data?.senders?.find((s) => s.email?.toLowerCase() === env.mail.from.toLowerCase());
    if (!sender?.active) throw new EmailError('sender_not_verified', 'MAIL_FROM is not a verified sender in Brevo');
    senderVerified = true;
  } catch (err) {
    if (err.status !== 403 || err.code !== 'permission_denied') throw err;
    senderVerified = false;
  }
  checkedAt = Date.now();
  return senderVerified;
}

/** Resolves with the provider's message id once it has accepted the email; throws EmailError otherwise. */
export async function sendEmail({ to, subject, text, html }) {
  if (!isEmailConfigured()) throw new EmailError('not_configured');
  const data = await brevo('POST', '/smtp/email', {
    sender: { name: env.mail.fromName, email: env.mail.from },
    to: [{ email: to }],
    subject,
    textContent: text,
    htmlContent: html,
  });
  if (!data?.messageId) throw new EmailError('provider_rejected', 'no message id returned');
  return data.messageId;
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function layout({ heading, paragraphs, button, footer }) {
  const p = (t) => `<p style="margin:0 0 16px;line-height:1.5">${escapeHtml(t)}</p>`;
  return {
    text: [heading, ...paragraphs, `${button.label}: ${button.url}`, footer].join('\n\n'),
    html: `<!doctype html><html><body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a">
<div style="max-width:480px;margin:0 auto;padding:32px;background:#ffffff;border-radius:12px">
<h1 style="margin:0 0 16px;font-size:20px">${escapeHtml(heading)}</h1>
${paragraphs.map(p).join('\n')}
<p style="margin:0 0 24px"><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:12px 20px;background:#1d4ed8;color:#ffffff;text-decoration:none;border-radius:8px">${escapeHtml(button.label)}</a></p>
<p style="margin:0;font-size:12px;line-height:1.5;color:#64748b">${escapeHtml(footer)}</p>
</div></body></html>`,
  };
}

// The user's chosen name is left out: anyone can register any address, so including it
// would let strangers send text of their choice to other people's inboxes.
export function sendWelcomeEmail(to) {
  return sendEmail({
    to,
    subject: 'Welcome to Finance Tracker',
    ...layout({
      heading: 'Your account is ready',
      paragraphs: ['Thanks for signing up to Finance Tracker. Start by adding an account, then record your income and spending.'],
      button: { label: 'Open Finance Tracker', url: `${appUrl()}/login` },
      footer: 'If you did not create this account, someone may have typed your address by mistake. You can use "Forgot password" to take control of it.',
    }),
  });
}

export function sendPasswordResetEmail(to, link) {
  return sendEmail({
    to,
    subject: 'Reset your Finance Tracker password',
    ...layout({
      heading: 'Reset your password',
      paragraphs: [`We received a request to reset your password. This link works once and expires in ${env.passwordResetTtlMinutes} minutes.`],
      button: { label: 'Choose a new password', url: link },
      footer: 'If you did not ask for this, ignore this email. Your password has not changed.',
    }),
  });
}
