'use client';

import { useState, useCallback } from 'react';
import type { SiteAudit, AuditCategory } from '@/lib/crawler';

const CATEGORY_META: Record<AuditCategory, { label: string; icon: string }> = {
  'crawlability': { label: 'Crawlability', icon: '🕷️' },
  'meta-tags': { label: 'Meta tags', icon: '🏷️' },
  'content': { label: 'Content', icon: '📄' },
  'links': { label: 'Links', icon: '🔗' },
  'performance': { label: 'Performance', icon: '⚡' },
  'https': { label: 'HTTPS', icon: '🔒' },
  'ai-readiness': { label: 'AI readiness', icon: '🤖' },
  'accessibility': { label: 'Accessibility', icon: '♿' },
};

function scoreColor(score: number): string {
  if (score >= 80) return 'text-green-600';
  if (score >= 60) return 'text-yellow-600';
  return 'text-red-500';
}

function scoreBg(score: number): string {
  if (score >= 80) return 'bg-green-500';
  if (score >= 60) return 'bg-yellow-500';
  return 'bg-red-500';
}

function sevBadge(severity: string) {
  const styles: Record<string, string> = {
    error: 'bg-red-50 text-red-600 border-red-200',
    warning: 'bg-yellow-50 text-yellow-700 border-yellow-200',
    notice: 'bg-blue-50 text-blue-600 border-blue-200',
  };
  return styles[severity] || styles.notice;
}

