'use client';

import { useState, useCallback, useEffect, useRef } from 'react';

declare global {
  interface Window {
    grecaptcha: any;
  }
}
import type { SiteAudit, AuditCategory } from '@/lib/crawler';

const CATEGORY_META: Record<AuditCategory, { label: string; icon: string }> = {
  'crawlability': { label: 'Crawlability', icon: '' },
  'meta-tags': { label: 'Meta Tags', icon: '' },
  'content': { label: 'Content', icon: '' },
  'links': { label: 'Links', icon: '' },
  'performance': { label: 'Performance', icon: '' },
  'https': { label: 'HTTPS', icon: '' },
  'ai-readiness': { label: 'AI Readiness', icon: '' },
  'accessibility': { label: 'Accessibility', icon: '' },
};

function scoreColor(score: number): string {
  if (score >= 80) return 'text-[#22c55e]';
  if (score >= 60) return 'text-[#eab308]';
  return 'text-[#ef4444]';
}

function scoreColorHex(score: number): string {
  if (score >= 80) return '#22c55e';
  if (score >= 60) return '#eab308';
  return '#ef4444';
}

function scoreBg(score: number): string {
  if (score >= 80) return 'bg-[#22c55e]';
  if (score >= 60) return 'bg-[#eab308]';
  return 'bg-[#ef4444]';
}

