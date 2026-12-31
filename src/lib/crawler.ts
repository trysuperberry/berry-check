import * as cheerio from 'cheerio';

export interface PageAudit {
  url: string;
  status: number;
  redirectUrl?: string;
  loadTime: number;
  title: string;
  titleLength: number;
  metaDescription: string;
  metaDescriptionLength: number;
  h1Tags: string[];
  h2Tags: string[];
  h3Tags: string[];
  wordCount: number;
  images: { src: string; alt: string; hasAlt: boolean }[];
  imagesWithoutAlt: number;
  internalLinks: { href: string; text: string }[];
  externalLinks: { href: string; text: string }[];
  brokenLinks: string[];
  hasCanonical: boolean;
  canonicalUrl: string;
  hasViewport: boolean;
  hasCharset: boolean;
  ogTags: { property: string; content: string }[];
  twitterCards: { name: string; content: string }[];
  schemaMarkup: object[];
  hasHreflang: boolean;
  httpToHttps: boolean;
  mixedContent: boolean;
  issues: AuditIssue[];
  score: number;
}

export interface AuditIssue {
  id: string;
  category: AuditCategory;
  severity: 'error' | 'warning' | 'notice';
  title: string;
  description: string;
  howToFix: string;
  affectedPages?: string[];
  count?: number;
}

export type AuditCategory =
  | 'crawlability'
  | 'meta-tags'
  | 'content'
  | 'links'
  | 'performance'
  | 'https'
  | 'ai-readiness'
  | 'accessibility';

export interface SiteAudit {
  url: string;
  auditDate: string;
  pagesCrawled: number;
  berryScore: number;
  categoryScores: Record<AuditCategory, number>;
  summary: { errors: number; warnings: number; notices: number; passed: number };
  issues: AuditIssue[];
  pages: PageAudit[];
  robotsTxt: RobotsTxtResult;
  sitemap: SitemapResult;
  socialPresence: SocialPresence;
  aiReadiness: AIReadinessResult;
}

export interface RobotsTxtResult {
  found: boolean;
  content: string;
  hasSitemapRef: boolean;
  googleBotAllowed: boolean;
  aiBotRules: boolean;
  criticalPagesBlocked: boolean;
  issues: string[];
}

export interface SitemapResult {
  found: boolean;
  url: string;
  totalUrls: number;
  validUrls: number;
  brokenUrls: number;
  redirectUrls: number;
  hasLastmod: boolean;
  isValidXml: boolean;
  issues: string[];
}

export interface SocialPresence {
  platforms: {
    name: string;
    found: boolean;
    linkOnSite: boolean;
    metaTags: boolean;
    url?: string;
  }[];
}

export interface AIReadinessResult {
  score: number;
  checks: { name: string; passed: boolean; detail: string }[];
}

const USER_AGENT = 'BerryCheck/1.0 (+https://audit.superberry.io)';

// Collect every @type in JSON-LD, including @graph arrays and nested objects
function schemaTypes(data: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(data)) {
    for (const d of data) schemaTypes(d, out);
    return out;
  }
  if (data && typeof data === 'object') {
    const t = (data as Record<string, unknown>)['@type'];
    if (typeof t === 'string') out.add(t);
    else if (Array.isArray(t)) {
      for (const x of t) if (typeof x === 'string') out.add(x);
    }
    for (const v of Object.values(data as Record<string, unknown>)) {
      if (v && typeof v === 'object') schemaTypes(v, out);
    }
  }
  return out;
}
const TIMEOUT = 5000;
const CRAWL_DELAY = 200;
// Stop adding pages after this, so the audit always finishes inside the 60 second server limit
const CRAWL_BUDGET = 25000;

function quickFetch(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(4000), ...init });
}

async function fetchPage(url: string): Promise<{ html: string; status: number; redirectUrl?: string; loadTime: number }> {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT);

    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'follow',
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    const html = await response.text();
    const loadTime = Date.now() - start;
    const redirectUrl = response.url !== url ? response.url : undefined;

    return { html, status: response.status, redirectUrl, loadTime };
  } catch {
    return { html: '', status: 0, loadTime: Date.now() - start };
  }
}

function normalizeUrl(base: string, href: string): string | null {
  try {
    const url = new URL(href, base);
    url.hash = '';
    url.search = '';
    return url.href;
  } catch {
    return null;
  }
}

