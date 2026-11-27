import { NextRequest, NextResponse } from 'next/server';
import { validateEmail, sendReportEmail } from '@/lib/email';

// Store audit results temporarily (in production, use Redis or a database)
const auditStore = new Map<string, { data: any; expiresAt: number }>();

export function storeAuditResult(id: string, data: any) {
  auditStore.set(id, {
    data,
    expiresAt: Date.now() + (48 * 60 * 60 * 1000), // 48 hours
  });
}

export function getAuditResult(id: string) {
  const entry = auditStore.get(id);
  if (!entry || Date.now() > entry.expiresAt) {
    auditStore.delete(id);
    return null;
  }
  return entry.data;
}

export async function POST(request: NextRequest) {
  try {
    const { email, auditId, auditData } = await request.json();

    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    // Validate email
    const validation = await validateEmail(email);
    if (!validation.valid) {
      return NextResponse.json({ error: validation.reason }, { status: 400 });
    }

    if (!auditData || !auditData.url) {
      return NextResponse.json({ error: 'Audit data is required' }, { status: 400 });
    }

    // Store audit data
    const reportId = `rpt_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    storeAuditResult(reportId, auditData);

    // Build report URL
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://audit.superberry.io';
    const reportUrl = `${baseUrl}/report/${reportId}`;

    // Send email
    const domain = auditData.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const sent = await sendReportEmail(email, reportUrl, domain, auditData.berryScore);

    if (!sent) {
      return NextResponse.json({ error: 'Failed to send email. Please try again.' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: `Report sent to ${email}. Check your inbox.`,
    });
  } catch (error) {
    console.error('Send report error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
