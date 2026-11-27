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
  berryScore: number
): Promise<boolean> {
  const brevoApiKey = process.env.BREVO_API_KEY;

  if (!brevoApiKey) {
    console.error('BREVO_API_KEY not set');
    return false;
  }

  const scoreColor = berryScore >= 80 ? '#0ca30c' : berryScore >= 60 ? '#eda100' : '#e34948';

  const htmlContent = `
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f5f4f0; padding: 40px 20px; margin: 0;">
  <div style="max-width: 560px; margin: 0 auto; background: #fff; border-radius: 16px; overflow: hidden; border: 1px solid #e5e4e0;">

    <div style="background: #1a1a2e; padding: 32px; text-align: center;">
      <div style="font-size: 24px; font-weight: 600; color: #fff;">
        <span style="color: #7c3aed;">Berry</span> Check
      </div>
      <p style="color: #a0a0b0; font-size: 14px; margin: 8px 0 0;">Your website audit report is ready</p>
    </div>

    <div style="padding: 32px;">
      <div style="text-align: center; margin-bottom: 24px;">
        <div style="display: inline-block; width: 100px; height: 100px; border-radius: 50%; border: 6px solid ${scoreColor}; line-height: 88px; font-size: 32px; font-weight: 600; color: #1a1a2e;">
          ${berryScore}
        </div>
        <p style="font-size: 13px; color: #888; margin: 8px 0 0;">Berry Score for <strong>${auditedDomain}</strong></p>
      </div>

      <p style="font-size: 14px; color: #555; line-height: 1.6;">
        Your full audit report includes 50+ checks across SEO, performance, content, links, AI search readiness, and more. Download it below.
      </p>

      <div style="text-align: center; margin: 28px 0;">
        <a href="${reportUrl}" style="display: inline-block; background: #7c3aed; color: #fff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-size: 15px; font-weight: 500;">
          Download PDF report
        </a>
      </div>

      <p style="font-size: 12px; color: #999; text-align: center;">
        This link expires in 48 hours.
      </p>
    </div>

    <div style="background: #f9f9f7; padding: 20px 32px; text-align: center; border-top: 1px solid #e5e4e0;">
      <p style="font-size: 12px; color: #888; margin: 0;">
        Powered by <a href="https://superberry.io" style="color: #7c3aed; text-decoration: none;">Superberry</a> — AI-powered marketing agency
      </p>
    </div>
  </div>
</body>
</html>`;

  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoApiKey,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Berry Check by Superberry', email: 'noreply@superberry.io' },
        to: [{ email: to }],
        subject: `Your Berry Check report for ${auditedDomain} — Score: ${berryScore}/100`,
        htmlContent,
      }),
    });

    return response.ok;
  } catch (error) {
    console.error('Email send error:', error);
    return false;
  }
}
