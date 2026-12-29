import dns from 'dns/promises';
import net from 'net';
import { NextRequest, NextResponse } from 'next/server';
import { crawlSite } from '@/lib/crawler';
import { makeToken, checkToken, clientIp, signAudit } from '@/lib/token';

export const maxDuration = 60;

const rateLimiter = new Map<string, { count: number; resetAt: number }>();
const MAX_REQUESTS = 10;
const WINDOW_MS = 3600000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimiter.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimiter.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_REQUESTS) return false;
  entry.count++;
  return true;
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

export async function POST(request: NextRequest) {
  try {
    const ip = clientIp(request.headers);
    if (!checkRateLimit(ip)) {
      return NextResponse.json({ error: 'You have reached 10 audits this hour. Please try again later.' }, { status: 429 });
    }

    const { url, mode = 'site', maxPages = 10, recaptchaToken, compareToken } = await request.json();

    let verified = false;
    if (compareToken && typeof compareToken === 'string') {
      verified = checkToken(compareToken, ip);
    } else if (recaptchaToken && typeof recaptchaToken === 'string') {
      verified = await verifyRecaptcha(recaptchaToken, ip);
    } else if (!process.env.RECAPTCHA_SECRET_KEY && process.env.NODE_ENV !== 'production') {
      verified = true;
    }
    if (!verified) {
      return NextResponse.json({ error: 'Please complete the captcha and try again.' }, { status: 403 });
    }

    if (!url || typeof url !== 'string') {
      return NextResponse.json({ error: 'Enter a website address.' }, { status: 400 });
    }
    let cleanUrl = url.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) cleanUrl = `https://${cleanUrl}`;
    let parsed: URL;
    try { parsed = new URL(cleanUrl); } catch {
      return NextResponse.json({ error: 'That address is not valid. Try example.com.' }, { status: 400 });
    }
    const host = await hostStatus(parsed.hostname);
    if (host === 'private') {
      return NextResponse.json({ error: 'Please enter a public website address.' }, { status: 400 });
    }

    const cappedMaxPages = Math.min(Math.max(1, Number(maxPages) || 10), 15);
    const result = host === 'ok' ? await crawlSite(cleanUrl, mode === 'page' ? 1 : cappedMaxPages) : null;
    if (!result?.pagesCrawled) {
      return NextResponse.json({ error: "We couldn't reach that website. Check the address and try again." }, { status: 422 });
    }

    return NextResponse.json({ ...result, auditSig: signAudit(result), compareToken: compareToken ? undefined : makeToken(ip) });
  } catch (error: unknown) {
    console.error('Audit error:', error);
    return NextResponse.json({ error: 'The audit could not finish. Please try again.' }, { status: 500 });
  }
}
