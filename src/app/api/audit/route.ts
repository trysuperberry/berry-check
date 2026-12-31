import dns from 'dns/promises';
import net from 'net';
import { NextRequest, NextResponse } from 'next/server';
import { crawlSite } from '@/lib/crawler';
import { emailProblem, sendReportEmail } from '@/lib/email';
import { emailType, recordLead, type Lead } from '@/lib/leads';

export const maxDuration = 60;

// Counts per visitor and per inbox, so nobody can use the form to flood someone else's email
const HOUR = 3600000;
const hits = new Map<string, { count: number; resetAt: number }>();
function allow(key: string, max: number): boolean {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || now > entry.resetAt) {
    hits.set(key, { count: 1, resetAt: now + HOUR });
    return true;
  }
  return ++entry.count <= max;
}

async function verifyRecaptcha(token: string, ip: string): Promise<boolean> {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret) return process.env.NODE_ENV !== 'production'; // allow local testing without keys
  const res = await fetch('https://www.google.com/recaptcha/api/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ secret, response: token, remoteip: ip }).toString(),
  });
  const data = await res.json();
  return !!data.success;
}

const privateNets = new net.BlockList();
for (const [addr, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]] as const) {
  privateNets.addSubnet(addr, bits, 'ipv4');
}
for (const [addr, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10]] as const) privateNets.addSubnet(addr, bits, 'ipv6');

// Returns 'private' for internal addresses, 'missing' when the domain does not exist
async function hostStatus(hostname: string): Promise<'ok' | 'private' | 'missing'> {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (/^localhost$|\.(localhost|local|internal)$/i.test(host)) return 'private';
  try {
    const addrs = await dns.lookup(host, { all: true });
    return addrs.some(a => privateNets.check(a.address, a.family === 6 ? 'ipv6' : 'ipv4')) ? 'private' : 'ok';
  } catch {
    return 'missing';
  }
}

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest) {
  try {
    const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
    const body = await request.json();
    const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
    const email = text(body.email);
    const url = text(body.url);
    if (!url) return fail('Enter your website address.', 400);
    if (!email) return fail('Enter your email address.', 400);

    // Typing mistakes (status 400) are caught before the captcha is used up, so the visitor keeps their tick
    const problem = await emailProblem(email);
    if (problem) return fail(problem, 400);

    let site: URL;
    try { site = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`); } catch { return fail('That website address is not valid. Try yourbrand.com.', 400); }
    const host = await hostStatus(site.hostname);
    if (host === 'private') return fail('Please enter a public website address.', 400);

    if (!(await verifyRecaptcha(text(body.recaptchaToken), ip))) return fail('Please complete the captcha and try again.', 403);
    if (!allow(`ip:${ip}`, 10)) return fail('You have reached 10 audits this hour. Please try again later.', 429);

    if (!allow(`to:${email.toLowerCase()}`, 3)) return fail('We already sent 3 reports to this email in the last hour. Please try again later.', 429);

    const lead: Lead = { email, website: site.hostname, type: emailType(email, site.hostname), score: null, result: 'Website could not be reached' };
    const audit = host === 'ok' ? await crawlSite(site.href, 15) : null;
    if (!audit?.pagesCrawled) {
      await recordLead(lead);
      return fail("We couldn't reach that website. Check the address and try again.", 422);
    }

    lead.score = audit.berryScore;
    let sent = true;
    try { await sendReportEmail(email, audit); } catch (error) {
      sent = false;
      console.error('Report email failed:', error instanceof Error ? error.message : error);
    }
    lead.result = sent ? 'Report sent' : 'Report email failed, please send it by hand';
    await recordLead(lead);
    if (!sent) return fail('Your audit is done, but the email could not be sent. Please try again, or message us on WhatsApp.', 502);

    return NextResponse.json({ issues: audit.issues.length });
  } catch (error: unknown) {
    console.error('Audit error:', error);
    return fail('The audit could not finish. Please try again.', 500);
  }
}