export default function BerryCheck() {
  const [url, setUrl] = useState('');
  const [mode, setMode] = useState<'site' | 'page'>('site');
  const [loading, setLoading] = useState(false);
  const [crawlStatus, setCrawlStatus] = useState('');
  const [result, setResult] = useState<SiteAudit | null>(null);
  const [error, setError] = useState('');
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [expandedIssue, setExpandedIssue] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [competitorUrl, setCompetitorUrl] = useState('');
  const [competitorResult, setCompetitorResult] = useState<SiteAudit | null>(null);
  const [comparingCompetitor, setComparingCompetitor] = useState(false);

  const runAudit = useCallback(async () => {
    if (!url.trim()) return;
    setLoading(true);
    setError('');
    setResult(null);
    setExpandedCategory(null);
    setExpandedIssue(null);
    setEmailSent(false);
    setCompetitorResult(null);

    const messages = [
      'Connecting to server...', 'Checking robots.txt...', 'Crawling pages...',
      'Analyzing meta tags...', 'Checking content quality...', 'Testing links...',
      'Measuring performance...', 'Checking AI readiness...', 'Analyzing sitemap...',
      'Detecting social profiles...', 'Calculating Berry Score...',
    ];
    let msgIdx = 0;
    const statusInterval = setInterval(() => {
      setCrawlStatus(messages[Math.min(msgIdx++, messages.length - 1)]);
    }, 3000);

    try {
      setCrawlStatus(messages[0]);
      const response = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), mode, maxPages: 100 }),
      });

      clearInterval(statusInterval);

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Audit failed');
      }

      const data = await response.json();
      setResult(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      setError(message);
    } finally {
      setLoading(false);
      setCrawlStatus('');
    }
  }, [url, mode]);

  const runCompetitorAudit = useCallback(async () => {
    if (!competitorUrl.trim()) return;
    setComparingCompetitor(true);
    try {
      const response = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: competitorUrl.trim(), mode: 'site', maxPages: 50 }),
      });
      if (response.ok) setCompetitorResult(await response.json());
    } catch { /* silent */ }
    finally { setComparingCompetitor(false); }
  }, [competitorUrl]);

  const sendReport = useCallback(async () => {
    if (!email.trim() || !result) return;
    setSendingEmail(true);
    setEmailError('');
    try {
      const response = await fetch('/api/send-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), auditData: result }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setEmailSent(true);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to send';
      setEmailError(message);
    } finally { setSendingEmail(false); }
  }, [email, result]);

  const categoryIssues = (cat: AuditCategory) =>
    result?.issues.filter(i => i.category === cat) || [];

  return (
    <div className="min-h-screen">
      <header className="bg-[#1a1a2e] text-white">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl font-semibold"><span className="text-purple-400">Berry</span> Check</span>
            <span className="text-xs text-gray-400 hidden sm:inline">by Superberry</span>
          </div>
          <a href="https://superberry.io" className="text-xs text-gray-400 hover:text-purple-400 transition">superberry.io</a>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8">
        <section className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2">Free website <span className="text-purple-600">audit</span></h1>
          <p className="text-gray-500 text-sm mb-6">50+ checks across SEO, performance, content, links, and AI search readiness</p>
          <div className="max-w-2xl mx-auto">
            <div className="flex gap-2 mb-3">
              <input type="text" value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && runAudit()}
                placeholder="Enter website URL (e.g. example.com)"
                className="flex-1 px-4 py-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500" disabled={loading} />
              <button onClick={runAudit} disabled={loading || !url.trim()}
                className="px-6 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-medium transition disabled:opacity-50 whitespace-nowrap">
                {loading ? 'Auditing...' : 'Run audit'}
              </button>
            </div>
            <div className="flex items-center gap-2 justify-center">
              <button onClick={() => setMode('site')} className={`px-4 py-1.5 rounded-md text-xs font-medium transition ${mode === 'site' ? 'bg-purple-600 text-white' : 'bg-white border border-gray-300 text-gray-600'}`}>Whole site</button>
              <button onClick={() => setMode('page')} className={`px-4 py-1.5 rounded-md text-xs font-medium transition ${mode === 'page' ? 'bg-purple-600 text-white' : 'bg-white border border-gray-300 text-gray-600'}`}>Single page</button>
              <span className="text-xs text-gray-400 ml-2">Up to 100 pages free</span>
            </div>
          </div>
        </section>

        {loading && (
          <section className="text-center py-16 fade-in">
            <div className="spinner mx-auto mb-4" />
            <p className="text-sm text-purple-600 font-medium crawl-pulse">{crawlStatus}</p>
            <p className="text-xs text-gray-400 mt-2">This may take a few minutes for larger sites</p>
          </section>
        )}

        {error && <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-center text-sm text-red-600 mb-6 fade-in">{error}</div>}

        {result && !loading && (
          <div className="space-y-6 fade-in">

            {/* Score Overview */}
            <section className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
                <span>🌐</span>
                <span className="font-medium text-gray-900">{result.url.replace(/^https?:\/\//, '')}</span>
                <span className="ml-2">{result.pagesCrawled} pages crawled</span>
                <span className="ml-auto text-xs">Audited just now</span>
              </div>
              <div className="flex items-center gap-6">
                <div className="flex-shrink-0">
                  <svg width="110" height="110" viewBox="0 0 110 110">
                    <circle cx="55" cy="55" r="45" fill="none" stroke="#e5e4e0" strokeWidth="6" />
                    <circle cx="55" cy="55" r="45" fill="none"
                      stroke={result.berryScore >= 80 ? '#0ca30c' : result.berryScore >= 60 ? '#eda100' : '#e34948'}
                      strokeWidth="6" strokeLinecap="round" strokeDasharray="283"
                      strokeDashoffset={283 - (283 * result.berryScore / 100)}
                      className="score-ring-animated" transform="rotate(-90 55 55)" />
                    <text x="55" y="50" textAnchor="middle" fill="#1a1a2e" fontSize="28" fontWeight="600">{result.berryScore}</text>
                    <text x="55" y="68" textAnchor="middle" fill="#94a3b8" fontSize="11">Berry Score</text>
                  </svg>
                </div>
                <div className="flex-1 grid grid-cols-4 gap-3">
                  <div className="bg-red-50 rounded-lg p-3 text-center"><div className="text-xl font-semibold text-red-600">{result.summary.errors}</div><div className="text-xs text-red-500">Errors</div></div>
                  <div className="bg-yellow-50 rounded-lg p-3 text-center"><div className="text-xl font-semibold text-yellow-600">{result.summary.warnings}</div><div className="text-xs text-yellow-600">Warnings</div></div>
                  <div className="bg-blue-50 rounded-lg p-3 text-center"><div className="text-xl font-semibold text-blue-600">{result.summary.notices}</div><div className="text-xs text-blue-500">Notices</div></div>
                  <div className="bg-green-50 rounded-lg p-3 text-center"><div className="text-xl font-semibold text-green-600">{result.summary.passed}</div><div className="text-xs text-green-500">Passed</div></div>
                </div>
              </div>
            </section>

            {/* Category Scores */}
            <section className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold mb-1">Category scores</h2>
              <p className="text-xs text-gray-400 mb-4">Click any category for details</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {(Object.keys(CATEGORY_META) as AuditCategory[]).map(cat => {
                  const score = result.categoryScores[cat] || 0;
                  const issues = categoryIssues(cat);
                  const errors = issues.filter(i => i.severity === 'error').length;
                  const warnings = issues.filter(i => i.severity === 'warning').length;
                  const isExpanded = expandedCategory === cat;
                  return (
                    <div key={cat} className={`category-card rounded-lg border p-3 ${isExpanded ? 'border-purple-500 ring-1 ring-purple-500' : 'border-gray-200'}`}
                      onClick={() => setExpandedCategory(isExpanded ? null : cat)}>
                      <div className="text-xs font-medium text-gray-700">{CATEGORY_META[cat].icon} {CATEGORY_META[cat].label}</div>
                      <div className={`text-lg font-semibold mt-1 ${scoreColor(score)}`}>{score}</div>
                      <div className="h-1 bg-gray-100 rounded-full mt-2"><div className={`h-1 rounded-full bar-animated ${scoreBg(score)}`} style={{ width: `${score}%` }} /></div>
                      <div className="text-[10px] text-purple-500 mt-1.5">
                        {errors > 0 && `${errors} error${errors > 1 ? 's' : ''}`}
                        {errors > 0 && warnings > 0 && ', '}
                        {warnings > 0 && `${warnings} warning${warnings > 1 ? 's' : ''}`}
                        {errors === 0 && warnings === 0 && '✓ All good'}
                      </div>
                    </div>
                  );
                })}
              </div>
              {expandedCategory && (
                <div className="mt-4 bg-purple-50 border border-purple-200 rounded-lg p-4 fade-in">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="font-medium text-sm">{CATEGORY_META[expandedCategory as AuditCategory].icon} {CATEGORY_META[expandedCategory as AuditCategory].label}</span>
                    <span className={`ml-auto text-sm font-semibold ${scoreColor(result.categoryScores[expandedCategory as AuditCategory] || 0)}`}>{result.categoryScores[expandedCategory as AuditCategory] || 0}/100</span>
                  </div>
                  <div className="space-y-2">
                    {categoryIssues(expandedCategory as AuditCategory).map((issue, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-medium ${sevBadge(issue.severity)}`}>{issue.severity}</span>
                        <span className="text-gray-800">{issue.title}</span>
                        <span className="text-gray-400 ml-auto">{issue.count} page{(issue.count || 0) > 1 ? 's' : ''}</span>
                      </div>
                    ))}
                    {categoryIssues(expandedCategory as AuditCategory).length === 0 && <p className="text-xs text-green-600">No issues found in this category.</p>}
                  </div>
                </div>
              )}
            </section>

            {/* Issues Found */}
            <section className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-center gap-3 mb-4">
                <h2 className="text-base font-semibold">Issues found</h2>
                <span className="text-xs text-gray-400">{result.issues.length} total</span>
              </div>
              <div className="divide-y divide-gray-100">
                {result.issues.slice(0, 15).map((issue, i) => (
                  <div key={i}>
                    <div className="issue-row flex items-start gap-3 py-3" onClick={() => setExpandedIssue(expandedIssue === issue.id ? null : issue.id)}>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-medium mt-0.5 whitespace-nowrap ${sevBadge(issue.severity)}`}>{issue.severity}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium">{issue.title}</div>
                        <div className="text-xs text-gray-500 mt-0.5">{issue.description}</div>
                      </div>
                      <span className="text-xs text-gray-400 whitespace-nowrap">{issue.count} page{(issue.count || 0) > 1 ? 's' : ''}</span>
                    </div>
                    {expandedIssue === issue.id && issue.affectedPages && (
                      <div className="bg-gray-50 rounded-lg p-3 mb-3 ml-16 fade-in">
                        <div className="text-xs text-gray-600 mb-2 p-2 bg-white rounded border border-gray-200">
                          <strong className="font-medium">How to fix:</strong> {issue.howToFix}
                        </div>
                        <table className="w-full text-xs">
                          <thead><tr className="text-gray-500 border-b"><th className="text-left py-1 font-medium">Affected URL</th></tr></thead>
                          <tbody>
                            {issue.affectedPages.slice(0, 10).map((pageUrl, j) => (
                              <tr key={j} className="border-b border-gray-100"><td className="py-1.5 text-purple-600 truncate max-w-md">{pageUrl.replace(result.url, '')}</td></tr>
                            ))}
                            {issue.affectedPages.length > 10 && <tr><td className="py-1.5 text-gray-400 text-center">+ {issue.affectedPages.length - 10} more</td></tr>}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* AI Readiness */}
            <section className="bg-gradient-to-br from-purple-50 to-white rounded-xl border border-purple-200 p-6">
              <div className="flex items-center gap-2 mb-1">
                <span>🤖</span><h2 className="text-base font-semibold">AI search readiness</h2>
                <span className={`ml-auto text-lg font-semibold ${scoreColor(result.aiReadiness.score)}`}>{result.aiReadiness.score}/100</span>
              </div>
              <p className="text-xs text-gray-500 mb-4">How well your site is optimized for ChatGPT, Perplexity, Gemini, and AI Overviews</p>
              <div className="grid grid-cols-2 gap-2">
                {result.aiReadiness.checks.map((check, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className={check.passed ? 'text-green-500' : 'text-red-400'}>{check.passed ? '✓' : '✗'}</span>
                    <span>{check.name}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Social Media */}
            <section className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold mb-1">Social media presence</h2>
              <p className="text-xs text-gray-400 mb-4">Detected from website links and meta tags</p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {result.socialPresence.platforms.map((p, i) => (
                  <div key={i} className="border border-gray-200 rounded-lg p-3">
                    <div className="text-sm font-medium">{p.name}</div>
                    <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded mt-1 ${p.found ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-500'}`}>
                      {p.found ? '✓ Found' : '✗ Not found'}
                    </span>
                    <div className="text-[10px] text-gray-400 mt-1">Link: {p.linkOnSite ? 'Yes' : 'No'} | Tags: {p.metaTags ? 'Yes' : 'No'}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* Robots & Sitemap */}
            <section className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold mb-4">Robots.txt and sitemap</h2>
              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-sm font-medium">robots.txt</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded ${result.robotsTxt.found ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-500'}`}>{result.robotsTxt.found ? '✓ Found' : '✗ Not found'}</span>
                  </div>
                  {result.robotsTxt.found && (
                    <>
                      <pre className="bg-gray-50 rounded-lg p-3 text-xs text-gray-700 overflow-x-auto max-h-32 font-mono leading-relaxed">{result.robotsTxt.content.substring(0, 500)}</pre>
                      <div className="mt-2 space-y-1 text-xs">
                        <div className="flex items-center gap-1.5"><span className={result.robotsTxt.hasSitemapRef ? 'text-green-500' : 'text-red-400'}>{result.robotsTxt.hasSitemapRef ? '✓' : '✗'}</span>Sitemap reference</div>
                        <div className="flex items-center gap-1.5"><span className={result.robotsTxt.googleBotAllowed ? 'text-green-500' : 'text-red-400'}>{result.robotsTxt.googleBotAllowed ? '✓' : '✗'}</span>Googlebot allowed</div>
                        <div className="flex items-center gap-1.5"><span className={result.robotsTxt.aiBotRules ? 'text-green-500' : 'text-red-400'}>{result.robotsTxt.aiBotRules ? '✓' : '✗'}</span>AI bot rules</div>
                      </div>
                    </>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-sm font-medium">sitemap.xml</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded ${result.sitemap.found ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-500'}`}>{result.sitemap.found ? '✓ Found' : '✗ Not found'}</span>
                  </div>
                  {result.sitemap.found && (
                    <>
                      <div className="grid grid-cols-2 gap-2 mb-2">
                        <div className="bg-gray-50 rounded-lg p-2 text-center"><div className="text-lg font-semibold">{result.sitemap.totalUrls}</div><div className="text-[10px] text-gray-500">Total URLs</div></div>
                        <div className="bg-gray-50 rounded-lg p-2 text-center"><div className="text-lg font-semibold text-green-600">{result.sitemap.validUrls}</div><div className="text-[10px] text-gray-500">Valid</div></div>
                        <div className="bg-gray-50 rounded-lg p-2 text-center"><div className="text-lg font-semibold text-red-500">{result.sitemap.brokenUrls}</div><div className="text-[10px] text-gray-500">Broken</div></div>
                        <div className="bg-gray-50 rounded-lg p-2 text-center"><div className="text-lg font-semibold text-yellow-600">{result.sitemap.redirectUrls}</div><div className="text-[10px] text-gray-500">Redirects</div></div>
                      </div>
                      <div className="space-y-1 text-xs">
                        <div className="flex items-center gap-1.5"><span className={result.sitemap.isValidXml ? 'text-green-500' : 'text-red-400'}>{result.sitemap.isValidXml ? '✓' : '✗'}</span>Valid XML</div>
                        <div className="flex items-center gap-1.5"><span className={result.sitemap.hasLastmod ? 'text-green-500' : 'text-red-400'}>{result.sitemap.hasLastmod ? '✓' : '✗'}</span>Lastmod dates</div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </section>

            {/* Page-by-Page */}
            <section className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold mb-4">All crawled pages</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="text-gray-500 border-b"><th className="text-left py-2 font-medium">URL</th><th className="text-left py-2 font-medium w-20">Score</th><th className="text-center py-2 font-medium w-16">Errors</th><th className="text-center py-2 font-medium w-16">Warnings</th><th className="text-center py-2 font-medium w-16">Status</th></tr></thead>
                  <tbody>
                    {result.pages.slice(0, 20).map((page, i) => (
                      <tr key={i} className="border-b border-gray-50 hover:bg-gray-50">
                        <td className="py-2 text-purple-600 truncate max-w-xs">{page.url.replace(result.url, '') || '/'}</td>
                        <td className="py-2"><div className="flex items-center gap-2"><div className="w-12 h-1.5 bg-gray-100 rounded-full"><div className={`h-1.5 rounded-full ${scoreBg(page.score)}`} style={{ width: `${page.score}%` }} /></div><span className="font-medium">{page.score}</span></div></td>
                        <td className="py-2 text-center text-red-500">{page.issues.filter(x => x.severity === 'error').length || '-'}</td>
                        <td className="py-2 text-center text-yellow-600">{page.issues.filter(x => x.severity === 'warning').length || '-'}</td>
                        <td className={`py-2 text-center ${page.status === 200 ? 'text-green-500' : 'text-red-500'}`}>{page.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {result.pages.length > 20 && <p className="text-center text-xs text-gray-400 mt-3">Showing 20 of {result.pages.length} pages</p>}
              </div>
            </section>

            {/* Competitor Comparison */}
            <section className="bg-white rounded-xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold mb-1">Compare with competitor</h2>
              <p className="text-xs text-gray-400 mb-4">Run a side-by-side audit against any competitor</p>
              <div className="flex gap-2 mb-4">
                <input type="text" value={competitorUrl} onChange={e => setCompetitorUrl(e.target.value)}
                  placeholder="Enter competitor URL" className="flex-1 px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-purple-500" disabled={comparingCompetitor} />
                <button onClick={runCompetitorAudit} disabled={comparingCompetitor || !competitorUrl.trim()}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-medium transition disabled:opacity-50">
                  {comparingCompetitor ? 'Comparing...' : 'Compare'}
                </button>
              </div>
              {competitorResult && (
                <div className="fade-in">
                  <div className="flex items-center gap-4 mb-4 text-xs">
                    <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-purple-600" /><span className="font-medium">{result.url.replace(/^https?:\/\//, '')}</span><span className="text-gray-400">(you)</span></div>
                    <div className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-orange-500" /><span className="font-medium">{competitorResult.url.replace(/^https?:\/\//, '')}</span><span className="text-gray-400">(competitor)</span></div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center gap-3 py-2 border-b border-gray-100">
                      <span className="text-xs font-medium w-24">Berry Score</span>
                      <div className="flex-1">
                        <div className="flex gap-1 items-center mb-1"><div className="flex-1 h-2 bg-gray-100 rounded-full"><div className="h-2 rounded-full bg-purple-600" style={{ width: `${result.berryScore}%` }} /></div><span className="text-xs font-semibold text-purple-600 w-8">{result.berryScore}</span></div>
                        <div className="flex gap-1 items-center"><div className="flex-1 h-2 bg-gray-100 rounded-full"><div className="h-2 rounded-full bg-orange-500" style={{ width: `${competitorResult.berryScore}%` }} /></div><span className="text-xs font-semibold text-orange-500 w-8">{competitorResult.berryScore}</span></div>
                      </div>
                    </div>
                    {(Object.keys(CATEGORY_META) as AuditCategory[]).map(cat => (
                      <div key={cat} className="flex items-center gap-3 py-1.5 border-b border-gray-50 text-xs">
                        <span className="w-24 text-gray-600">{CATEGORY_META[cat].label}</span>
                        <span className={`w-8 text-center font-medium ${scoreColor(result.categoryScores[cat] || 0)}`}>{result.categoryScores[cat] || 0}</span>
                        <span className="text-gray-300">vs</span>
                        <span className={`w-8 text-center font-medium ${scoreColor(competitorResult.categoryScores[cat] || 0)}`}>{competitorResult.categoryScores[cat] || 0}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Email Gate */}
            <section className="bg-gradient-to-br from-purple-600 to-purple-800 rounded-xl p-8 text-center text-white">
              <h2 className="text-xl font-bold mb-2">Get your full PDF report</h2>
              <p className="text-purple-200 text-sm mb-6">Enter your email to receive the complete audit with actionable fixes</p>
              {!emailSent ? (
                <>
                  <div className="flex gap-2 max-w-md mx-auto">
                    <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com"
                      className="flex-1 px-4 py-3 rounded-lg text-sm text-gray-900 focus:outline-none" disabled={sendingEmail} />
                    <button onClick={sendReport} disabled={sendingEmail || !email.trim()}
                      className="px-5 py-3 bg-white text-purple-700 hover:bg-purple-50 rounded-lg text-sm font-medium transition disabled:opacity-50">
                      {sendingEmail ? 'Sending...' : 'Send report'}
                    </button>
                  </div>
                  {emailError && <p className="text-red-300 text-xs mt-2">{emailError}</p>}
                  <p className="text-purple-300 text-[10px] mt-3">Free. No spam. Report link expires in 48 hours.</p>
                </>
              ) : (
                <div className="fade-in">
                  <div className="text-3xl mb-2">✅</div>
                  <p className="text-lg font-medium">Report sent to {email}</p>
                  <p className="text-purple-200 text-sm mt-1">Check your inbox. Download link expires in 48 hours.</p>
                </div>
              )}
            </section>
          </div>
        )}

        <footer className="text-center py-8 mt-8 text-xs text-gray-400">
          <p>Berry Check by <a href="https://superberry.io" className="text-purple-500 hover:underline">Superberry</a></p>
          <p className="mt-1">AI-powered marketing agency</p>
        </footer>
      </main>
    </div>
  );
}
