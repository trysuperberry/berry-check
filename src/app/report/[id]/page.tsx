'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, useEffect, Suspense } from 'react';

function Message({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen flex items-center justify-center text-center px-4">{children}</div>;
}

function ReportContent() {
  const id = useParams().id as string;
  const [error, setError] = useState('');
  const [html, setHtml] = useState('');

  useEffect(() => {
    fetch(`/api/report/${encodeURIComponent(id)}`)
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setHtml(data.html);
      })
      .catch((err: Error) => setError(err.message || 'This report could not be loaded.'));
  }, [id]);

  const savePdf = () => {
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 500);
  };

  if (error) {
    return (
      <Message>
        <div className="max-w-md">
          <h1 className="display text-3xl mb-3">Report expired</h1>
          <p className="text-sm text-muted mb-6">{error}</p>
          <Link href="/" className="btn btn-primary px-6 py-3 text-sm">Run a new audit</Link>
        </div>
      </Message>
    );
  }
  if (!html) return <Message><p className="text-sm text-muted">Loading report...</p></Message>;

  return (
    <div className="min-h-screen">
      <div className="bg-ink text-white on-dark">
        <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="font-semibold">Berry Check <span className="text-lime">by Superberry</span></span>
          <div className="flex gap-2">
            <button onClick={savePdf} className="btn btn-lime px-4 py-2 text-xs">Save as PDF</button>
            <Link href="/" className="btn btn-outline px-4 py-2 text-xs">New audit</Link>
          </div>
        </div>
      </div>
      {/* Every crawled string is escaped in lib/pdf-generator.ts before it gets here */}
      <div className="max-w-4xl mx-auto my-6 bg-white rounded-2xl overflow-x-auto" dangerouslySetInnerHTML={{ __html: html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] || '' }} />
    </div>
  );
}

export default function ReportPage() {
  return <Suspense fallback={<Message><p className="text-sm text-muted">Loading report...</p></Message>}><ReportContent /></Suspense>;
}
