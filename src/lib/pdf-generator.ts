import type { SiteAudit, AuditCategory } from './crawler';

const CATEGORY_LABELS: Record<AuditCategory, string> = {
  'crawlability': 'Crawlability',
  'meta-tags': 'Meta Tags',
  'content': 'Content',
  'links': 'Links',
  'performance': 'Performance',
  'https': 'HTTPS',
  'ai-readiness': 'AI Readiness',
  'accessibility': 'Accessibility',
};

function scoreLabel(score: number): string {
  if (score >= 80) return 'Good';
  if (score >= 60) return 'Needs work';
  return 'Poor';
}

function scoreHex(score: number): string {
  if (score >= 80) return '#5854B5';
  if (score >= 60) return '#856000';
  return '#C2185B';
}

function sevColor(sev: string): string {
  if (sev === 'error') return '#C2185B';
  if (sev === 'warning') return '#856000';
  return '#45419A';
}

// Escape every string from the crawl before it goes into HTML
function esc(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function escDeep<T>(v: T): T {
  if (typeof v === 'string') return esc(v) as unknown as T;
  if (Array.isArray(v)) return v.map(escDeep) as unknown as T;
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, escDeep(x)])) as T;
  }
  return v;
}

function summaryCell(n: number, label: string, color: string, bg: string): string {
  return `<td style="width:25%;background:${bg};border-radius:8px;padding:12px;text-align:center;color:${color};"><div style="font-size:24px;font-weight:600;">${n}</div><div style="font-size:11px;">${label}</div></td>`;
}

const H2 = 'font-size:18px;font-weight:600;margin:32px 0 16px;padding-bottom:8px;border-bottom:2px solid #5854B5;';
const TH = 'text-align:left;padding:8px 12px;background:#F6F4F2;font-size:12px;font-weight:600;color:#5F5B57;border-bottom:2px solid #DAD6D1;';

