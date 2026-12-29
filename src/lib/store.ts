import type { SiteAudit } from './crawler';

// In-memory store for the online report link. It empties whenever the server
// restarts, so the full report is also placed inside the email itself.
const auditStore = new Map<string, { data: SiteAudit; expiresAt: number }>();

export function storeAuditResult(id: string, data: SiteAudit) {
  auditStore.set(id, { data, expiresAt: Date.now() + 48 * 60 * 60 * 1000 });
}

export function getAuditResult(id: string): SiteAudit | null {
  const entry = auditStore.get(id);
  if (!entry || Date.now() > entry.expiresAt) {
    auditStore.delete(id);
    return null;
  }
  return entry.data;
}
