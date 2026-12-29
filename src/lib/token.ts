import crypto from 'crypto';

// Short-lived signed token issued after a captcha-verified audit.
// Lets the same visitor run one competitor compare and send the report
// without solving the captcha again, while blocking direct abuse of the APIs.
const TTL_MS = 30 * 60 * 1000;

// No secret in production means nothing can be signed or checked.
// This repo is public, so a fixed fallback key would let anyone forge tokens.
function key(): string {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (secret) return secret;
  if (process.env.NODE_ENV !== 'production') return 'dev';
  throw new Error('RECAPTCHA_SECRET_KEY is not set');
}

function hmac(purpose: string, value: string): string {
  return crypto.createHmac('sha256', key()).update(`${purpose}|${value}`).digest('hex');
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function makeToken(ip: string): string {
  const exp = Date.now() + TTL_MS;
  return `${exp}.${hmac('token', `${ip}|${exp}`)}`;
}

export function checkToken(token: unknown, ip: string): boolean {
  if (typeof token !== 'string') return false;
  const [expStr, sig] = token.split('.');
  const exp = Number(expStr);
  if (!exp || !sig || Date.now() > exp) return false;
  return same(sig, hmac('token', `${ip}|${exp}`));
}

export function clientIp(headers: Headers): string {
  return (headers.get('x-forwarded-for') || headers.get('x-real-ip') || 'unknown').split(',')[0].trim();
}

// Signature over the audit result, so the email step only sends real audits
export function signAudit(data: unknown): string {
  return hmac('audit', JSON.stringify(data));
}

export function checkAudit(data: unknown, sig: unknown): boolean {
  return typeof sig === 'string' && same(sig, signAudit(data));
}
