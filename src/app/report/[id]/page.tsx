'use client';

import { useParams } from 'next/navigation';
import { useState, useEffect, Suspense } from 'react';

function ReportContent() {
  const params = useParams();
  const id = params.id as string;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reportHtml, setReportHtml] = useState('');

  useEffect(() => {
    async function fetchReport() {
      try {
        const response = await fetch(`/api/report/${id}`);
        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.error || 'Report not found');
        }
        const data = await response.json();
        setReportHtml(data.html);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Report not found or expired';
        setError(message);
      } finally {
        setLoading(false);
      }
    }
    fetchReport();
  }, [id]);

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(reportHtml);
      printWindow.document.close();
      setTimeout(() => printWindow.print(), 500);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f4f0]">
        <div className="text-center">
          <div className="spinner mx-auto mb-4" style={{ width: 24, height: 24, border: '3px solid rgba(124,58,237,0.2)', borderTopColor: '#7c3aed', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
          <p className="text-sm text-gray-500">Loading report...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f4f0]">
        <div className="text-center max-w-md mx-auto px-4">
          <div className="text-4xl mb-4">⏰</div>
          <h1 className="text-xl font-bold mb-2">Report unavailable</h1>
          <p className="text-sm text-gray-500 mb-6">{error}</p>
          <a href="/" className="inline-block px-6 py-3 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 transition">
            Run a new audit
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f4f0]">
      <div className="bg-[#1a1a2e] text-white">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <span className="text-lg font-semibold"><span className="text-purple-400">Berry</span> Check Report</span>
          <div className="flex gap-2">
            <button onClick={handlePrint}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-medium transition">
              Save as PDF
            </button>
            <a href="/" className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-medium transition">
              New audit
            </a>
          </div>
        </div>
      </div>
      <div className="max-w-4xl mx-auto">
        <div dangerouslySetInnerHTML={{ __html: reportHtml }} />
      </div>
    </div>
  );
}

export default function ReportPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-[#f5f4f0]">
        <p className="text-sm text-gray-500">Loading report...</p>
      </div>
    }>
      <ReportContent />
    </Suspense>
  );
}