// Email apps drop the <style> block, so headings and tables carry their own styles
function inlineStyles(html: string): string {
  return html
    .replace(/<h2>/g, `<h2 style="${H2}">`)
    .replace(/<table>/g, '<table style="width:100%;border-collapse:collapse;">')
    .replace(/<th>/g, `<th style="${TH}">`)
    .replace(/<th style="(?!text-align:left)/g, `<th style="${TH}`);
}

export function generateReportHTML(rawAudit: SiteAudit): string {
  const audit = escDeep(rawAudit);
  const domain = audit.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const date = new Date(audit.auditDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  const categoryRows = (Object.keys(CATEGORY_LABELS) as AuditCategory[]).map(cat => {
    const score = audit.categoryScores[cat] || 0;
    return `<tr>
      <td style="padding:10px 12px;border-bottom:1px solid #E8E5E2;font-size:14px;">${CATEGORY_LABELS[cat]}</td>
      <td style="padding:10px 12px;border-bottom:1px solid #E8E5E2;text-align:center;">
        <span style="color:${scoreHex(score)};font-weight:600;font-size:16px;">${score}</span>
        <span style="color:#5F5B57;font-size:11px;margin-left:4px;">${scoreLabel(score)}</span>
      </td>
    </tr>`;
  }).join('');

  const issueRows = audit.issues.slice(0, 25).map(issue => {
    const pages = issue.affectedPages?.slice(0, 5).map(p =>
      `<div style="font-size:11px;color:#5854B5;padding:2px 0;">${p.replace(audit.url, '') || '/'}</div>`
    ).join('') || '';
    const moreCount = (issue.affectedPages?.length || 0) - 5;

    return `<tr>
      <td style="padding:10px 12px;border-bottom:1px solid #E8E5E2;vertical-align:top;">
        <span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:10px;font-weight:600;color:#fff;background:${sevColor(issue.severity)};">${issue.severity.toUpperCase()}</span>
      </td>
      <td style="padding:10px 12px;border-bottom:1px solid #E8E5E2;vertical-align:top;">
        <div style="font-weight:500;font-size:13px;margin-bottom:2px;">${issue.title}</div>
        <div style="font-size:11px;color:#5F5B57;margin-bottom:4px;">${issue.description}</div>
        <div style="font-size:11px;color:#444;background:#F6F4F2;padding:6px 8px;border-radius:4px;margin-bottom:4px;">
          <strong>Fix:</strong> ${issue.howToFix}
        </div>
        ${pages}
        ${moreCount > 0 ? `<div style="font-size:10px;color:#5F5B57;">+ ${moreCount} more pages</div>` : ''}
      </td>
      <td style="padding:10px 12px;border-bottom:1px solid #E8E5E2;text-align:center;vertical-align:top;font-size:13px;color:#5F5B57;">
        ${issue.count || 1}
      </td>
    </tr>`;
  }).join('');

  const aiChecks = audit.aiReadiness.checks.map(c =>
    `<tr>
      <td style="padding:6px 12px;border-bottom:1px solid #E8E5E2;font-size:12px;"><span style="color:${c.passed ? '#5854B5' : '#C2185B'};font-size:14px;">${c.passed ? '✓' : '✗'}</span> <span>${c.name}</span></td>
      <td style="padding:6px 12px;border-bottom:1px solid #E8E5E2;font-size:11px;color:#5F5B57;">${c.detail}</td>
    </tr>`
  ).join('');

  const socialRows = audit.socialPresence.platforms.map(p =>
    `<tr>
      <td style="padding:6px 12px;border-bottom:1px solid #E8E5E2;font-size:13px;">${p.name}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #E8E5E2;text-align:center;">
        <span style="color:${p.found ? '#5854B5' : '#C2185B'};font-size:12px;">${p.found ? '✓ Found' : '✗ Not found'}</span>
      </td>
      <td style="padding:6px 12px;border-bottom:1px solid #E8E5E2;text-align:center;font-size:12px;color:#5F5B57;">${p.linkOnSite ? 'Yes' : 'No'}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #E8E5E2;text-align:center;font-size:12px;color:#5F5B57;">${p.metaTags ? 'Yes' : 'No'}</td>
    </tr>`
  ).join('');

  const topPages = audit.pages.slice(0, 15).map(p => {
    const errs = p.issues.filter(i => i.severity === 'error').length;
    const warns = p.issues.filter(i => i.severity === 'warning').length;
    return `<tr>
      <td style="padding:6px 12px;border-bottom:1px solid #E8E5E2;font-size:12px;color:#5854B5;">${p.url.replace(audit.url, '') || '/'}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #E8E5E2;text-align:center;font-size:13px;font-weight:500;color:${scoreHex(p.score)};">${p.score}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #E8E5E2;text-align:center;font-size:12px;color:${errs > 0 ? '#C2185B' : '#5F5B57'};">${errs || '-'}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #E8E5E2;text-align:center;font-size:12px;color:${warns > 0 ? '#856000' : '#5F5B57'};">${warns || '-'}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #E8E5E2;text-align:center;font-size:12px;color:${p.status === 200 ? '#5854B5' : '#C2185B'};">${p.status}</td>
    </tr>`;
  }).join('');

  return inlineStyles(`<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Berry Check Report - ${domain}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1E1E1E; background: #fff; }
  .page { max-width: 800px; margin: 0 auto; padding: 40px; }
  @media print { .page { padding: 20px; } h2 { break-before: auto; } tr { break-inside: avoid; } }
</style>
</head>
<body>
<div class="page" style="padding:32px;">

  <!-- Header -->
  <table><tr>
    <td style="padding-bottom:24px;border-bottom:1px solid #DAD6D1;">
      <div style="font-size:24px;font-weight:700;"><span style="color:#5854B5;">Berry</span> Check</div>
      <div style="font-size:11px;color:#5F5B57;margin-top:2px;">Website audit report by Superberry</div>
    </td>
    <td style="padding-bottom:24px;border-bottom:1px solid #DAD6D1;text-align:right;">
      <div style="font-size:14px;font-weight:500;">${domain}</div>
      <div style="font-size:11px;color:#5F5B57;">${date}</div>
      <div style="font-size:11px;color:#5F5B57;">${audit.pagesCrawled} pages crawled</div>
    </td>
  </tr></table>

  <!-- Berry Score -->
  <div style="text-align:center;padding:32px 0;">
    <div style="display:inline-block;width:120px;height:120px;border-radius:50%;border:8px solid ${scoreHex(audit.berryScore)};line-height:104px;font-size:40px;font-weight:700;color:#1E1E1E;">
      ${audit.berryScore}
    </div>
    <div style="font-size:14px;color:#5F5B57;margin-top:8px;">Berry Score</div>
    <div style="font-size:12px;color:${scoreHex(audit.berryScore)};font-weight:500;margin-top:4px;">${scoreLabel(audit.berryScore)}</div>
  </div>

  <!-- Summary -->
  <table style="width:100%;border-collapse:separate;border-spacing:8px 0;margin-bottom:24px;"><tr>
    ${summaryCell(audit.summary.errors, 'Errors', '#C2185B', '#FCE4EE')}
    ${summaryCell(audit.summary.warnings, 'Warnings', '#856000', '#FDF6D2')}
    ${summaryCell(audit.summary.notices, 'Notices', '#45419A', '#E6E5F5')}
    ${summaryCell(audit.summary.passed, 'Passed', '#1E1E1E', '#F6F4F2')}
  </tr></table>

  <!-- Category Scores -->
  <h2>Category scores</h2>
  <table>${categoryRows}</table>

  <!-- Issues -->
  <h2>Issues found (${audit.issues.length})</h2>
  <table>
    <thead><tr><th style="width:80px;">Severity</th><th>Issue</th><th style="width:60px;text-align:center;">Pages</th></tr></thead>
    <tbody>${issueRows}</tbody>
  </table>

  <!-- AI Readiness -->
  <h2>AI search readiness <span style="font-size:14px;color:${scoreHex(audit.aiReadiness.score)};margin-left:8px;">${audit.aiReadiness.score}/100</span></h2>
  <table>${aiChecks}</table>

  <!-- Social Media -->
  <h2>Social media presence</h2>
  <table>
    <thead><tr><th>Platform</th><th style="text-align:center;">Status</th><th style="text-align:center;">Link on site</th><th style="text-align:center;">Meta tags</th></tr></thead>
    <tbody>${socialRows}</tbody>
  </table>

  <!-- Robots & Sitemap -->
  <h2>Robots.txt and sitemap</h2>
  <table><tr>
    <td style="width:50%;vertical-align:top;padding:0 12px 16px 0;">
      <div style="font-size:13px;font-weight:500;margin-bottom:6px;">robots.txt <span style="font-size:10px;padding:2px 6px;border-radius:4px;background:${audit.robotsTxt.found ? '#E6E5F5' : '#FCE4EE'};color:${audit.robotsTxt.found ? '#5854B5' : '#C2185B'};">${audit.robotsTxt.found ? 'Found' : 'Missing'}</span></div>
      ${audit.robotsTxt.found ? `<pre style="background:#F6F4F2;padding:8px;border-radius:4px;font-size:10px;overflow:hidden;white-space:pre-wrap;word-break:break-all;line-height:1.5;">${audit.robotsTxt.content.substring(0, 300)}</pre>` : ''}
    </td>
    <td style="width:50%;vertical-align:top;padding:0 12px 16px 0;">
      <div style="font-size:13px;font-weight:500;margin-bottom:6px;">sitemap.xml <span style="font-size:10px;padding:2px 6px;border-radius:4px;background:${audit.sitemap.found ? '#E6E5F5' : '#FCE4EE'};color:${audit.sitemap.found ? '#5854B5' : '#C2185B'};">${audit.sitemap.found ? 'Found' : 'Missing'}</span></div>
      ${audit.sitemap.found ? `<div style="font-size:12px;color:#5F5B57;">URLs: ${audit.sitemap.totalUrls} total, ${audit.sitemap.validUrls} valid, ${audit.sitemap.brokenUrls} broken, ${audit.sitemap.redirectUrls} redirects</div>` : ''}
    </td>
  </tr></table>

  <!-- Page-by-Page -->
  <h2>Crawled pages (${audit.pagesCrawled})</h2>
  <table>
    <thead><tr><th>URL</th><th style="text-align:center;width:60px;">Score</th><th style="text-align:center;width:50px;">Errors</th><th style="text-align:center;width:50px;">Warns</th><th style="text-align:center;width:50px;">Status</th></tr></thead>
    <tbody>${topPages}</tbody>
    ${audit.pages.length > 15 ? `<tr><td colspan="5" style="text-align:center;padding:8px;font-size:11px;color:#5F5B57;">Showing 15 of ${audit.pages.length} pages</td></tr>` : ''}
  </table>

  <!-- Footer -->
  <div style="margin-top:40px;padding-top:16px;border-top:1px solid #DAD6D1;text-align:center;">
    <div style="font-size:11px;color:#5F5B57;">Generated by <span style="color:#5854B5;font-weight:500;">Berry Check</span> by <a href="https://superberry.io" style="color:#5854B5;text-decoration:none;">Superberry</a></div>
    <div style="font-size:10px;color:#5F5B57;margin-top:4px;">AI marketing agency for growing brands</div>
  </div>

</div>
</body>
</html>`);
}
