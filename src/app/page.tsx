'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import type { SiteAudit, AuditCategory } from '@/lib/crawler';

declare global {
  interface Window {
    grecaptcha?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => number;
      reset: () => void;
    };
  }
}

const SITE = 'https://superberry.io';
const NAV: [string, string][] = [['Services', '/services/'], ['Company', '/about/'], ['Pricing', '/pricing/'], ['Resources', '/blog/']];
const LOGO = `${SITE}/wp-content/uploads/2026/11/superberry-wordmark-420.webp`;
const WHATSAPP = 'https://wa.me/918639555403?text=';
// Public site key. The secret key lives in Vercel as RECAPTCHA_SECRET_KEY.
const RECAPTCHA_SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || '6LcLjzUuAAAAAC43t-ozTmeAr_WqPD2ug0tYjyxd';
const NEEDS_CAPTCHA = process.env.NODE_ENV === 'production';

const CATEGORY_META: Record<AuditCategory, { label: string; desc: string }> = {
  'crawlability': { label: 'Crawlability', desc: 'Robots.txt, sitemap, indexing' },
  'meta-tags': { label: 'Meta tags', desc: 'Titles, descriptions, Open Graph' },
  'content': { label: 'Content', desc: 'Word count and headings' },
  'links': { label: 'Links', desc: 'Internal links and link text' },
  'performance': { label: 'Performance', desc: 'Page load time' },
  'https': { label: 'HTTPS', desc: 'Secure pages, mixed content' },
  'ai-readiness': { label: 'AI readiness', desc: 'ChatGPT, Perplexity, AI Overviews' },
  'accessibility': { label: 'Accessibility', desc: 'Image alt text' },
};
const CATEGORIES = Object.keys(CATEGORY_META) as AuditCategory[];

const PROGRESS = ['Connecting...', 'Crawling pages...', 'Checking meta tags...', 'Checking content...', 'Checking links...', 'Measuring load time...', 'Reading robots.txt and sitemap...', 'Checking AI readiness...', 'Calculating your score...'];

// Colourblind-safe scale: violet = good, yellow = needs work, pink = poor. A text label always goes with it.
const scoreHex = (s: number) => (s >= 80 ? '#5854B5' : s >= 60 ? '#EAB308' : '#C2185B');
const scoreInk = (s: number) => (s >= 80 ? '#5854B5' : s >= 60 ? '#856000' : '#C2185B');
const scoreLabel = (s: number) => (s >= 80 ? 'Good' : s >= 60 ? 'Needs work' : 'Poor');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const domainOf = (u: string) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');
const pathOf = (u: string, base: string) => u.replace(base, '') || '/';

async function post(path: string, body: unknown) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: 'The audit took too long. Try "Single page" instead.' }));
  if (!res.ok || data.error) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}
const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Please try again.');

