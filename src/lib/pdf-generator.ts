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
  return 'Critical';
}

function scoreHex(score: number): string {
  if (score >= 80) return '#0ca30c';
  if (score >= 60) return '#eda100';
  return '#e34948';
}

function sevColor(sev: string): string {
  if (sev === 'error') return '#e34948';
  if (sev === 'warning') return '#eda100';
  return '#2a78d6';
}

export function generateReportHTML(audit: SiteAudit): string {
  const domain = audit.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const date = new Date(audit.auditDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  const categoryRows = (Object.keys(CATEGORY_LABELS) as AuditCategory[]).map(cat => {
    const score = audit.categoryScores[cat] || 0;
    return `<tr>
      <td style="padding:10px 12px;border-bottom:1px solid #eee;font-size:14px;">${CATEGORY_LABELS[cat]}</td>
      <td style="padding:10px 12px;border-bottom:1px solid #eee;text-align:center;">
        <span style="color:${scoreHex(score)};font-weight:600;font-size:16px;">${score}</span>
        <span style="color:#888;font-size:11px;margin-left:4px;">${scoreLabel(score)}</span>
      </td>
    </tr>`;
  }).join('');

  const issueRows = audit.issues.slice(0, 25).map(issue => {
    const pages = issue.affectedPages?.slice(0, 5).map(p =>
      `<div style="font-size:11px;color:#7c3aed;padding:2px 0;">${p.replace(audit.url, '') || '/'}</div>`
    ).join('') || '';
    const moreCount = (issue.affectedPages?.length || 0) - 5;

    return `<tr>
      <td style="padding:10px 12px;border-bottom:1px solid #eee;vertical-align:top;">
        <span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:10px;font-weight:600;color:#fff;background:${sevColor(issue.severity)};">${issue.severity.toUpperCase()}</span>
      </td>
      <td style="padding:10px 12px;border-bottom:1px solid #eee;vertical-align:top;">
        <div style="font-weight:500;font-size:13px;margin-bottom:2px;">${issue.title}</div>
        <div style="font-size:11px;color:#666;margin-bottom:4px;">${issue.description}</div>
        <div style="font-size:11px;color:#444;background:#f8f8f6;padding:6px 8px;border-radius:4px;margin-bottom:4px;">
          <strong>Fix:</strong> ${issue.howToFix}
        </div>
        ${pages}
        ${moreCount > 0 ? `<div style="font-size:10px;color:#999;">+ ${moreCount} more pages</div>` : ''}
      </td>
      <td style="padding:10px 12px;border-bottom:1px solid #eee;text-align:center;vertical-align:top;font-size:13px;color:#666;">
        ${issue.count || 1}
      </td>
    </tr>`;
  }).join('');

  const aiChecks = audit.aiReadiness.checks.map(c =>
    `<div style="display:flex;align-items:center;gap:6px;padding:4px 0;font-size:12px;">
      <span style="color:${c.passed ? '#0ca30c' : '#e34948'};font-size:14px;">${c.passed ? '✓' : '✗'}</span>
      <span>${c.name}</span>
      <span style="color:#999;font-size:10px;margin-left:auto;">${c.detail.substring(0, 60)}</span>
    </div>`
  ).join('');

  const socialRows = audit.socialPresence.platforms.map(p =>
    `<tr>
      <td style="padding:6px 12px;border-bottom:1px solid #eee;font-size:13px;">${p.name}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:center;">
        <span style="color:${p.found ? '#0ca30c' : '#e34948'};font-size:12px;">${p.found ? '✓ Found' : '✗ Not found'}</span>
      </td>
      <td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:center;font-size:12px;color:#666;">${p.linkOnSite ? 'Yes' : 'No'}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:center;font-size:12px;color:#666;">${p.metaTags ? 'Yes' : 'No'}</td>
    </tr>`
  ).join('');

  const topPages = audit.pages.slice(0, 15).map(p => {
    const errs = p.issues.filter(i => i.severity === 'error').length;
    const warns = p.issues.filter(i => i.severity === 'warning').length;
    return `<tr>
      <td style="padding:6px 12px;border-bottom:1px solid #eee;font-size:12px;color:#7c3aed;">${p.url.replace(audit.url, '') || '/'}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:center;font-size:13px;font-weight:500;color:${scoreHex(p.score)};">${p.score}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:center;font-size:12px;color:${errs > 0 ? '#e34948' : '#999'};">${errs || '-'}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:center;font-size:12px;color:${warns > 0 ? '#eda100' : '#999'};">${warns || '-'}</td>
      <td style="padding:6px 12px;border-bottom:1px solid #eee;text-align:center;font-size:12px;color:${p.status === 200 ? '#0ca30c' : '#e34948'};">${p.status}</td>
    </tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Berry Check Report - ${domain}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1a1a2e; background: #fff; }
  .page { max-width: 800px; margin: 0 auto; padding: 40px; }
  h2 { font-size: 18px; font-weight: 600; margin: 32px 0 16px; padding-bottom: 8px; border-bottom: 2px solid #7c3aed; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; padding: 8px 12px; background: #f8f8f6; font-size: 11px; font-weight: 600; color: #666; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e5e4e0; }
  @media print { .page { padding: 20px; } h2 { break-before: auto; } tr { break-inside: avoid; } }
</style>
</head>
<body>
<div class="page">

  <!-- Header -->
  <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:24px;border-bottom:1px solid #e5e4e0;">
    <div>
      <div style="font-size:24px;font-weight:700;"><span style="color:#7c3aed;">Berry</span> Check</div>
      <div style="font-size:11px;color:#999;margin-top:2px;">Website Audit Report by Superberry</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:14px;font-weight:500;">${domain}</div>
      <div style="font-size:11px;color:#999;">${date}</div>
      <div style="font-size:11px;color:#999;">${audit.pagesCrawled} pages crawled</div>
    </div>
  </div>

  <!-- Berry Score -->
  <div style="text-align:center;padding:32px 0;">
    <div style="display:inline-block;width:120px;height:120px;border-radius:50%;border:8px solid ${scoreHex(audit.berryScore)};line-height:104px;font-size:40px;font-weight:700;color:#1a1a2e;">
      ${audit.berryScore}
    </div>
    <div style="font-size:14px;color:#888;margin-top:8px;">Berry Score</div>
    <div style="font-size:12px;color:${scoreHex(audit.berryScore)};font-weight:500;margin-top:4px;">${scoreLabel(audit.berryScore)}</div>
  </div>

  <!-- Summary -->
  <div style="display:flex;gap:12px;margin-bottom:24px;">
    <div style="flex:1;background:#fef2f2;border-radius:8px;padding:12px;text-align:center;">
      <div style="font-size:24px;font-weight:600;color:#e34948;">${audit.summary.errors}</div>
      <div style="font-size:11px;color:#e34948;">Errors</div>
    </div>
    <div style="flex:1;background:#fefce8;border-radius:8px;padding:12px;text-align:center;">
      <div style="font-size:24px;font-weight:600;color:#eda100;">${audit.summary.warnings}</div>
      <div style="font-size:11px;color:#eda100;">Warnings</div>
    </div>
    <div style="flex:1;background:#eff6ff;border-radius:8px;padding:12px;text-align:center;">
      <div style="font-size:24px;font-weight:600;color:#2a78d6;">${audit.summary.notices}</div>
      <div style="font-size:11px;color:#2a78d6;">Notices</div>
    </div>
    <div style="flex:1;background:#f0fdf4;border-radius:8px;padding:12px;text-align:center;">
      <div style="font-size:24px;font-weight:600;color:#0ca30c;">${audit.summary.passed}</div>
      <div style="font-size:11px;color:#0ca30c;">Passed</div>
    </div>
  </div>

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
  <div style="padding:12px 0;">${aiChecks}</div>

  <!-- Social Media -->
  <h2>Social media presence</h2>
  <table>
    <thead><tr><th>Platform</th><th style="text-align:center;">Status</th><th style="text-align:center;">Link on site</th><th style="text-align:center;">Meta tags</th></tr></thead>
    <tbody>${socialRows}</tbody>
  </table>

  <!-- Robots & Sitemap -->
  <h2>Robots.txt and sitemap</h2>
  <div style="display:flex;gap:24px;margin-bottom:16px;">
    <div style="flex:1;">
      <div style="font-size:13px;font-weight:500;margin-bottom:6px;">robots.txt <span style="font-size:10px;padding:2px 6px;border-radius:4px;background:${audit.robotsTxt.found ? '#f0fdf4' : '#fef2f2'};color:${audit.robotsTxt.found ? '#0ca30c' : '#e34948'};">${audit.robotsTxt.found ? 'Found' : 'Missing'}</span></div>
      ${audit.robotsTxt.found ? `<pre style="background:#f8f8f6;padding:8px;border-radius:4px;font-size:10px;overflow:hidden;max-height:100px;line-height:1.5;">${audit.robotsTxt.content.substring(0, 300)}</pre>` : ''}
    </div>
    <div style="flex:1;">
      <div style="font-size:13px;font-weight:500;margin-bottom:6px;">sitemap.xml <span style="font-size:10px;padding:2px 6px;border-radius:4px;background:${audit.sitemap.found ? '#f0fdf4' : '#fef2f2'};color:${audit.sitemap.found ? '#0ca30c' : '#e34948'};">${audit.sitemap.found ? 'Found' : 'Missing'}</span></div>
      ${audit.sitemap.found ? `<div style="font-size:12px;color:#666;">URLs: ${audit.sitemap.totalUrls} total, ${audit.sitemap.validUrls} valid, ${audit.sitemap.brokenUrls} broken, ${audit.sitemap.redirectUrls} redirects</div>` : ''}
    </div>
  </div>

  <!-- Page-by-Page -->
  <h2>Crawled pages (${audit.pagesCrawled})</h2>
  <table>
    <thead><tr><th>URL</th><th style="text-align:center;width:60px;">Score</th><th style="text-align:center;width:50px;">Errors</th><th style="text-align:center;width:50px;">Warns</th><th style="text-align:center;width:50px;">Status</th></tr></thead>
    <tbody>${topPages}</tbody>
    ${audit.pages.length > 15 ? `<tr><td colspan="5" style="text-align:center;padding:8px;font-size:11px;color:#999;">Showing 15 of ${audit.pages.length} pages</td></tr>` : ''}
  </table>

  <!-- Footer -->
  <div style="margin-top:40px;padding-top:16px;border-top:1px solid #e5e4e0;text-align:center;">
    <div style="font-size:11px;color:#999;">Generated by <span style="color:#7c3aed;font-weight:500;">Berry Check</span> by <a href="https://superberry.io" style="color:#7c3aed;text-decoration:none;">Superberry</a></div>
    <div style="font-size:10px;color:#ccc;margin-top:4px;">AI-powered marketing agency | superberry.io</div>
  </div>

</div>
</body>
</html>`;
}
