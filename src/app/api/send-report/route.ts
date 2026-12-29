import { NextRequest, NextResponse } from 'next/server';
import { validateEmail, sendReportEmail } from '@/lib/email';
import { generateReportHTML } from '@/lib/pdf-generator';
import { checkToken, checkAudit, clientIp } from '@/lib/token';
import { storeAuditResult } from '@/lib/store';

// Simple per-IP limit on report emails
const sendLimiter = new Map<string, { count: number; resetAt: number }>();
function allowSend(ip: string): boolean {
  const now = Date.now();
  const e = sendLimiter.get(ip);
  if (!e || now > e.resetAt) { sendLimiter.set(ip, { count: 1, resetAt: now + 3600000 }); return true; }
  if (e.count >= 5) return false;
  e.count++;
  return true;
}

export async function POST(request: NextRequest) {
  try {
    const ip = clientIp(request.headers);
    const { email, auditData, auditSig, token } = await request.json();

    if (!checkToken(token, ip)) {
      return NextResponse.json({ error: 'Your session expired. Please run the audit again.' }, { status: 403 });
    }
    if (!auditData || !auditData.url || !checkAudit(auditData, auditSig)) {
      return NextResponse.json({ error: 'Audit data is missing or changed. Please run the audit again.' }, { status: 400 });
    }
    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Enter your email address.' }, { status: 400 });
    }
    const to = email.trim();
    const validation = await validateEmail(to);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.reason }, { status: 400 });
    }
    if (!allowSend(ip)) {
      return NextResponse.json({ error: 'Too many reports sent. Please try again later.' }, { status: 429 });
    }

    const reportId = `rpt_${crypto.randomUUID()}`;
    storeAuditResult(reportId, auditData);

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://audit.superberry.io';
    const domain = String(auditData.url).replace(/^https?:\/\//, '').replace(/\/$/, '');
    const sent = await sendReportEmail(to, `${baseUrl}/report/${reportId}`, domain, Number(auditData.berryScore) || 0, generateReportHTML(auditData));
    if (!sent) {
      return NextResponse.json({ error: 'The email could not be sent. Please try again.' }, { status: 502 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Send report error:', error);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
