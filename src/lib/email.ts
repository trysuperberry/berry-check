import dns from 'dns/promises';
import { generateReportHTML } from './pdf-generator';
import type { SiteAudit } from './crawler';

const DISPOSABLE = new Set([
  'tempmail.com', 'temp-mail.org', 'temp-mail.io', 'tempmailo.com', 'tempinbox.com', 'tempr.email', 'throwaway.email',
  'guerrillamail.com', 'guerrillamail.net', 'guerrillamailblock.com', 'sharklasers.com', 'grr.la', 'mailinator.com',
  'yopmail.com', 'yopmail.net', 'trashmail.com', 'fakeinbox.com', 'dispostable.com', 'maildrop.cc', 'mailnesia.com',
  '10minutemail.com', '10minutemail.net', 'getnada.com', 'moakt.com', 'mohmal.com', 'emailondeck.com', 'mintemail.com',
  'mailcatch.com', 'spamgourmet.com', 'discard.email', 'inboxkitten.com', 'burnermail.io', 'mail.tm', 'example.com', 'test.com',
]);

const TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gnail.com': 'gmail.com',
  'yahooo.com': 'yahoo.com', 'yaho.com': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'outlok.com': 'outlook.com', 'rediffmail.co': 'rediffmail.com',
};

// Returns a message for the visitor, or null when the address can receive mail
export async function emailProblem(email: string): Promise<string | null> {
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(email)) return 'That email address is not valid. Please check it.';
  const domain = email.split('@')[1].toLowerCase();
  if (TYPOS[domain]) return `Did you mean ${email.split('@')[0]}@${TYPOS[domain]}?`;
  if (DISPOSABLE.has(domain)) return 'Please use your real email. We can\'t send reports to temporary addresses.';
  try {
    const mx = await dns.resolveMx(domain);
    if (mx.some(r => r.exchange && r.exchange !== '.')) return null;
  } catch { /* handled below */ }
  return `${domain} can't receive email. Please check the address.`;
}

export async function brevo(method: 'GET' | 'POST', path: string, body?: unknown) {
  const key = process.env.BREVO_API_KEY;
  if (!key) throw new Error('BREVO_API_KEY is not set');
  const res = await fetch(`https://api.brevo.com/v3${path}`, {
    method,
    headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Brevo ${method} ${path.split('?')[0]} returned ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : {};
}

export async function sendEmail(m: { to: string; replyTo: string; subject: string; html: string }) {
  await brevo('POST', '/smtp/email', {
    sender: { name: 'Berry Check by Superberry', email: 'noreply@superberry.io' },
    to: [{ email: m.to }],
    replyTo: { email: m.replyTo },
    subject: m.subject,
    htmlContent: m.html,
  });
}

export async function sendReportEmail(to: string, audit: SiteAudit) {
  const domain = new URL(audit.url).hostname;
  const report = generateReportHTML(audit).match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] || '';
  await sendEmail({
    to,
    replyTo: 'zui@superberry.io',
    subject: `Your website audit for ${domain}: ${audit.berryScore}/100`,
    html: `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="font-family:Poppins,-apple-system,'Segoe UI',Arial,sans-serif;background:#E8E5E2;padding:16px 8px;margin:0;color:#1E1E1E;">
  <div style="max-width:680px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;">
    <div style="background:#1E1E1E;padding:24px 16px;">
      <div style="font-size:22px;font-weight:700;color:#fff;">Berry Check <span style="color:#E6FF2E;">by Superberry</span></div>
      <p style="color:#DAD6D1;font-size:14px;margin:6px 0 0;">Your website audit is ready</p>
    </div>
    <div style="padding:24px 16px;font-size:14px;line-height:1.6;">
      <p style="margin:0 0 12px;"><strong>${domain}</strong> scored <strong>${audit.berryScore} out of 100</strong>.</p>
      <p style="margin:0 0 20px;">The full report is below. Errors come first, so start at the top of the list.</p>
      <a href="https://wa.me/918639555403?text=${encodeURIComponent(`Hi Superberry, I got my audit for ${domain} and want help with the fixes.`)}" style="display:inline-block;background:#5854B5;color:#fff;text-decoration:none;padding:12px 26px;border-radius:12px;font-size:15px;font-weight:500;">Get help with the fixes</a>
      <p style="margin:20px 0 0;">Have a question? Reply to this email.</p>
    </div>
    <div style="border-top:1px solid #DAD6D1;">${report}</div>
    <p style="padding:0 16px 24px;margin:0;font-size:11px;color:#5F5B57;text-align:center;">You got this because someone entered this address at audit.superberry.io. If it wasn't you, ignore this email.</p>
  </div>
</body>
</html>`,
  });
}