function isInternalLink(baseHost: string, href: string): boolean {
  try {
    const url = new URL(href);
    return url.hostname === baseHost || url.hostname === `www.${baseHost}` || `www.${url.hostname}` === baseHost;
  } catch {
    return false;
  }
}

export function auditPage(url: string, html: string, status: number, loadTime: number): PageAudit {
  const $ = cheerio.load(html);
  const issues: AuditIssue[] = [];

  // Title
  const title = $('title').first().text().trim();
  const titleLength = title.length;

  // Meta description
  const metaDescription = $('meta[name="description"]').attr('content')?.trim() || '';
  const metaDescriptionLength = metaDescription.length;

  // Headings
  const h1Tags = $('h1').map((_, el) => $(el).text().trim()).get();
  const h2Tags = $('h2').map((_, el) => $(el).text().trim()).get();
  const h3Tags = $('h3').map((_, el) => $(el).text().trim()).get();

  // Word count
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
  const wordCount = bodyText.split(/\s+/).filter(w => w.length > 0).length;

  // Images
  const images = $('img').map((_, el) => ({
    src: $(el).attr('src') || '',
    alt: $(el).attr('alt') || '',
    hasAlt: $(el).attr('alt') !== undefined && $(el).attr('alt')!.trim().length > 0,
  })).get();
  const imagesWithoutAlt = images.filter(img => !img.hasAlt).length;

  // Links
  const baseUrl = new URL(url);
  const internalLinks: { href: string; text: string }[] = [];
  const externalLinks: { href: string; text: string }[] = [];

  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const text = $(el).text().trim();
    if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return;

    const fullUrl = normalizeUrl(url, href);
    if (!fullUrl) return;

    if (isInternalLink(baseUrl.hostname, fullUrl)) {
      internalLinks.push({ href: fullUrl, text });
    } else {
      externalLinks.push({ href: fullUrl, text });
    }
  });

  // Canonical
  const canonicalUrl = $('link[rel="canonical"]').attr('href') || '';
  const hasCanonical = canonicalUrl.length > 0;

  // Viewport
  const hasViewport = $('meta[name="viewport"]').length > 0;

  // Charset
  const hasCharset = $('meta[charset]').length > 0 || $('meta[http-equiv="Content-Type"]').length > 0;

  // OG tags
  const ogTags = $('meta[property^="og:"]').map((_, el) => ({
    property: $(el).attr('property') || '',
    content: $(el).attr('content') || '',
  })).get();

  // Twitter cards
  const twitterCards = $('meta[name^="twitter:"]').map((_, el) => ({
    name: $(el).attr('name') || '',
    content: $(el).attr('content') || '',
  })).get();

  // Schema markup
  const schemaMarkup: object[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).html() || '{}');
      schemaMarkup.push(data);
    } catch { /* skip invalid */ }
  });

  // Hreflang
  const hasHreflang = $('link[rel="alternate"][hreflang]').length > 0;

  // Mixed content check
  const mixedContent = url.startsWith('https://') && (
    $('img[src^="http://"]').length > 0 ||
    $('script[src^="http://"]').length > 0 ||
    $('link[href^="http://"]').length > 0
  );

  // HTTPS redirect
  const httpToHttps = url.startsWith('https://');

  // --- ISSUE DETECTION ---

  // Meta tags issues
  if (!title) {
    issues.push({ id: 'missing-title', category: 'meta-tags', severity: 'error', title: 'Missing title tag', description: 'This page has no title tag. Search engines use it as the main clickable headline.', howToFix: 'Add a unique, descriptive title tag under 60 characters.' });
  } else if (titleLength > 60) {
    issues.push({ id: 'title-too-long', category: 'meta-tags', severity: 'warning', title: 'Title tag too long', description: `Title is ${titleLength} characters. Google truncates after ~60.`, howToFix: 'Shorten the title to under 60 characters.' });
  } else if (titleLength < 30) {
    issues.push({ id: 'title-too-short', category: 'meta-tags', severity: 'notice', title: 'Title tag too short', description: `Title is only ${titleLength} characters. You have room for more keywords.`, howToFix: 'Expand the title to 30-60 characters with relevant keywords.' });
  }

  if (!metaDescription) {
    issues.push({ id: 'missing-meta-desc', category: 'meta-tags', severity: 'error', title: 'Missing meta description', description: 'No meta description found. Search engines may auto-generate one, rarely optimal.', howToFix: 'Add a unique meta description of 150-160 characters.' });
  } else if (metaDescriptionLength > 160) {
    issues.push({ id: 'meta-desc-too-long', category: 'meta-tags', severity: 'warning', title: 'Meta description too long', description: `Description is ${metaDescriptionLength} characters. Gets truncated after ~160.`, howToFix: 'Trim to 150-160 characters.' });
  }

  if (!hasCanonical) {
    issues.push({ id: 'missing-canonical', category: 'meta-tags', severity: 'warning', title: 'Missing canonical tag', description: 'No canonical URL set. Can cause duplicate content issues.', howToFix: 'Add a <link rel="canonical"> pointing to the preferred URL.' });
  }

  if (ogTags.length === 0) {
    issues.push({ id: 'missing-og-tags', category: 'meta-tags', severity: 'warning', title: 'Missing Open Graph tags', description: 'No OG tags found. Social media shares will look poor.', howToFix: 'Add og:title, og:description, og:image, and og:url meta tags.' });
  }

  if (twitterCards.length === 0) {
    issues.push({ id: 'missing-twitter-cards', category: 'meta-tags', severity: 'notice', title: 'Missing Twitter Card tags', description: 'No Twitter Card meta tags. Tweets linking to this page will have basic previews.', howToFix: 'Add twitter:card, twitter:title, twitter:description meta tags.' });
  }

  if (!hasViewport) {
    issues.push({ id: 'missing-viewport', category: 'meta-tags', severity: 'error', title: 'Missing viewport meta tag', description: 'Page may not render correctly on mobile devices.', howToFix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.' });
  }

  if (!hasCharset) {
    issues.push({ id: 'missing-charset', category: 'meta-tags', severity: 'warning', title: 'Missing charset declaration', description: 'No character encoding specified. May cause rendering issues.', howToFix: 'Add <meta charset="UTF-8"> to the head.' });
  }

  // Content issues
  if (h1Tags.length === 0) {
    issues.push({ id: 'missing-h1', category: 'content', severity: 'error', title: 'Missing H1 tag', description: 'Every page needs exactly one H1 for heading hierarchy.', howToFix: 'Add a single H1 tag with the primary topic of the page.' });
  } else if (h1Tags.length > 1) {
    issues.push({ id: 'multiple-h1', category: 'content', severity: 'notice', title: 'Multiple H1 tags', description: `Found ${h1Tags.length} H1 tags. Best practice is one per page.`, howToFix: 'Keep one H1 and change others to H2.' });
  }

  if (wordCount < 300 && status === 200) {
    issues.push({ id: 'thin-content', category: 'content', severity: 'warning', title: 'Thin content', description: `Only ${wordCount} words. Pages under 300 words struggle to rank.`, howToFix: 'Add meaningful, relevant content to reach at least 300 words.' });
  }

  // Image issues
  if (imagesWithoutAlt > 0) {
    issues.push({ id: 'images-no-alt', category: 'accessibility', severity: 'warning', title: 'Images missing alt text', description: `${imagesWithoutAlt} image(s) have no alt text.`, howToFix: 'Add descriptive alt text to every image.' });
  }

  // Link issues
  const genericAnchors = internalLinks.filter(l => ['click here', 'read more', 'learn more', 'here'].includes(l.text.toLowerCase()));
  if (genericAnchors.length > 0) {
    issues.push({ id: 'generic-anchors', category: 'links', severity: 'notice', title: 'Generic anchor text', description: `${genericAnchors.length} link(s) use generic text like "click here".`, howToFix: 'Use descriptive anchor text that tells users and search engines what the link is about.' });
  }

  // Performance issues
  if (loadTime > 3000) {
    issues.push({ id: 'slow-load', category: 'performance', severity: 'warning', title: 'Slow page load', description: `Page took ${(loadTime / 1000).toFixed(1)}s to load. Over 3s hurts rankings.`, howToFix: 'Compress images, enable caching, minify CSS/JS.' });
  }

  // HTTPS issues
  if (mixedContent) {
    issues.push({ id: 'mixed-content', category: 'https', severity: 'error', title: 'Mixed content detected', description: 'HTTPS page loads resources over HTTP. Browsers may block them.', howToFix: 'Update all resource URLs to use HTTPS.' });
  }

  // AI readiness issues
  if (schemaMarkup.length === 0) {
    issues.push({ id: 'no-schema', category: 'ai-readiness', severity: 'warning', title: 'No structured data', description: 'No JSON-LD schema markup found. AI search engines use this heavily.', howToFix: 'Add relevant schema markup (Organization, Article, FAQ, HowTo).' });
  }

  // Calculate page score
  const totalChecks = 20;
  const errorCount = issues.filter(i => i.severity === 'error').length;
  const warningCount = issues.filter(i => i.severity === 'warning').length;
  const noticeCount = issues.filter(i => i.severity === 'notice').length;
  const weightedLoss = (errorCount * 5) + (warningCount * 2) + (noticeCount * 1);
  let score = Math.max(0, Math.round(100 - (weightedLoss / totalChecks * 100)));
  if (errorCount > 0) score = Math.min(score, 89);
  if (status !== 200) score = Math.min(score, 40);

  return {
    url, status, loadTime, title, titleLength, metaDescription, metaDescriptionLength,
    h1Tags, h2Tags, h3Tags, wordCount, images, imagesWithoutAlt,
    internalLinks, externalLinks, brokenLinks: [],
    hasCanonical, canonicalUrl, hasViewport, hasCharset,
    ogTags, twitterCards, schemaMarkup, hasHreflang,
    httpToHttps, mixedContent, issues, score,
    redirectUrl: undefined,
  };
}

export async function checkRobotsTxt(baseUrl: string): Promise<RobotsTxtResult> {
  const url = `${baseUrl}/robots.txt`;
  const issues: string[] = [];

  try {
    const response = await quickFetch(url);
    if (response.status !== 200) {
      return { found: false, content: '', hasSitemapRef: false, googleBotAllowed: true, aiBotRules: false, criticalPagesBlocked: false, issues: ['No robots.txt file found'] };
    }

    const content = await response.text();
    // A web page (HTML) is not a robots.txt file, e.g. a login or 404 page
    if (/^\s*<(!doctype|html)/i.test(content)) {
      return { found: false, content: '', hasSitemapRef: false, googleBotAllowed: true, aiBotRules: false, criticalPagesBlocked: false, issues: ['No robots.txt file found'] };
    }
    const hasSitemapRef = content.toLowerCase().includes('sitemap:');
    const googleBotBlocked = /user-agent:\s*googlebot[\s\S]*?disallow:\s*\//im.test(content);
    const aiBotRules = /gptbot|claudebot|chatgpt|bingbot.*ai|anthropic/i.test(content);
    const criticalPagesBlocked = /disallow:\s*\/$/m.test(content);

    if (!hasSitemapRef) issues.push('No sitemap reference in robots.txt');
    if (googleBotBlocked) issues.push('Googlebot is blocked');
    if (!aiBotRules) issues.push('No AI bot rules defined (GPTBot, ClaudeBot)');

    return {
      found: true, content: content.substring(0, 2000), hasSitemapRef,
      googleBotAllowed: !googleBotBlocked, aiBotRules, criticalPagesBlocked, issues,
    };
  } catch {
    return { found: false, content: '', hasSitemapRef: false, googleBotAllowed: true, aiBotRules: false, criticalPagesBlocked: false, issues: ['Could not fetch robots.txt'] };
  }
}

export async function checkSitemap(baseUrl: string): Promise<SitemapResult> {
  const sitemapUrls = [`${baseUrl}/sitemap.xml`, `${baseUrl}/sitemap_index.xml`];
  const issues: string[] = [];

  for (const sitemapUrl of sitemapUrls) {
    try {
      const response = await quickFetch(sitemapUrl);
      if (response.status !== 200) continue;

      const content = await response.text();
      const isValidXml = content.includes('<?xml') || content.includes('<urlset') || content.includes('<sitemapindex');

      if (!isValidXml) {
        issues.push('Sitemap is not valid XML');
        continue;
      }

      const $ = cheerio.load(content, { xmlMode: true });
      let urls = $('url loc').map((_, el) => $(el).text()).get();
      let hasLastmod = $('url lastmod').length > 0;

      // Sitemap index (e.g. Rank Math, Yoast): read the child sitemaps too
      const childSitemaps = $('sitemap loc').map((_, el) => $(el).text()).get();
      if (childSitemaps.length > 0) {
        if ($('sitemap lastmod').length > 0) hasLastmod = true;
        const children = await Promise.all(childSitemaps.slice(0, 10).map(child => quickFetch(child).catch(() => null)));
        for (const childRes of children) {
          if (!childRes || childRes.status !== 200) continue;
          try {
            const c$ = cheerio.load(await childRes.text(), { xmlMode: true });
            urls = urls.concat(c$('url loc').map((_, el) => c$(el).text()).get());
            if (c$('url lastmod').length > 0) hasLastmod = true;
          } catch { /* skip a broken child sitemap */ }
        }
      }
      const totalUrls = urls.length;

      // Sample check up to 20 URLs for status
      let validUrls = 0;
      let brokenUrls = 0;
      let redirectUrls = 0;
      const sample = urls.slice(0, 20);

      const checks = await Promise.all(sample.map(u => quickFetch(u, { method: 'HEAD', redirect: 'manual' }).catch(() => null)));
      for (const r of checks) {
        if (!r) { brokenUrls++; continue; }
        if (r.status >= 200 && r.status < 300) validUrls++;
        else if (r.status >= 300 && r.status < 400) redirectUrls++;
        else brokenUrls++;
      }

      // Extrapolate
      const ratio = totalUrls / Math.max(sample.length, 1);
      const estValid = Math.round(validUrls * ratio);
      const estBroken = Math.round(brokenUrls * ratio);
      const estRedirects = Math.round(redirectUrls * ratio);

      if (estBroken > 0) issues.push(`~${estBroken} URLs in sitemap return errors`);
      if (estRedirects > 0) issues.push(`~${estRedirects} URLs redirect (should use final URL)`);
      if (!hasLastmod) issues.push('No lastmod dates in sitemap');

      return {
        found: true, url: sitemapUrl, totalUrls, validUrls: estValid,
        brokenUrls: estBroken, redirectUrls: estRedirects, hasLastmod, isValidXml, issues,
      };
    } catch { continue; }
  }

  return {
    found: false, url: '', totalUrls: 0, validUrls: 0, brokenUrls: 0,
    redirectUrls: 0, hasLastmod: false, isValidXml: false, issues: ['No sitemap.xml found'],
  };
}

export function checkSocialPresence(html: string, url: string) {
  const $ = cheerio.load(html);
  const allLinks = $('a[href]').map((_, el) => $(el).attr('href') || '').get();
  const ogTags = $('meta[property^="og:"]').length > 0;
  const twitterTags = $('meta[name^="twitter:"]').length > 0;

  const platforms = [
    { name: 'Facebook', pattern: /facebook\.com/, icon: 'brand-facebook' },
    { name: 'Instagram', pattern: /instagram\.com/, icon: 'brand-instagram' },
    { name: 'X (Twitter)', pattern: /twitter\.com|x\.com/, icon: 'brand-x' },
    { name: 'LinkedIn', pattern: /linkedin\.com/, icon: 'brand-linkedin' },
    { name: 'YouTube', pattern: /youtube\.com|youtu\.be/, icon: 'brand-youtube' },
    { name: 'TikTok', pattern: /tiktok\.com/, icon: 'brand-tiktok' },
  ];

  return {
    platforms: platforms.map(p => {
      const matchingLink = allLinks.find(l => p.pattern.test(l));
      return {
        name: p.name,
        found: !!matchingLink,
        linkOnSite: !!matchingLink,
        metaTags: p.name === 'Facebook' ? ogTags : p.name === 'X (Twitter)' ? twitterTags : false,
        url: matchingLink || undefined,
      };
    }),
  };
}

export function checkAIReadiness(pages: PageAudit[], robotsTxt: RobotsTxtResult, hasLlmsTxtFile: boolean = false): AIReadinessResult {
  const checks: { name: string; passed: boolean; detail: string }[] = [];

  // llms.txt check (from robots)
  const hasLlmsTxt = hasLlmsTxtFile || robotsTxt.content.toLowerCase().includes('llms.txt');
  checks.push({ name: 'llms.txt file', passed: hasLlmsTxt, detail: hasLlmsTxt ? 'llms.txt file found' : 'No llms.txt file found. Helps AI search engines understand your site.' });

  // Schema markup
  const pagesWithSchema = pages.filter(p => p.schemaMarkup.length > 0);
  const hasSchema = pagesWithSchema.length > 0;
  checks.push({ name: 'Structured data (schema)', passed: hasSchema, detail: hasSchema ? `${pagesWithSchema.length} pages have schema markup` : 'No schema markup found on any page.' });

  // FAQ schema
  const hasFaqSchema = pages.some(p => schemaTypes(p.schemaMarkup).has('FAQPage'));
  checks.push({ name: 'FAQ schema', passed: hasFaqSchema, detail: hasFaqSchema ? 'FAQ schema found' : 'No FAQ schema. Helps AI answer questions from your content.' });

  // HowTo schema
  const hasHowToSchema = pages.some(p => schemaTypes(p.schemaMarkup).has('HowTo'));
  checks.push({ name: 'HowTo schema', passed: hasHowToSchema, detail: hasHowToSchema ? 'HowTo schema found' : 'No HowTo schema. Helps AI extract step-by-step content.' });

  // AI bot rules in robots.txt
  checks.push({ name: 'AI bot rules in robots.txt', passed: robotsTxt.aiBotRules, detail: robotsTxt.aiBotRules ? 'AI bot rules defined' : 'No rules for GPTBot, ClaudeBot, etc. Define your AI crawling policy.' });

  // Content answers questions (simple heuristic: pages with ? in headings)
  const questionPages = pages.filter(p => [...p.h1Tags, ...p.h2Tags].some(h => h.includes('?')));
  const answersQuestions = questionPages.length > 0;
  checks.push({ name: 'Content answers questions', passed: answersQuestions, detail: answersQuestions ? `${questionPages.length} pages have question-based headings` : 'No question-based headings found. AI search favors Q&A format content.' });

  const passedCount = checks.filter(c => c.passed).length;
  const score = Math.round((passedCount / checks.length) * 100);

  return { score, checks };
}

export async function crawlSite(inputUrl: string, maxPages: number = 100): Promise<SiteAudit> {
  // Normalize URL
  let baseUrl = inputUrl.trim();
  if (!baseUrl.startsWith('http')) baseUrl = `https://${baseUrl}`;
  const urlObj = new URL(baseUrl);
  baseUrl = `${urlObj.protocol}//${urlObj.hostname}`;

  const visited = new Set<string>();
  const toVisit = [baseUrl + '/'];
  const pages: PageAudit[] = [];

  // Crawl pages
  const startedAt = Date.now();
  while (toVisit.length > 0 && visited.size < maxPages && Date.now() - startedAt < CRAWL_BUDGET) {
    const currentUrl = toVisit.shift()!;
    if (visited.has(currentUrl)) continue;
    visited.add(currentUrl);

    const { html, status, loadTime } = await fetchPage(currentUrl);
    if (!html && status === 0) continue;

    const pageAudit = auditPage(currentUrl, html, status, loadTime);
    pages.push(pageAudit);

    // Add internal links to crawl queue
    if (status === 200) {
      for (const link of pageAudit.internalLinks) {
        const normalized = normalizeUrl(currentUrl, link.href);
        if (normalized && !visited.has(normalized) && !toVisit.includes(normalized)) {
          if (isInternalLink(urlObj.hostname, normalized)) {
            toVisit.push(normalized);
          }
        }
      }
    }

    // Rate limiting
    await new Promise(resolve => setTimeout(resolve, CRAWL_DELAY));
  }

  // Run site-wide checks
  const [robotsTxt, sitemap] = await Promise.all([checkRobotsTxt(baseUrl), checkSitemap(baseUrl)]);
  const socialPresence = checkSocialPresence(pages[0]?.internalLinks ? pages.map(p => '').join('') : '', baseUrl);

  // Re-check social from homepage
  if (pages.length > 0) {
    const homepageHtml = (await fetchPage(baseUrl + '/')).html;
    const socialResult = checkSocialPresence(homepageHtml, baseUrl);
    Object.assign(socialPresence, socialResult);
  }

  // Check for an llms.txt file at the site root
  let hasLlmsTxtFile = false;
  try {
    const llmsRes = await quickFetch(`${baseUrl}/llms.txt`);
    if (llmsRes.ok) {
      const llmsText = await llmsRes.text();
      hasLlmsTxtFile = llmsText.trim().length > 0 && !/<html/i.test(llmsText.slice(0, 500));
    }
  } catch { /* no llms.txt */ }

  const aiReadiness = checkAIReadiness(pages, robotsTxt, hasLlmsTxtFile);

  // Aggregate issues
  const allIssues = aggregateIssues(pages);

  // Calculate category scores
  const categoryScores = calculateCategoryScores(pages, allIssues, robotsTxt, sitemap, aiReadiness);

  // Calculate Berry Score
  const weights: Record<AuditCategory, number> = {
    'crawlability': 0.15,
    'meta-tags': 0.15,
    'content': 0.15,
    'links': 0.10,
    'performance': 0.15,
    'https': 0.10,
    'ai-readiness': 0.10,
    'accessibility': 0.10,
  };

  let berryScore = 0;
  for (const [cat, weight] of Object.entries(weights)) {
    berryScore += (categoryScores[cat as AuditCategory] || 0) * weight;
  }
  berryScore = Math.round(berryScore);

  const summary = {
    errors: allIssues.filter(i => i.severity === 'error').length,
    warnings: allIssues.filter(i => i.severity === 'warning').length,
    notices: allIssues.filter(i => i.severity === 'notice').length,
    passed: allIssues.filter(i => i.severity === 'error' || i.severity === 'warning' || i.severity === 'notice').length,
  };
  summary.passed = Math.max(0, (pages.length * 20) - summary.errors - summary.warnings - summary.notices);

  return {
    url: baseUrl,
    auditDate: new Date().toISOString(),
    pagesCrawled: pages.length,
    berryScore,
    categoryScores,
    summary,
    issues: allIssues,
    pages,
    robotsTxt,
    sitemap,
    socialPresence,
    aiReadiness,
  };
}

function aggregateIssues(pages: PageAudit[]): AuditIssue[] {
  const issueMap = new Map<string, AuditIssue>();

  for (const page of pages) {
    for (const issue of page.issues) {
      if (issueMap.has(issue.id)) {
        const existing = issueMap.get(issue.id)!;
        existing.affectedPages = existing.affectedPages || [];
        existing.affectedPages.push(page.url);
        existing.count = (existing.count || 1) + 1;
      } else {
        issueMap.set(issue.id, {
          ...issue,
          affectedPages: [page.url],
          count: 1,
        });
      }
    }
  }

  // Sort: errors first, then warnings, then notices
  const severityOrder = { error: 0, warning: 1, notice: 2 };
  return Array.from(issueMap.values()).sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

function calculateCategoryScores(
  pages: PageAudit[],
  issues: AuditIssue[],
  robotsTxt: RobotsTxtResult,
  sitemap: SitemapResult,
  aiReadiness: AIReadinessResult
): Record<AuditCategory, number> {
  const categoryIssues = (cat: AuditCategory) => issues.filter(i => i.category === cat);

  function scoreCategory(cat: AuditCategory, totalChecks: number): number {
    const catIssues = categoryIssues(cat);
    const errors = catIssues.filter(i => i.severity === 'error').length;
    const warnings = catIssues.filter(i => i.severity === 'warning').length;
    const notices = catIssues.filter(i => i.severity === 'notice').length;
    const loss = (errors * 5 + warnings * 2 + notices * 1);
    let score = Math.max(0, Math.round(100 - (loss / totalChecks * 100)));
    if (errors > 0) score = Math.min(score, 89);
    return score;
  }

  return {
    'crawlability': Math.min(100, robotsTxt.found && sitemap.found ? scoreCategory('crawlability', 12) + 10 : scoreCategory('crawlability', 12)),
    'meta-tags': scoreCategory('meta-tags', 12),
    'content': scoreCategory('content', 8),
    'links': scoreCategory('links', 6),
    'performance': scoreCategory('performance', 4),
    'https': scoreCategory('https', 4),
    'ai-readiness': aiReadiness.score,
    'accessibility': scoreCategory('accessibility', 6),
  };
}
