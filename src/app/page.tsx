'use client';

import { useState, useEffect, useRef } from 'react';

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

const CATEGORIES = [
  { label: 'Crawlability', desc: 'Robots.txt, sitemap, indexing' },
  { label: 'Meta tags', desc: 'Titles, descriptions, Open Graph' },
  { label: 'Content', desc: 'Word count and headings' },
  { label: 'Links', desc: 'Internal links and link text' },
  { label: 'Performance', desc: 'Page load time' },
  { label: 'HTTPS', desc: 'Secure pages, mixed content' },
  { label: 'AI readiness', desc: 'ChatGPT, Perplexity, AI Overviews' },
  { label: 'Accessibility', desc: 'Image alt text' },
];

const PROGRESS = ['Connecting...', 'Crawling pages...', 'Checking meta tags...', 'Checking content...', 'Checking links...', 'Measuring load time...', 'Reading robots.txt and sitemap...', 'Checking AI readiness...', 'Writing your report...', 'Sending it to your inbox...'];

async function requestAudit(body: unknown): Promise<{ issues: number }> {
  const res = await fetch('/api/audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: 'The audit took too long. Please try again.' }));
  if (res.ok && !data.error) return data;
  throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { keepCaptcha: res.status === 400 });
}

export default function BerryCheck() {
  const [url, setUrl] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [sent, setSent] = useState<{ email: string; issues: number } | null>(null);
  const [error, setError] = useState('');
  const [captcha, setCaptcha] = useState('');
  const captchaRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);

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

  // On phones the status sits below the form, so bring it into view
  useEffect(() => {
    if (loading || sent || error) statusRef.current?.scrollIntoView({ block: 'center' });
  }, [loading, sent, error]);

  const ready = !loading && !!url.trim() && !!email.trim() && (!NEEDS_CAPTCHA || !!captcha);

  async function runAudit() {
    setLoading(true); setStep(0); setError(''); setSent(null);
    let keepCaptcha = false;
    const timer = setInterval(() => setStep(s => Math.min(s + 1, PROGRESS.length - 1)), 3000);
    try {
      const { issues } = await requestAudit({ url: url.trim(), email: email.trim(), recaptchaToken: captcha });
      setSent({ email: email.trim(), issues });
    } catch (err) {
      keepCaptcha = err instanceof Error && 'keepCaptcha' in err && !!err.keepCaptcha;
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      clearInterval(timer);
      setLoading(false);
      if (!keepCaptcha) {
        setCaptcha('');
        try { window.grecaptcha?.reset(); } catch { /* captcha not on the page */ }
      }
    }
  }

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
          <p className="text-paper text-base mb-8 max-w-xl mx-auto">Berry Check looks at your SEO, speed, content, links and AI search readiness. Your full report comes by email, with what to fix first.</p>
          <form className="max-w-2xl mx-auto" onSubmit={e => { e.preventDefault(); if (ready) runAudit(); }}>
            <div className="grid sm:grid-cols-2 gap-3 text-left">
              <label className="text-sm font-medium">Website
                <input type="text" inputMode="url" autoComplete="url" autoCapitalize="none" required value={url} onChange={e => setUrl(e.target.value)} placeholder="yourbrand.com" disabled={loading}
                  className="mt-1.5 w-full px-5 py-3.5 rounded-xl bg-white text-ink text-base font-normal placeholder:text-muted" />
              </label>
              <label className="text-sm font-medium">Work email
                <input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@yourbrand.com" disabled={loading}
                  className="mt-1.5 w-full px-5 py-3.5 rounded-xl bg-white text-ink text-base font-normal placeholder:text-muted" />
              </label>
            </div>
            <div ref={captchaRef} className="captcha flex justify-center my-5" />
            <button type="submit" disabled={!ready} className="btn btn-lime w-full sm:w-auto px-10 py-3.5 text-base">{loading ? 'Checking your site...' : 'Email me my free audit'}</button>
            <p className="text-xs text-line mt-4 max-w-md mx-auto">We send the report to this address, so please use a real one. We may follow up about your audit. See our <a href={`${SITE}/privacy/`} className="underline hover:text-lime">privacy policy</a>.</p>
          </form>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-4 py-10">
        <div ref={statusRef}>
          {loading && (
            <div className="text-center py-16" role="status">
              <div className="spinner mx-auto mb-5" />
              <p className="text-sm font-medium">{PROGRESS[step]}</p>
              <p className="text-xs text-muted mt-2">This can take up to a minute. Please keep this page open.</p>
            </div>
          )}

          {error && <div role="alert" className="bg-bad-soft border border-bad rounded-xl p-5 text-center text-sm text-bad mb-8">{error}</div>}

          {sent && (
            <div role="status" className="card p-6 sm:p-10 mb-10 text-center">
              <h2 className="display text-3xl mb-3">Check your inbox</h2>
              <p className="text-base max-w-lg mx-auto">We found <strong className="font-semibold">{sent.issues} {sent.issues === 1 ? 'issue' : 'issues'}</strong> to look at. Your full report is on its way to <strong className="font-semibold break-words">{sent.email}</strong>.</p>
              <p className="text-sm text-muted mt-3 max-w-lg mx-auto">Not there in five minutes? Look in spam or promotions. If the address is wrong, correct it above and run the audit again.</p>
              <a href={`${WHATSAPP}${encodeURIComponent('Hi Superberry, I ran a Berry Check audit and want help with the fixes.')}`} target="_blank" rel="noopener" className="btn btn-primary px-6 py-3 text-sm mt-6">Get help with the fixes</a>
            </div>
          )}
        </div>

        {!loading && (
          <div className="space-y-12">
            <div>
              <h2 className="display text-3xl mb-6">What Berry Check looks at</h2>
              <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-8 gap-y-6">
                {CATEGORIES.map(cat => (
                  <div key={cat.label} className="border-t-2 border-ink pt-3">
                    <dt className="font-semibold text-sm">{cat.label}</dt>
                    <dd className="text-sm text-muted mt-1">{cat.desc}</dd>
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