export default function BerryCheck() {
  const [url, setUrl] = useState('');
  const [mode, setMode] = useState<'site' | 'page'>('site');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<SiteAudit | null>(null);
  const [error, setError] = useState('');
  const [openCategory, setOpenCategory] = useState<AuditCategory | null>(null);
  const [openIssue, setOpenIssue] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [emailState, setEmailState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [emailError, setEmailError] = useState('');
  const [rivalUrl, setRivalUrl] = useState('');
  const [rival, setRival] = useState<SiteAudit | null>(null);
  const [rivalError, setRivalError] = useState('');
  const [comparing, setComparing] = useState(false);
  const [captcha, setCaptcha] = useState('');
  const [token, setToken] = useState('');
  const [auditSig, setAuditSig] = useState('');
  const captchaRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  // Prefill from ?url= and ?email=, then clear them so the email is not kept in history or analytics
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const u = p.get('url');
    const e = p.get('email');
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (u) setUrl(u);
    if (e) setEmail(e);
    if (u || e) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  useEffect(() => {
    if (!NEEDS_CAPTCHA) return;
    const timer = setInterval(() => {
      const box = captchaRef.current;
      if (!window.grecaptcha?.render || !box) return;
      clearInterval(timer);
      if (box.childNodes.length) return;
      window.grecaptcha.render(box, {
        sitekey: RECAPTCHA_SITE_KEY,
        callback: (t: string) => setCaptcha(t),
        'expired-callback': () => setCaptcha(''),
      });
    }, 300);
    return () => clearInterval(timer);
  }, []);

  // On phones the results sit below the form, so bring progress, errors and results into view
  useEffect(() => {
    if (loading || result || error) mainRef.current?.scrollIntoView({ block: 'start' });
  }, [loading, result, error]);

  const ready = !loading && !!url.trim() && (!NEEDS_CAPTCHA || !!captcha);

  const runAudit = useCallback(async () => {
    setLoading(true); setStep(0); setError(''); setResult(null);
    setOpenCategory(null); setOpenIssue(null);
    setEmailState('idle'); setEmailError(''); setRival(null); setRivalError('');
    const timer = setInterval(() => setStep(s => Math.min(s + 1, PROGRESS.length - 1)), 3000);
    try {
      const { compareToken, auditSig: sig, ...audit } = await post('/api/audit', { url: url.trim(), mode, maxPages: 15, recaptchaToken: captcha });
      setToken(compareToken || ''); setAuditSig(sig || ''); setResult(audit);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      clearInterval(timer);
      setLoading(false); setCaptcha('');
      try { window.grecaptcha?.reset(); } catch { /* captcha not on the page */ }
    }
  }, [url, mode, captcha]);

  const runCompare = useCallback(async () => {
    setComparing(true); setRivalError('');
    try {
      setRival(await post('/api/audit', { url: rivalUrl.trim(), mode: 'site', maxPages: 15, compareToken: token }));
    } catch (err) {
      setRivalError(messageOf(err));
    } finally { setComparing(false); }
  }, [rivalUrl, token]);

  const sendReport = useCallback(async () => {
    setEmailState('sending'); setEmailError('');
    try {
      await post('/api/send-report', { email: email.trim(), auditData: result, auditSig, token });
      setEmailState('sent');
    } catch (err) {
      setEmailError(messageOf(err)); setEmailState('idle');
    }
  }, [email, result, auditSig, token]);

  const issuesIn = (cat: AuditCategory) => result?.issues.filter(i => i.category === cat) || [];

  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <a href={SITE}><img src={LOGO} alt="Superberry" width={157} height={34} /></a>
          <nav aria-label="Main" className="hidden md:flex items-center gap-7 text-sm">
            {NAV.map(([text, href]) => <a key={href} href={`${SITE}${href}`} className="hover:text-berry">{text}</a>)}
          </nav>
          <a href={`${SITE}/contact/`} className="btn btn-primary hidden md:inline-flex px-5 py-2.5 text-sm">Contact us</a>
          <details className="menu md:hidden relative">
            <summary aria-label="Menu" className="flex w-11 h-11 items-center justify-center rounded-lg bg-ink text-white cursor-pointer">
              <svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" /></svg>
            </summary>
            <nav aria-label="Main" className="absolute right-0 top-full mt-2 z-50 w-56 bg-white border border-line rounded-xl p-2 shadow-lg">
              {NAV.map(([text, href]) => <a key={href} href={`${SITE}${href}`} className="block px-4 py-3 text-base rounded-lg hover:bg-mist">{text}</a>)}
              <a href={`${SITE}/contact/`} className="btn btn-primary w-full mt-1 px-4 py-3 text-base">Contact us</a>
            </nav>
          </details>
        </div>
      </header>

      <section className="px-4 pt-6">
        <div className="max-w-6xl mx-auto bg-ink text-white rounded-3xl px-5 sm:px-10 py-12 sm:py-16 text-center on-dark">
          <h1 className="display text-4xl sm:text-6xl mb-4">Free SEO and AI search website audit</h1>
          <p className="text-paper text-base mb-8 max-w-xl mx-auto">Berry Check looks at your SEO, speed, content, links and AI search readiness. See what to fix first.</p>
          <form className="max-w-2xl mx-auto" onSubmit={e => { e.preventDefault(); if (ready) runAudit(); }}>
            <div className="flex flex-col sm:flex-row gap-2 mb-4">
              <input type="text" inputMode="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="example.com" aria-label="Your website address" disabled={loading}
                className="flex-1 min-w-0 px-5 py-3.5 rounded-xl bg-white text-ink text-base placeholder:text-muted" />
              <button type="submit" disabled={!ready} className="btn btn-lime px-7 py-3.5 text-base">{loading ? 'Checking...' : 'Run free audit'}</button>
            </div>
            <div className="flex flex-wrap items-center gap-2 justify-center">
              {(['site', 'page'] as const).map(m => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
                  className={`px-4 min-h-11 rounded-lg text-sm font-medium border ${mode === m ? 'bg-white text-ink border-white' : 'border-white/40 text-white hover:border-white'}`}>
                  {m === 'site' ? 'Whole site' : 'Single page'}
                </button>
              ))}
              <span className="text-xs text-line">Up to 15 pages. No sign-up.</span>
            </div>
            <div ref={captchaRef} className="captcha flex justify-center mt-5" />
          </form>
        </div>
      </section>

      <main ref={mainRef} className="max-w-6xl mx-auto px-4 py-10">
        {loading && (
          <div className="text-center py-16" role="status">
            <div className="spinner mx-auto mb-5" />
            <p className="text-sm font-medium">{PROGRESS[step]}</p>
            <p className="text-xs text-muted mt-2">This can take up to a minute</p>
          </div>
        )}

        {error && <div role="alert" className="bg-bad-soft border border-bad rounded-xl p-5 text-center text-sm text-bad mb-8">{error}</div>}

        {result && !loading && (
          <div className="space-y-6">
            <section className="card p-6 sm:p-8">
              <p className="text-sm mb-6"><strong className="font-semibold">{domainOf(result.url)}</strong> <span className="text-muted">({plural(result.pagesCrawled, 'page')} checked)</span></p>
              <div className="flex flex-col sm:flex-row items-center gap-8">
                <svg width="150" height="150" viewBox="0 0 130 130" className="shrink-0" role="img" aria-label={`Score ${result.berryScore} of 100, ${scoreLabel(result.berryScore)}`}>
                  <circle cx="65" cy="65" r="52" fill="none" stroke="#E8E5E2" strokeWidth="9" />
                  <circle cx="65" cy="65" r="52" fill="none" stroke={scoreHex(result.berryScore)} strokeWidth="9" strokeLinecap="round" strokeDasharray="327" strokeDashoffset={327 - 3.27 * result.berryScore} className="score-ring" transform="rotate(-90 65 65)" />
                  <text x="65" y="70" textAnchor="middle" fill="#1E1E1E" fontSize="36" fontFamily="Anton, sans-serif">{result.berryScore}</text>
                  <text x="65" y="88" textAnchor="middle" fill="#5F5B57" fontSize="10">{scoreLabel(result.berryScore)}</text>
                </svg>
                <div className="flex-1 grid grid-cols-2 lg:grid-cols-4 gap-3 w-full">
                  <Stat n={result.summary.errors} label="Errors" color="#C2185B" />
                  <Stat n={result.summary.warnings} label="Warnings" color="#856000" />
                  <Stat n={result.summary.notices} label="Notices" color="#45419A" />
                  <Stat n={result.summary.passed} label="Passed" color="#1E1E1E" />
                </div>
              </div>
            </section>

            <section className="card p-6 sm:p-8">
              <Heading note="Select a category to see its issues">Category scores</Heading>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {CATEGORIES.map(cat => {
                  const score = result.categoryScores[cat] || 0;
                  const errors = issuesIn(cat).filter(i => i.severity === 'error').length;
                  const warnings = issuesIn(cat).filter(i => i.severity === 'warning').length;
                  const parts = [errors && plural(errors, 'error'), warnings && plural(warnings, 'warning')].filter(Boolean);
                  const open = openCategory === cat;
                  return (
                    <button key={cat} type="button" aria-expanded={open} onClick={() => setOpenCategory(open ? null : cat)}
                      className={`category-card text-left rounded-xl border-2 p-4 ${open ? 'border-berry bg-berry-soft' : 'border-line'}`}>
                      <div className="text-xs font-medium text-muted">{CATEGORY_META[cat].label}</div>
                      <div className="text-2xl font-bold mt-1" style={{ color: scoreInk(score) }}>{score}</div>
                      <Bar value={score} color={scoreHex(score)} />
                      <div className="text-xs mt-2">{parts.join(', ') || (score >= 80 ? 'All good' : scoreLabel(score))}</div>
                    </button>
                  );
                })}
              </div>
              {openCategory && (
                <div className="mt-4 bg-berry-soft rounded-xl p-5">
                  <h3 className="font-semibold text-sm mb-3">{CATEGORY_META[openCategory].label}</h3>
                  {issuesIn(openCategory).length === 0 && <p className="text-xs">No page issues found here.{openCategory === 'ai-readiness' && ' See the AI search readiness checks below.'}</p>}
                  <ul className="space-y-2.5">
                    {issuesIn(openCategory).map(issue => (
                      <li key={issue.id} className="flex items-center gap-2.5 text-xs">
                        <Severity level={issue.severity} /><span>{issue.title}</span>
                        <span className="ml-auto whitespace-nowrap">{plural(issue.count || 1, 'page')}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section className="card p-6 sm:p-8">
              <Heading note={result.issues.length ? `${result.issues.length} in total. Select one to see the fix.` : 'Nothing to fix on the pages we checked.'}>Issues found</Heading>
              <div className="divide-y divide-line">
                {result.issues.map(issue => {
                  const open = openIssue === issue.id;
                  const affected = issue.affectedPages || [];
                  return (
                    <div key={issue.id}>
                      <button type="button" aria-expanded={open} className="issue-row w-full text-left flex items-start gap-3 py-3.5" onClick={() => setOpenIssue(open ? null : issue.id)}>
                        <span className="w-16 shrink-0 pt-0.5"><Severity level={issue.severity} /></span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium">{issue.title}</span>
                          <span className="block text-xs text-muted mt-0.5">{issue.description}</span>
                        </span>
                        <span className="text-xs text-muted whitespace-nowrap">{plural(issue.count || 1, 'page')}</span>
                      </button>
                      {open && (
                        <div className="bg-mist rounded-xl p-4 mb-3 text-xs">
                          <p className="mb-3"><strong className="font-semibold">How to fix:</strong> {issue.howToFix}</p>
                          <ul className="space-y-1.5">
                            {affected.slice(0, 10).map(p => <li key={p} className="text-berry-dark break-all">{pathOf(p, result.url)}</li>)}
                            {affected.length > 10 && <li className="text-muted">and {affected.length - 10} more</li>}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="card p-6 sm:p-8">
              <Heading note="How ready your site is for ChatGPT, Perplexity, Gemini and Google AI Overviews">AI search readiness: {result.aiReadiness.score}/100</Heading>
              <ul className="grid sm:grid-cols-2 gap-3">
                {result.aiReadiness.checks.map(c => (
                  <li key={c.name} className="bg-mist rounded-lg p-3 flex items-start gap-3 text-xs">
                    <YesNo ok={c.passed} /><span><span className="block font-medium">{c.name}</span><span className="text-muted">{c.detail}</span></span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="card p-6 sm:p-8">
              <Heading note="Based on the links and tags on your home page">Social profiles</Heading>
              <ul className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-3 gap-3">
                {result.socialPresence.platforms.map(p => (
                  <li key={p.name} className="border border-line rounded-xl p-3 sm:p-4 flex items-center gap-2 sm:gap-3 text-sm">
                    <YesNo ok={p.found} /><span><span className="block font-medium">{p.name}</span><span className="text-xs text-muted">{p.found ? 'Linked' : 'Not linked'}</span></span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="card p-6 sm:p-8">
              <Heading>Robots.txt and sitemap</Heading>
              <div className="grid md:grid-cols-2 gap-6 text-xs">
                <div className="min-w-0 space-y-2">
                  <Check ok={result.robotsTxt.found} label="robots.txt found" />
                  {result.robotsTxt.found && (<>
                    <Check ok={result.robotsTxt.hasSitemapRef} label="Points to a sitemap" />
                    <Check ok={result.robotsTxt.googleBotAllowed} label="Googlebot allowed" />
                    <Check ok={result.robotsTxt.aiBotRules} label="AI bot rules" />
                    <pre className="bg-ink text-paper rounded-xl p-4 overflow-auto max-h-40 whitespace-pre-wrap break-all">{result.robotsTxt.content.substring(0, 500)}</pre>
                  </>)}
                </div>
                <div className="min-w-0 space-y-2">
                  <Check ok={result.sitemap.found} label="Sitemap found" />
                  {result.sitemap.found && (<>
                    <Check ok={result.sitemap.isValidXml} label="Valid XML" />
                    <Check ok={result.sitemap.hasLastmod} label="Last modified dates" />
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Stat n={result.sitemap.totalUrls} label="URLs listed" color="#1E1E1E" />
                      <Stat n={result.sitemap.validUrls} label="Working" color="#5854B5" />
                      <Stat n={result.sitemap.brokenUrls} label="Broken" color="#C2185B" />
                      <Stat n={result.sitemap.redirectUrls} label="Redirecting" color="#856000" />
                    </div>
                    {result.sitemap.totalUrls > 20 && <p className="text-muted">Working, broken and redirecting are estimates from the first 20 URLs.</p>}
                  </>)}
                </div>
              </div>
            </section>

            <section className="card p-6 sm:p-8">
              <Heading>Pages checked</Heading>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="text-muted border-b border-line text-left"><th className="py-2.5 font-medium">Page</th><th className="font-medium w-12 sm:w-28">Score</th><th className="font-medium w-12 sm:w-16">Errors</th><th className="font-medium w-20 hidden sm:table-cell">Warnings</th><th className="font-medium w-11 sm:w-16">Status</th></tr></thead>
                  <tbody>{result.pages.map(page => (
                    <tr key={page.url} className="border-b border-paper">
                      <td className="py-2.5 pr-3 break-all">{pathOf(page.url, result.url)}</td>
                      <td><div className="flex items-center gap-2 sm:pr-4"><div className="hidden sm:block flex-1"><Bar value={page.score} color={scoreHex(page.score)} /></div><span className="font-semibold">{page.score}</span></div></td>
                      <td>{page.issues.filter(x => x.severity === 'error').length}</td>
                      <td className="hidden sm:table-cell">{page.issues.filter(x => x.severity === 'warning').length}</td>
                      <td className={page.status === 200 ? '' : 'text-bad font-semibold'}>{page.status}</td>
                    </tr>))}</tbody>
                </table>
              </div>
            </section>

            <section className="card p-6 sm:p-8">
              <Heading note="We run the same checks on their site">Compare with a competitor</Heading>
              <form className="flex flex-col sm:flex-row gap-2" onSubmit={e => { e.preventDefault(); if (rivalUrl.trim() && !comparing) runCompare(); }}>
                <input type="text" inputMode="url" value={rivalUrl} onChange={e => setRivalUrl(e.target.value)} placeholder="competitor.com" aria-label="Competitor website address" disabled={comparing}
                  className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-muted text-base" />
                <button type="submit" disabled={comparing || !rivalUrl.trim() || !token} className="btn btn-primary px-6 py-3 text-sm">{comparing ? 'Comparing...' : 'Compare'}</button>
              </form>
              {rivalError && <p role="alert" className="text-xs text-bad mt-3">{rivalError}</p>}
              {rival && (
                <div className="mt-6 text-xs">
                  <div className="flex flex-wrap gap-5 mb-3">
                    <span className="flex items-center gap-2"><span className="w-3 h-3 rounded bg-berry" />{domainOf(result.url)} (you)</span>
                    <span className="flex items-center gap-2"><span className="w-3 h-3 rounded bg-ink" />{domainOf(rival.url)}</span>
                  </div>
                  {[{ label: 'Overall score', a: result.berryScore, b: rival.berryScore }, ...CATEGORIES.map(cat => ({ label: CATEGORY_META[cat].label, a: result.categoryScores[cat] || 0, b: rival.categoryScores[cat] || 0 }))].map((row, i) => (
                    <div key={row.label} className={`flex items-center gap-3 py-2.5 border-t border-line ${i === 0 ? 'font-semibold' : ''}`}>
                      <span className="w-24 shrink-0">{row.label}</span>
                      <div className="flex-1 space-y-1">
                        <div className="flex gap-2 items-center"><Bar value={row.a} color="#5854B5" /><span className="w-7 text-right text-berry font-semibold">{row.a}</span></div>
                        <div className="flex gap-2 items-center"><Bar value={row.b} color="#1E1E1E" /><span className="w-7 text-right font-semibold">{row.b}</span></div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-ink rounded-3xl p-8 sm:p-12 text-center text-white on-dark">
              {emailState === 'sent' ? (
                <div role="status"><h2 className="display text-3xl mb-2">Report sent</h2><p className="text-paper text-sm">Check the inbox for {email}.</p></div>
              ) : (<>
                <h2 className="display text-3xl mb-2">Get the full report by email</h2>
                <p className="text-paper text-sm mb-7">Your scores, the issues and how to fix each one</p>
                <form className="flex flex-col sm:flex-row gap-2 max-w-lg mx-auto" onSubmit={e => { e.preventDefault(); if (email.trim() && emailState === 'idle') sendReport(); }}>
                  <input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" aria-label="Your email" disabled={emailState === 'sending'}
                    className="flex-1 min-w-0 px-5 py-3.5 rounded-xl text-base text-ink bg-white" />
                  <button type="submit" disabled={emailState === 'sending' || !email.trim()} className="btn btn-lime px-6 py-3.5 text-sm">{emailState === 'sending' ? 'Sending...' : 'Send my report'}</button>
                </form>
                {emailError && <p role="alert" className="text-lime text-sm mt-3">{emailError}</p>}
              </>)}
            </section>
          </div>
        )}

        {!result && !loading && (
          <div className="space-y-12">
            <div>
              <h2 className="display text-3xl mb-6">What Berry Check looks at</h2>
              <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-8 gap-y-6">
                {CATEGORIES.map(cat => (
                  <div key={cat} className="border-t-2 border-ink pt-3">
                    <dt className="font-semibold text-sm">{CATEGORY_META[cat].label}</dt>
                    <dd className="text-sm text-muted mt-1">{CATEGORY_META[cat].desc}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="bg-lime rounded-3xl p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <h2 className="display text-3xl mb-2">Want a person to review it?</h2>
                <p className="text-sm max-w-md">The tool finds the issues. Our team tells you which ones cost you leads, then fixes them.</p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                <a href={`${SITE}/contact/`} className="btn bg-ink text-white hover:bg-berry px-6 py-3 text-sm">Book a review</a>
                <a href={`${WHATSAPP}${encodeURIComponent('Hi Superberry, I used Berry Check and have a question.')}`} target="_blank" rel="noopener" className="btn border-2 border-ink hover:bg-white px-6 py-3 text-sm">Chat on WhatsApp</a>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="bg-ink text-white on-dark">
        <div className="max-w-6xl mx-auto px-4 py-12 grid grid-cols-2 md:grid-cols-4 gap-8">
          <div className="col-span-2 md:col-span-1">
            <p className="font-semibold text-lg mb-2">Superberry</p>
            <p className="text-sm text-line">AI marketing agency for growing brands.</p>
          </div>
          <FooterCol title="Services" links={[['Strategy and growth', '/services/growth-marketing-strategy/'], ['Paid growth', '/services/ads-management/'], ['Search visibility', '/services/ai-seo-services/'], ['Content and creative', '/services/ai-ad-videos/']]} />
          <FooterCol title="Company" links={[['About', '/about/'], ['Contact', '/contact/'], ['Pricing', '/pricing/'], ['Blog', '/blog/']]} />
          <FooterCol title="More" links={[['Free tools', '/free-tools/'], ['Case studies', '/case-studies/'], ['Privacy', '/privacy/'], ['Terms', '/terms/']]} />
        </div>
        <p className="border-t border-white/20 pt-5 pb-24 md:pb-5 text-center text-xs text-line">© Superberry. All rights reserved.</p>
      </footer>

      <a href={`${WHATSAPP}${encodeURIComponent('Hi Superberry, I have a question about my website audit.')}`} target="_blank" rel="noopener"
        aria-label="WhatsApp us" className="btn btn-primary fixed bottom-5 right-5 z-40 max-sm:w-13 max-sm:h-13 max-sm:rounded-full sm:px-5 sm:py-3 text-sm shadow-lg">
        <svg className="sm:hidden" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.1A9 9 0 1 0 12 3zM8.5 10.5h7M8.5 14h4.5" /></svg>
        <span className="hidden sm:inline">WhatsApp us</span>
      </a>
    </div>
  );
}

function Heading({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <div className="mb-5">
      <h2 className="display text-2xl">{children}</h2>
      {note && <p className="text-sm text-muted mt-1">{note}</p>}
    </div>
  );
}

function Severity({ level }: { level: 'error' | 'warning' | 'notice' }) {
  const look = { error: 'bg-bad text-white', warning: 'bg-mid text-ink', notice: 'bg-berry-soft text-berry-dark border border-berry' }[level];
  const text = { error: 'Error', warning: 'Warning', notice: 'Notice' }[level];
  return <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${look}`}>{text}</span>;
}

function YesNo({ ok }: { ok: boolean }) {
  return <span role="img" aria-label={ok ? 'Yes' : 'No'} className={`inline-flex shrink-0 w-5 h-5 rounded-full text-white text-[11px] font-bold items-center justify-center ${ok ? 'bg-berry' : 'bg-bad'}`}>{ok ? '✓' : '✕'}</span>;
}

function Check({ ok, label }: { ok: boolean; label: string }) {
  return <p className="flex items-center gap-2"><YesNo ok={ok} />{label}</p>;
}

function Bar({ value, color }: { value: number; color: string }) {
  return <div className="w-full h-1.5 mt-1 bg-paper rounded-full"><div className="h-1.5 rounded-full" style={{ width: `${value}%`, background: color }} /></div>;
}

function Stat({ n, label, color }: { n: number; label: string; color: string }) {
  return (
    <div className="bg-mist rounded-xl p-4 text-center">
      <div className="text-2xl font-bold" style={{ color }}>{n}</div>
      <div className="text-xs text-muted mt-1">{label}</div>
    </div>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h3 className="font-semibold text-sm mb-3">{title}</h3>
      <ul>
        {links.map(([text, href]) => <li key={href}><a href={`${SITE}${href}`} className="block py-2 text-sm text-line hover:text-lime">{text}</a></li>)}
      </ul>
    </div>
  );
}
