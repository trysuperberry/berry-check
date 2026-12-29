import { NextRequest, NextResponse } from 'next/server';
import { getAuditResult } from '@/lib/store';
import { generateReportHTML } from '@/lib/pdf-generator';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auditData = getAuditResult(id);
  if (!auditData) {
    return NextResponse.json({ error: 'This online link has expired. Your email still has the full report.' }, { status: 404 });
  }
  return NextResponse.json({ html: generateReportHTML(auditData) });
}
