import dns from 'dns';
import { promisify } from 'util';

const resolveMx = promisify(dns.resolveMx);

export async function validateEmail(email: string): Promise<{ valid: boolean; reason?: string }> {
  // Basic format check
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return { valid: false, reason: 'Invalid email format' };
  }

  // Block disposable email providers
  const disposable = [
    'tempmail.com', 'throwaway.email', 'guerrillamail.com', 'mailinator.com',
    'yopmail.com', 'tempinbox.com', 'trashmail.com', 'fakeinbox.com',
    'sharklasers.com', 'guerrillamailblock.com', 'grr.la', 'dispostable.com',
    'maildrop.cc', '10minutemail.com', 'temp-mail.org',
  ];

  const domain = email.split('@')[1].toLowerCase();
  if (disposable.includes(domain)) {
    return { valid: false, reason: 'Disposable email addresses are not accepted' };
  }

  // MX record check
  try {
    const mxRecords = await resolveMx(domain);
    if (!mxRecords || mxRecords.length === 0) {
      return { valid: false, reason: 'Email domain does not accept mail' };
    }
  } catch {
    return { valid: false, reason: 'Could not verify email domain' };
  }

  return { valid: true };
}

export async function sendReportEmail(
  to: string,
  reportUrl: string,
  auditedDomain: string,
  berryScore: number,
  reportHtml: string
): Promise<boolean> {
  const brevoApiKey = process.env.BREVO_API_KEY;
  if (!brevoApiKey) {
    console.error('BREVO_API_KEY not set');
    return false;
  }

  // Pull the body of the full report so it can sit inside the email
  const inlineReport = reportHtml.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] || '';

  const htmlContent = `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="font-family:Poppins,-apple-system,'Segoe UI',Arial,sans-serif;background:#E8E5E2;padding:24px 12px;margin:0;color:#1E1E1E;">
  <div style="max-width:680px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;">
    <div style="background:#1E1E1E;padding:28px 32px;">
      <div style="font-size:22px;font-weight:700;color:#fff;">Berry Check <span style="color:#E6FF2E;">by Superberry</span></div>
      <p style="color:#DAD6D1;font-size:14px;margin:6px 0 0;">Your website audit is ready</p>
    </div>
    <div style="padding:28px 32px;font-size:14px;line-height:1.6;">
      <p style="margin:0 0 12px;"><strong>${auditedDomain}</strong> scored <strong>${berryScore} out of 100</strong>.</p>
      <p style="margin:0 0 20px;">The full report is below, with every issue and how to fix it. Keep this email. The online copy is temporary.</p>
      <a href="${reportUrl}" style="display:inline-block;background:#5854B5;color:#fff;text-decoration:none;padding:12px 26px;border-radius:12px;font-size:15px;font-weight:500;">Open the online copy</a>
      <p style="margin:20px 0 0;">Want help fixing these? Reply to this email or <a href="https://wa.me/918639555403" style="color:#5854B5;">message us on WhatsApp</a>.</p>
    </div>
    <div style="border-top:1px solid #DAD6D1;">${inlineReport}</div>
  </div>
</body>
</html>`;

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': brevoApiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Berry Check by Superberry', email: 'noreply@superberry.io' },
        to: [{ email: to }],
        replyTo: { email: 'zui@superberry.io', name: 'Superberry' },
        subject: `Your website audit for ${auditedDomain}: ${berryScore}/100`,
        htmlContent,
      }),
    });
    if (!response.ok) console.error('Brevo rejected the email:', response.status);
    return response.ok;
  } catch (error) {
    console.error('Email send error:', error);
    return false;
  }
}
