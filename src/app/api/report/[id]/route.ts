import { NextRequest, NextResponse } from 'next/server';
import { getAuditResult } from '../../send-report/route';
import { generateReportHTML } from '@/lib/pdf-generator';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  if (!id) {
    return NextResponse.json({ error: 'Report ID is required' }, { status: 400 });
  }

  const auditData = getAuditResult(id);

  if (!auditData) {
    return NextResponse.json(
      { error: 'Report not found or expired. Reports are available for 48 hours after generation.' },
      { status: 404 }
    );
  }

  const html = generateReportHTML(auditData);

  return NextResponse.json({ html });
}
