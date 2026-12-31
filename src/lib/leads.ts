import { brevo, sendEmail } from './email';
import { esc } from './pdf-generator';

export type EmailType = 'Business, matches website' | 'Business' | 'Personal';

const PERSONAL = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.in', 'yahoo.co.in', 'yahoo.co.uk', 'ymail.com', 'rocketmail.com',
  'outlook.com', 'outlook.in', 'hotmail.com', 'hotmail.co.uk', 'live.com', 'live.in', 'msn.com',
  'icloud.com', 'me.com', 'mac.com', 'aol.com', 'rediffmail.com', 'rediff.com', 'proton.me', 'protonmail.com', 'pm.me',
  'zohomail.com', 'zohomail.in', 'gmx.com', 'gmx.net', 'mail.com', 'yandex.com', 'fastmail.com', 'hey.com',
]);

export function emailType(email: string, website: string): EmailType {
  const domain = email.split('@')[1].toLowerCase();
  if (PERSONAL.has(domain)) return 'Personal';
  const host = website.toLowerCase().replace(/^www\./, '');
  return host === domain || host.endsWith(`.${domain}`) || domain.endsWith(`.${host}`) ? 'Business, matches website' : 'Business';
}

export interface Lead {
  email: string;
  website: string;
  type: EmailType;
  score: number | null;
  result: string;
}

const LIST_NAME = 'Berry Check leads';
let listId: number | null = null;

// Finds the lead list in Brevo. The first time, it creates the list and its columns.
async function leadList(): Promise<number | null> {
  if (listId) return listId;
  const { lists = [] } = await brevo('GET', '/contacts/lists?limit=50&sort=desc');
  const found = lists.find((l: { name: string }) => l.name === LIST_NAME);
  if (found) return (listId = found.id);

  for (const [name, type] of [['BC_WEBSITE', 'text'], ['BC_EMAIL_TYPE', 'text'], ['BC_SCORE', 'text'], ['BC_RESULT', 'text'], ['BC_DATE', 'date']]) {
    await brevo('POST', `/contacts/attributes/normal/${name}`, { type }).catch(() => null); // already exists
  }
  const { folders = [] } = await brevo('GET', '/contacts/folders?limit=10');
  const folderId = folders[0]?.id ?? (await brevo('POST', '/contacts/folders', { name: 'Berry Check' })).id;
  return (listId = (await brevo('POST', '/contacts/lists', { name: LIST_NAME, folderId })).id);
}

async function saveToBrevo(lead: Lead) {
  await brevo('POST', '/contacts', {
    email: lead.email,
    listIds: [await leadList()],
    updateEnabled: true,
    attributes: {
      BC_WEBSITE: lead.website,
      BC_EMAIL_TYPE: lead.type,
      BC_SCORE: lead.score === null ? '' : String(lead.score),
      BC_RESULT: lead.result,
      BC_DATE: new Date().toISOString().slice(0, 10),
    },
  });
}

async function notifyTeam(lead: Lead) {
  const rows = [['Email', lead.email], ['Email type', lead.type], ['Website', lead.website], ['Score', lead.score === null ? 'None' : `${lead.score}/100`], ['Result', lead.result]];
  await sendEmail({
    to: 'zui@superberry.io',
    replyTo: lead.email,
    subject: `Berry Check lead (${lead.type}): ${lead.website}`,
    html: `<table style="font-family:Arial,sans-serif;font-size:14px;border-collapse:collapse;">${rows.map(([k, v]) => `<tr><td style="padding:6px 16px 6px 0;color:#5F5B57;">${k}</td><td style="padding:6px 0;">${esc(v)}</td></tr>`).join('')}</table>`,
  });
}

// A lead is saved in Brevo and also emailed to the team, so one failing does not lose it
export async function recordLead(lead: Lead) {
  const [saved, notified] = await Promise.allSettled([saveToBrevo(lead), notifyTeam(lead)]);
  if (saved.status === 'rejected') console.error('Lead not saved in Brevo:', saved.reason?.message);
  if (notified.status === 'rejected') console.error('Lead notification not sent:', notified.reason?.message);
}