function sevBadge(severity: string) {
  const styles: Record<string, string> = {
    error: 'bg-red-500/10 text-red-400 border-red-500/20',
    warning: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    notice: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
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
  const [recaptchaToken, setRecaptchaToken] = useState('');

  const recaptchaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const renderRecaptcha = () => {
      if (window.grecaptcha && recaptchaRef.current && recaptchaRef.current.childNodes.length === 0) {
        window.grecaptcha.render(recaptchaRef.current, {
          sitekey: '6LcLjzUuAAAAAC43t-ozTmeAr_WqPD2ug0tYjyxd',
          callback: (token: string) => setRecaptchaToken(token),
          'expired-callback': () => setRecaptchaToken(''),
          theme: 'dark',
        });
      }
    };
    const timer = setInterval(() => {
      if (window.grecaptcha && window.grecaptcha.render) { renderRecaptcha(); clearInterval(timer); }
    }, 500);
    return () => clearInterval(timer);
  }, []);

  const runAudit = useCallback(async () => {
    if (!url.trim()) return;
    setLoading(true); setError(''); setResult(null);
    setExpandedCategory(null); setExpandedIssue(null);
    setEmailSent(false); setCompetitorResult(null);
    const messages = ['Connecting to server...','Checking robots.txt...','Crawling pages...','Analyzing meta tags...','Checking content quality...','Testing links...','Measuring performance...','Checking AI readiness...','Analyzing sitemap...','Detecting social profiles...','Calculating Berry Score...'];
    let msgIdx = 0;
    const statusInterval = setInterval(() => { setCrawlStatus(messages[Math.min(msgIdx++, messages.length - 1)]); }, 3000);
    try {
      setCrawlStatus(messages[0]);
      const response = await fetch('/api/audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: url.trim(), mode, maxPages: 15, recaptchaToken }) });
      clearInterval(statusInterval);
      if (!response.ok) { const data = await response.json(); throw new Error(data.error || 'Audit failed'); }
      const data = await response.json(); setResult(data);
    } catch (err: unknown) { const message = err instanceof Error ? err.message : 'Something went wrong'; setError(message);
    } finally { setLoading(false); setCrawlStatus(''); setRecaptchaToken(''); if (window.grecaptcha) try { window.grecaptcha.reset(); } catch(e) {} }
  }, [url, mode, recaptchaToken]);

  const runCompetitorAudit = useCallback(async () => {
    if (!competitorUrl.trim()) return; setComparingCompetitor(true);
    try { const response = await fetch('/api/audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: competitorUrl.trim(), mode: 'site', maxPages: 15 }) });
      if (response.ok) setCompetitorResult(await response.json());
    } catch { /* silent */ } finally { setComparingCompetitor(false); }
  }, [competitorUrl]);

  const sendReport = useCallback(async () => {
    if (!email.trim() || !result) return; setSendingEmail(true); setEmailError('');
    try { const response = await fetch('/api/send-report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), auditData: result }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error); setEmailSent(true);
    } catch (err: unknown) { const message = err instanceof Error ? err.message : 'Failed to send'; setEmailError(message);
    } finally { setSendingEmail(false); }
  }, [email, result]);

  const categoryIssues = (cat: AuditCategory) => result?.issues.filter(i => i.category === cat) || [];

  return (
    <div className="min-h-screen bg-[#f5f4f0]">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-3 flex items-center justify-between">
          <a href="https://superberry.io" className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#5B23F6] to-[#7c3aed] flex items-center justify-center shadow-sm">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="3" fill="white"/><circle cx="8" cy="14" r="3" fill="white"/><circle cx="16" cy="14" r="3" fill="white"/><path d="M12 4V2M14 3L15 1" stroke="white" strokeWidth="1.5" strokeLinecap="round"/></svg>
            </div>
            <span className="text-[#010619] font-bold text-xl" style={{ fontFamily: 'Sora, sans-serif' }}>Superberry</span>
          </a>
          <nav className="hidden md:flex items-center gap-6">
            <a href="https://superberry.io/services/" className="text-sm text-gray-600 hover:text-[#5B23F6] transition" style={{ fontFamily: 'Poppins, sans-serif' }}>Services</a>
            <a href="https://superberry.io/about/" className="text-sm text-gray-600 hover:text-[#5B23F6] transition" style={{ fontFamily: 'Poppins, sans-serif' }}>Company</a>
            <a href="https://superberry.io/pricing/" className="text-sm text-gray-600 hover:text-[#5B23F6] transition" style={{ fontFamily: 'Poppins, sans-serif' }}>Pricing</a>
            <a href="https://superberry.io/blog/" className="text-sm text-gray-600 hover:text-[#5B23F6] transition" style={{ fontFamily: 'Poppins, sans-serif' }}>Resources</a>
          </nav>
          <a href="https://superberry.io/contact/" className="btn-primary px-5 py-2.5 text-sm hidden md:inline-flex items-center gap-2">Get a Free Sample<span></span></a>
          <a href="https://audit.superberry.io" className="md:hidden btn-primary px-4 py-2 text-xs rounded-lg">Free Audit</a>
        </div>
      </header>

      <section className="bg-[#010619] pb-16 pt-12">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center">
          <h1 className="text-white mb-3 text-2xl sm:text-3xl md:text-4xl" style={{ fontFamily: 'Sora, sans-serif', fontWeight: 800, lineHeight: 1.1 }}>
            FREE WEBSITE <span className="text-[#5B23F6]">AUDIT.</span>
          </h1>
          <p className="text-gray-400 text-sm mb-8 max-w-lg mx-auto" style={{ fontFamily: 'Poppins, sans-serif' }}>50+ checks across SEO, performance, content, links, and AI search readiness. Powered by Superberry.</p>
          <div className="max-w-2xl mx-auto">
            <div className="flex flex-col sm:flex-row gap-2 mb-4">
              <input type="text" value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && runAudit()}
                placeholder="Enter website URL (e.g. example.com)"
                className="flex-1 px-5 py-3.5 rounded-lg bg-[#0d0d1a] border border-[#5B23F6]/30 text-white text-sm placeholder:text-gray-500 focus:border-[#5B23F6] focus:ring-2 focus:ring-[#5B23F6]/20"
                style={{ fontFamily: 'Poppins, sans-serif' }} disabled={loading} />
              <button onClick={runAudit} disabled={loading || !url.trim() || !recaptchaToken} className="btn-primary px-7 py-3.5 text-sm whitespace-nowrap w-full sm:w-auto">
                {loading ? 'Auditing...' : 'Run Audit'}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3 justify-center">
              <button onClick={() => setMode('site')} className={`px-5 py-2 rounded-lg text-xs font-medium transition ${mode === 'site' ? 'bg-[#5B23F6] text-white' : 'bg-transparent border border-gray-600 text-gray-400 hover:border-[#5B23F6] hover:text-white'}`}>Whole Site</button>
              <button onClick={() => setMode('page')} className={`px-5 py-2 rounded-lg text-xs font-medium transition ${mode === 'page' ? 'bg-[#5B23F6] text-white' : 'bg-transparent border border-gray-600 text-gray-400 hover:border-[#5B23F6] hover:text-white'}`}>Single Page</button>
              <span className="text-xs text-gray-500">Up to 15 pages free</span>
            </div>
            <div ref={recaptchaRef} className="flex justify-center mt-4"></div>
          </div>
        </div>
      </section>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        {loading && (
          <section className="text-center py-10 md:py-20 fade-in">
            <div className="spinner mx-auto mb-5" />
            <p className="text-sm text-[#5B23F6] font-medium crawl-pulse" style={{ fontFamily: 'Sora, sans-serif' }}>{crawlStatus}</p>
            <p className="text-xs text-gray-400 mt-2" style={{ fontFamily: 'Poppins, sans-serif' }}>This may take a few minutes for larger sites</p>
          </section>
        )}

        {error && (<div className="bg-red-50 border border-red-200 rounded-xl p-5 text-center text-sm text-red-600 mb-8 fade-in">{error}</div>)}

        {result && !loading && (
          <div className="space-y-8 fade-in">
            <section className="bg-[#010619] rounded-2xl p-8 text-white">
              <div className="flex items-center gap-2 text-sm text-gray-400 mb-6" style={{ fontFamily: 'Poppins, sans-serif' }}>
                <span className="font-medium text-white">{result.url.replace(/^https?:\/\//, '')}</span>
                <span className="ml-3 px-2 py-0.5 rounded bg-[#5B23F6]/20 text-[#8A5CFF] text-xs">{result.pagesCrawled} pages crawled</span>
                <span className="ml-auto text-xs text-gray-500">Audited just now</span>
              </div>
              <div className="flex items-center gap-8">
                <div className="flex-shrink-0">
                  <svg width="130" height="130" viewBox="0 0 130 130">
                    <circle cx="65" cy="65" r="52" fill="none" stroke="#1a1a2e" strokeWidth="7" />
                    <circle cx="65" cy="65" r="52" fill="none" stroke={scoreColorHex(result.berryScore)} strokeWidth="7" strokeLinecap="round" strokeDasharray="327" strokeDashoffset={327 - (327 * result.berryScore / 100)} className="score-ring-animated" transform="rotate(-90 65 65)" />
                    <text x="65" y="58" textAnchor="middle" fill="white" fontSize="32" fontWeight="700" fontFamily="Sora, sans-serif">{result.berryScore}</text>
                    <text x="65" y="78" textAnchor="middle" fill="#8A5CFF" fontSize="11" fontFamily="Poppins, sans-serif">Berry Score</text>
                  </svg>
                </div>
                <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="dark-card p-4 text-center"><div className="text-xl sm:text-2xl font-bold text-red-400" style={{ fontFamily: 'Sora, sans-serif' }}>{result.summary.errors}</div><div className="text-xs text-red-400/70 mt-1">Errors</div></div>
                  <div className="dark-card p-4 text-center"><div className="text-xl sm:text-2xl font-bold text-yellow-400" style={{ fontFamily: 'Sora, sans-serif' }}>{result.summary.warnings}</div><div className="text-xs text-yellow-400/70 mt-1">Warnings</div></div>
                  <div className="dark-card p-4 text-center"><div className="text-xl sm:text-2xl font-bold text-blue-400" style={{ fontFamily: 'Sora, sans-serif' }}>{result.summary.notices}</div><div className="text-xs text-blue-400/70 mt-1">Notices</div></div>
                  <div className="dark-card p-4 text-center"><div className="text-xl sm:text-2xl font-bold text-[#22c55e]" style={{ fontFamily: 'Sora, sans-serif' }}>{result.summary.passed}</div><div className="text-xs text-[#22c55e]/70 mt-1">Passed</div></div>
                </div>
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-gray-200 p-7">
              <h2 className="text-lg font-bold mb-1 text-[#010619]" style={{ fontFamily: 'Sora, sans-serif' }}>CATEGORY SCORES</h2>
              <p className="text-xs text-gray-400 mb-5">Click any category for details</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {(Object.keys(CATEGORY_META) as AuditCategory[]).map(cat => {
                  const score = result.categoryScores[cat] || 0;
                  const issues = categoryIssues(cat);
                  const errors = issues.filter(i => i.severity === 'error').length;
                  const warnings = issues.filter(i => i.severity === 'warning').length;
                  const isExpanded = expandedCategory === cat;
                  return (
                    <div key={cat} className={`category-card rounded-xl border-2 p-4 ${isExpanded ? 'border-[#5B23F6] bg-[#5B23F6]/5' : 'border-gray-100 hover:border-[#5B23F6]/40'}`} onClick={() => setExpandedCategory(isExpanded ? null : cat)}>
                      <div className="text-xs font-medium text-gray-500">{CATEGORY_META[cat].icon} {CATEGORY_META[cat].label}</div>
                      <div className={`text-2xl font-bold mt-1 ${scoreColor(score)}`} style={{ fontFamily: 'Sora, sans-serif' }}>{score}</div>
                      <div className="h-1.5 bg-gray-100 rounded-full mt-2"><div className={`h-1.5 rounded-full bar-animated ${scoreBg(score)}`} style={{ width: `${score}%` }} /></div>
                      <div className="text-[11px] text-[#5B23F6] mt-2 font-medium">
                        {errors > 0 && `${errors} error${errors > 1 ? 's' : ''}`}{errors > 0 && warnings > 0 && ', '}{warnings > 0 && `${warnings} warning${warnings > 1 ? 's' : ''}`}{errors === 0 && warnings === 0 && 'All good'}
                      </div>
                    </div>);
                })}
              </div>
              {expandedCategory && (
                <div className="mt-5 bg-[#5B23F6]/5 border border-[#5B23F6]/20 rounded-xl p-5 fade-in">
                  <div className="flex items-center gap-2 mb-4">
                    <span className="font-semibold text-sm" style={{ fontFamily: 'Sora, sans-serif' }}>{CATEGORY_META[expandedCategory as AuditCategory].icon} {CATEGORY_META[expandedCategory as AuditCategory].label}</span>
                    <span className={`ml-auto text-sm font-bold ${scoreColor(result.categoryScores[expandedCategory as AuditCategory] || 0)}`}>{result.categoryScores[expandedCategory as AuditCategory] || 0}/100</span>
                  </div>
                  <div className="space-y-2.5">
                    {categoryIssues(expandedCategory as AuditCategory).map((issue, i) => (
                      <div key={i} className="flex items-center gap-2.5 text-xs">
                        <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-medium border ${sevBadge(issue.severity)}`}>{issue.severity}</span>
                        <span className="text-gray-800">{issue.title}</span>
                        <span className="text-gray-400 ml-auto">{issue.count} page{(issue.count || 0) > 1 ? 's' : ''}</span>
                      </div>))}
                    {categoryIssues(expandedCategory as AuditCategory).length === 0 && (<p className="text-xs text-[#22c55e]">No issues found in this category.</p>)}
                  </div>
                </div>
              )}
            </section>

            <section className="bg-white rounded-2xl border border-gray-200 p-7">
              <div className="flex items-center gap-3 mb-5">
                <h2 className="text-lg font-bold text-[#010619]" style={{ fontFamily: 'Sora, sans-serif' }}>ISSUES FOUND</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#5B23F6]/10 text-[#5B23F6] text-xs font-medium">{result.issues.length} total</span>
              </div>
              <div className="divide-y divide-gray-100">
                {result.issues.slice(0, 15).map((issue, i) => (
                  <div key={i}>
                    <div className="issue-row flex items-start gap-3 py-3.5" onClick={() => setExpandedIssue(expandedIssue === issue.id ? null : issue.id)}>
                      <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-medium mt-0.5 whitespace-nowrap border ${sevBadge(issue.severity)}`}>{issue.severity}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-[#010619]">{issue.title}</div>
                        <div className="text-xs text-gray-400 mt-0.5">{issue.description}</div>
                      </div>
                      <span className="text-xs text-gray-400 whitespace-nowrap">{issue.count} page{(issue.count || 0) > 1 ? 's' : ''}</span>
                    </div>
                    {expandedIssue === issue.id && issue.affectedPages && (
                      <div className="bg-gray-50 rounded-xl p-4 mb-3 ml-16 fade-in">
                        <div className="text-xs text-gray-600 mb-3 p-3 bg-white rounded-lg border border-gray-200">
                          <strong className="font-semibold text-[#010619]">How to fix:</strong> {issue.howToFix}
                        </div>
                        <div className="overflow-x-auto"><table className="w-full text-xs min-w-[400px]"><thead><tr className="text-gray-500 border-b"><th className="text-left py-1.5 font-medium">Affected URL</th></tr></thead>
                          <tbody>{issue.affectedPages.slice(0, 10).map((pageUrl, j) => (<tr key={j} className="border-b border-gray-100"><td className="py-2 text-[#5B23F6] truncate max-w-md">{pageUrl.replace(result.url, '')}</td></tr>))}
                            {issue.affectedPages.length > 10 && <tr><td className="py-2 text-gray-400 text-center">+ {issue.affectedPages.length - 10} more</td></tr>}
                          </tbody></table></div>
                      </div>
                    )}
                  </div>))}
              </div>
            </section>

            <section className="bg-[#010619] rounded-2xl p-7 text-white">
              <div className="flex items-center gap-2.5 mb-1">
                
                <h2 className="text-lg font-bold" style={{ fontFamily: 'Sora, sans-serif' }}>AI SEARCH READINESS</h2>
                <span className={`ml-auto text-xl font-bold ${scoreColor(result.aiReadiness.score)}`}>{result.aiReadiness.score}/100</span>
              </div>
              <p className="text-xs text-gray-400 mb-6">How well your site is optimized for ChatGPT, Perplexity, Gemini, and AI Overviews</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {result.aiReadiness.checks.map((check, i) => (
                  <div key={i} className="dark-card p-3 flex items-center gap-2.5 text-xs">
                    <span className={`text-sm ${check.passed ? 'Yes' : 'No'}`}>{check.passed ? 'Yes' : 'No'}</span>
                    <span className="text-gray-300">{check.name}</span>
                  </div>))}
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-gray-200 p-7">
              <h2 className="text-lg font-bold mb-1 text-[#010619]" style={{ fontFamily: 'Sora, sans-serif' }}>SOCIAL MEDIA PRESENCE</h2>
              <p className="text-xs text-gray-400 mb-5">Detected from website links and meta tags</p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {result.socialPresence.platforms.map((p, i) => (
                  <div key={i} className="border border-gray-200 rounded-xl p-4 hover:border-[#5B23F6]/30 transition">
                    <div className="text-sm font-semibold text-[#010619]" style={{ fontFamily: 'Sora, sans-serif' }}>{p.name}</div>
                    <span className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-md mt-2 font-medium ${p.found ? 'bg-[#22c55e]/10 text-[#22c55e]' : 'bg-red-500/10 text-red-400'}`}>{p.found ? 'Found' : 'Not found'}</span>
                    <div className="text-[11px] text-gray-400 mt-1.5">Link: {p.linkOnSite ? 'Yes' : 'No'} | Tags: {p.metaTags ? 'Yes' : 'No'}</div>
                  </div>))}
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-gray-200 p-7">
              <h2 className="text-lg font-bold mb-5 text-[#010619]" style={{ fontFamily: 'Sora, sans-serif' }}>ROBOTS.TXT & SITEMAP</h2>
              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-sm font-semibold text-[#010619]">robots.txt</span>
                    <span className={`text-[11px] px-2.5 py-0.5 rounded-md font-medium ${result.robotsTxt.found ? 'Found' : 'Not found'}`}>{result.robotsTxt.found ? 'Found' : 'Not found'}</span>
                  </div>
                  {result.robotsTxt.found && (<>
                    <pre className="bg-[#010619] text-gray-300 rounded-xl p-4 text-xs overflow-x-auto max-h-32 font-mono leading-relaxed">{result.robotsTxt.content.substring(0, 500)}</pre>
                    <div className="mt-3 space-y-1.5 text-xs">
                      <div className="flex items-center gap-2"><span className={result.robotsTxt.hasSitemapRef ? 'Yes' : 'No'}>{result.robotsTxt.hasSitemapRef ? 'Yes' : 'No'}</span>Sitemap reference</div>
                      <div className="flex items-center gap-2"><span className={result.robotsTxt.googleBotAllowed ? 'Yes' : 'No'}>{result.robotsTxt.googleBotAllowed ? 'Yes' : 'No'}</span>Googlebot allowed</div>
                      <div className="flex items-center gap-2"><span className={result.robotsTxt.aiBotRules ? 'Yes' : 'No'}>{result.robotsTxt.aiBotRules ? 'Yes' : 'No'}</span>AI bot rules</div>
                    </div></>)}
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-sm font-semibold text-[#010619]">sitemap.xml</span>
                    <span className={`text-[11px] px-2.5 py-0.5 rounded-md font-medium ${result.sitemap.found ? 'Found' : 'Not found'}`}>{result.sitemap.found ? 'Found' : 'Not found'}</span>
                  </div>
                  {result.sitemap.found && (<>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
                      <div className="bg-[#010619] rounded-xl p-3 text-center"><div className="text-lg font-bold text-white">{result.sitemap.totalUrls}</div><div className="text-[11px] text-gray-400">Total URLs</div></div>
                      <div className="bg-[#010619] rounded-xl p-3 text-center"><div className="text-lg font-bold text-[#22c55e]">{result.sitemap.validUrls}</div><div className="text-[11px] text-gray-400">Valid</div></div>
                      <div className="bg-[#010619] rounded-xl p-3 text-center"><div className="text-lg font-bold text-red-400">{result.sitemap.brokenUrls}</div><div className="text-[11px] text-gray-400">Broken</div></div>
                      <div className="bg-[#010619] rounded-xl p-3 text-center"><div className="text-lg font-bold text-yellow-400">{result.sitemap.redirectUrls}</div><div className="text-[11px] text-gray-400">Redirects</div></div>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center gap-2"><span className={result.sitemap.isValidXml ? 'Yes' : 'No'}>{result.sitemap.isValidXml ? 'Yes' : 'No'}</span>Valid XML</div>
                      <div className="flex items-center gap-2"><span className={result.sitemap.hasLastmod ? 'Yes' : 'No'}>{result.sitemap.hasLastmod ? 'Yes' : 'No'}</span>Lastmod dates</div>
                    </div></>)}
                </div>
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-gray-200 p-7">
              <h2 className="text-lg font-bold mb-5 text-[#010619]" style={{ fontFamily: 'Sora, sans-serif' }}>ALL CRAWLED PAGES</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs"><thead><tr className="text-gray-400 border-b border-gray-200"><th className="text-left py-2.5 font-medium">URL</th><th className="text-left py-2.5 font-medium w-24">Score</th><th className="text-center py-2.5 font-medium w-16">Errors</th><th className="text-center py-2.5 font-medium w-16">Warnings</th><th className="text-center py-2.5 font-medium w-16">Status</th></tr></thead>
                  <tbody>{result.pages.slice(0, 20).map((page, i) => (
                    <tr key={i} className="border-b border-gray-50 hover:bg-[#5B23F6]/[0.02] transition">
                      <td className="py-2.5 text-[#5B23F6] truncate max-w-xs">{page.url.replace(result.url, '') || '/'}</td>
                      <td className="py-2.5"><div className="flex items-center gap-2"><div className="w-14 h-1.5 bg-gray-100 rounded-full"><div className={`h-1.5 rounded-full ${scoreBg(page.score)}`} style={{ width: `${page.score}%` }} /></div><span className="font-semibold">{page.score}</span></div></td>
                      <td className="py-2.5 text-center text-red-400 font-medium">{page.issues.filter(x => x.severity === 'error').length || '-'}</td>
                      <td className="py-2.5 text-center text-yellow-500 font-medium">{page.issues.filter(x => x.severity === 'warning').length || '-'}</td>
                      <td className={`py-2.5 text-center font-medium ${page.status === 200 ? 'text-[#22c55e]' : 'text-red-400'}`}>{page.status}</td>
                    </tr>))}</tbody></table>
                {result.pages.length > 20 && (<p className="text-center text-xs text-gray-400 mt-4">Showing 20 of {result.pages.length} pages</p>)}
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-gray-200 p-7">
              <h2 className="text-lg font-bold mb-1 text-[#010619]" style={{ fontFamily: 'Sora, sans-serif' }}>COMPARE WITH COMPETITOR</h2>
              <p className="text-xs text-gray-400 mb-5">Run a side-by-side audit against any competitor</p>
              <div className="flex gap-2 mb-5">
                <input type="text" value={competitorUrl} onChange={e => setCompetitorUrl(e.target.value)} placeholder="Enter competitor URL"
                  className="flex-1 px-4 py-3 rounded-lg border border-gray-200 text-sm focus:border-[#5B23F6] focus:ring-2 focus:ring-[#5B23F6]/10" disabled={comparingCompetitor} />
                <button onClick={runCompetitorAudit} disabled={comparingCompetitor || !competitorUrl.trim()} className="btn-primary px-6 py-3 text-sm">
                  {comparingCompetitor ? 'Comparing...' : 'Compare'}
                </button>
              </div>
              {competitorResult && (
                <div className="fade-in">
                  <div className="flex items-center gap-5 mb-5 text-xs">
                    <div className="flex items-center gap-2"><span className="w-3 h-3 rounded bg-[#5B23F6]" /><span className="font-medium text-[#010619]">{result.url.replace(/^https?:\/\//, '')}</span><span className="text-gray-400">(you)</span></div>
                    <div className="flex items-center gap-2"><span className="w-3 h-3 rounded bg-[#FB45B4]" /><span className="font-medium text-[#010619]">{competitorResult.url.replace(/^https?:\/\//, '')}</span><span className="text-gray-400">(competitor)</span></div>
                  </div>
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-3 py-3 border-b border-gray-200">
                      <span className="text-xs font-semibold w-28 text-[#010619]">Berry Score</span>
                      <div className="flex-1">
                        <div className="flex gap-1 items-center mb-1.5"><div className="flex-1 h-2.5 bg-gray-100 rounded-full"><div className="h-2.5 rounded-full bg-[#5B23F6]" style={{ width: `${result.berryScore}%` }} /></div><span className="text-xs font-bold text-[#5B23F6] w-8">{result.berryScore}</span></div>
                        <div className="flex gap-1 items-center"><div className="flex-1 h-2.5 bg-gray-100 rounded-full"><div className="h-2.5 rounded-full bg-[#FB45B4]" style={{ width: `${competitorResult.berryScore}%` }} /></div><span className="text-xs font-bold text-[#FB45B4] w-8">{competitorResult.berryScore}</span></div>
                      </div>
                    </div>
                    {(Object.keys(CATEGORY_META) as AuditCategory[]).map(cat => (
                      <div key={cat} className="flex items-center gap-3 py-2 border-b border-gray-50 text-xs">
                        <span className="w-28 text-gray-500 font-medium">{CATEGORY_META[cat].label}</span>
                        <span className={`w-8 text-center font-bold ${scoreColor(result.categoryScores[cat] || 0)}`}>{result.categoryScores[cat] || 0}</span>
                        <span className="text-gray-300">vs</span>
                        <span className={`w-8 text-center font-bold ${scoreColor(competitorResult.categoryScores[cat] || 0)}`}>{competitorResult.categoryScores[cat] || 0}</span>
                      </div>))}
                  </div>
                </div>)}
            </section>

            <section className="bg-gradient-to-br from-[#5B23F6] to-[#4C17E5] rounded-2xl p-10 text-center text-white">
              <h2 className="text-xl sm:text-2xl font-bold mb-2" style={{ fontFamily: 'Sora, sans-serif' }}>GET YOUR FULL PDF REPORT</h2>
              <p className="text-purple-200 text-sm mb-7">Enter your email to receive the complete audit with actionable fixes</p>
              {!emailSent ? (<>
                <div className="flex gap-2 max-w-md mx-auto">
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com"
                    className="flex-1 px-5 py-3.5 rounded-lg text-sm text-gray-900 bg-white border-0 focus:ring-2 focus:ring-[#FB45B4]" disabled={sendingEmail} />
                  <button onClick={sendReport} disabled={sendingEmail || !email.trim()}
                    className="px-6 py-3.5 bg-white text-[#5B23F6] hover:bg-[#E9E1FF] rounded-lg text-sm font-semibold transition disabled:opacity-50">
                    {sendingEmail ? 'Sending...' : 'Send Report'}
                  </button>
                </div>
                {emailError && <p className="text-red-300 text-xs mt-3">{emailError}</p>}
                <p className="text-purple-300/70 text-[11px] mt-4">Free. No spam. Report link expires in 48 hours.</p>
              </>) : (
                <div className="fade-in">
                  <div className="text-2xl sm:text-3xl md:text-4xl mb-3"></div>
                  <p className="text-xl font-bold" style={{ fontFamily: 'Sora, sans-serif' }}>Report sent to {email}</p>
                  <p className="text-purple-200 text-sm mt-2">Check your inbox. Download link expires in 48 hours.</p>
                </div>)}
            </section>
          </div>
        )}

        
            {/* Features Section - shown when no results */}
            {!result && !loading && (
              <div className="mt-8 space-y-12">
                <div className="text-center">
                  <h2 className="text-xl sm:text-2xl font-bold text-[#010619] mb-2" style={{ fontFamily: 'Sora, sans-serif' }}>WHAT BERRY CHECK ANALYZES</h2>
                  <p className="text-gray-400 text-sm" style={{ fontFamily: 'Poppins, sans-serif' }}>Comprehensive audit across 8 categories, 50+ individual checks</p>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[{icon:'',t:'Crawlability',d:'Robots.txt, sitemap, indexing'},{icon:'',t:'Meta Tags',d:'Titles, descriptions, Open Graph'},{icon:'',t:'Content Quality',d:'Word count, headings, readability'},{icon:'',t:'Links',d:'Broken links, internal linking'},{icon:'',t:'Performance',d:'Load time, page size, resources'},{icon:'',t:'HTTPS Security',d:'SSL, mixed content, redirects'},{icon:'',t:'AI Readiness',d:'Schema, structured data, AEO'},{icon:'',t:'Accessibility',d:'Alt tags, contrast, ARIA'}].map((item,i) => (
                    <div key={i} className="bg-white rounded-xl border border-gray-200 p-5 hover:border-[#5B23F6]/30 hover:shadow-sm transition">
                      <div className="text-2xl mb-2">{item.icon}</div>
                      <div className="font-semibold text-sm text-[#010619] mb-1" style={{ fontFamily: 'Sora, sans-serif' }}>{item.t}</div>
                      <div className="text-xs text-gray-400" style={{ fontFamily: 'Poppins, sans-serif' }}>{item.d}</div>
                    </div>
                  ))}
                </div>
                <div className="bg-[#010619] rounded-2xl p-8 md:p-12 text-center text-white">
                  <h3 className="text-xl font-bold mb-3" style={{ fontFamily: 'Sora, sans-serif' }}>NEED A FULL MARKETING AUDIT?</h3>
                  <p className="text-gray-400 text-sm mb-6 max-w-md mx-auto" style={{ fontFamily: 'Poppins, sans-serif' }}>Berry Check is a free tool by Superberry. For a complete marketing review with strategy recommendations, talk to our team.</p>
                  <div className="flex flex-col sm:flex-row gap-3 justify-center items-center">
                    <a href="https://superberry.io/contact/" className="btn-primary px-6 py-3 text-sm">Get a Free Sample</a>
                    <a href="https://superberry.io/pricing/" className="btn-outline px-6 py-3 text-sm text-white border-white/30 hover:bg-white/10">View Pricing</a>
                  </div>
                </div>
              </div>
            )}

        <footer className="bg-[#010619] text-white mt-16">
          <div className="max-w-6xl mx-auto px-4 py-8 md:py-12">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8 mb-10">
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#5B23F6] to-[#7c3aed] flex items-center justify-center">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="3" fill="white"/><circle cx="8" cy="14" r="3" fill="white"/><circle cx="16" cy="14" r="3" fill="white"/></svg>
                  </div>
                  <span className="font-bold text-lg" style={{ fontFamily: 'Sora, sans-serif' }}>Superberry</span>
                </div>
                <p className="text-gray-400 text-sm leading-relaxed" style={{ fontFamily: 'Poppins, sans-serif' }}>AI-powered marketing agency. Human thinking. AI-powered execution.</p>
              </div>
              <div>
                <h4 className="font-semibold text-sm mb-4" style={{ fontFamily: 'Sora, sans-serif' }}>Services</h4>
                <div className="space-y-2.5">
                  <a href="https://superberry.io/services/" className="block text-sm text-gray-400 hover:text-[#5B23F6] transition">Strategy & Growth</a>
                  <a href="https://superberry.io/services/" className="block text-sm text-gray-400 hover:text-[#5B23F6] transition">Paid Growth</a>
                  <a href="https://superberry.io/services/" className="block text-sm text-gray-400 hover:text-[#5B23F6] transition">Search Visibility</a>
                  <a href="https://superberry.io/services/" className="block text-sm text-gray-400 hover:text-[#5B23F6] transition">Content & Creative</a>
                </div>
              </div>
              <div>
                <h4 className="font-semibold text-sm mb-4" style={{ fontFamily: 'Sora, sans-serif' }}>Company</h4>
                <div className="space-y-2.5">
                  <a href="https://superberry.io/about/" className="block text-sm text-gray-400 hover:text-[#5B23F6] transition">About</a>
                  <a href="https://superberry.io/contact/" className="block text-sm text-gray-400 hover:text-[#5B23F6] transition">Contact</a>
                  <a href="https://superberry.io/pricing/" className="block text-sm text-gray-400 hover:text-[#5B23F6] transition">Pricing</a>
                  <a href="https://superberry.io/blog/" className="block text-sm text-gray-400 hover:text-[#5B23F6] transition">Blog</a>
                </div>
              </div>
              <div>
                <h4 className="font-semibold text-sm mb-4" style={{ fontFamily: 'Sora, sans-serif' }}>Free Tools</h4>
                <div className="space-y-2.5">
                  <a href="https://audit.superberry.io" className="block text-sm text-[#5B23F6] font-medium">Berry Check Audit</a>
                  <a href="https://superberry.io/free-tools/" className="block text-sm text-gray-400 hover:text-[#5B23F6] transition">AI Visibility Report</a>
                  <a href="https://superberry.io/free-tools/" className="block text-sm text-gray-400 hover:text-[#5B23F6] transition">Free Ad Review</a>
                </div>
              </div>
            </div>
            <div className="border-t border-gray-800 pt-6 flex flex-col md:flex-row items-center justify-between gap-4">
              <p className="text-xs text-gray-500" style={{ fontFamily: 'Poppins, sans-serif' }}>(c) 2026 Superberry. All rights reserved.</p>
              <div className="flex gap-4">
                <a href="https://superberry.io/privacy/" className="text-xs text-gray-500 hover:text-gray-300 transition">Privacy</a>
                <a href="https://superberry.io/terms/" className="text-xs text-gray-500 hover:text-gray-300 transition">Terms</a>
              </div>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
