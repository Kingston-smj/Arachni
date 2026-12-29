import { daysUntil, type FundingType, type Programme, type SourceStatus } from '@arachni/schema';
import type { FilterState } from './filters';

export interface DeadlineInfo {
  tone: 'expired' | 'today' | 'urgent' | 'soon' | 'open' | 'nodate';
  text: string;
  days: number | null;
}

export function deadlineInfo(p: Programme, now: Date): DeadlineInfo {
  const closes = p.deadline.closes;
  if (!closes) {
    return {
      tone: 'nodate',
      days: null,
      text: p.deadline.kind === 'rolling' ? 'Rolling / no fixed closing date' : 'Closing date not announced yet',
    };
  }
  const days = daysUntil(closes, now);
  if (days < 0) return { tone: 'expired', days, text: days === -1 ? 'Closed yesterday' : `Closed ${Math.abs(days)} days ago` };
  if (days === 0) return { tone: 'today', days, text: 'Closes today' };
  if (days === 1) return { tone: 'urgent', days, text: 'Closes tomorrow' };
  const text = `${days} days left`;
  if (days <= 14) return { tone: 'urgent', days, text };
  if (days <= 45) return { tone: 'soon', days, text };
  return { tone: 'open', days, text };
}

/** Status tone class for a funding type (used sparingly, alongside a text label). */
export function fundingTone(type: FundingType): string {
  switch (type) {
    case 'fully_funded':
    case 'tuition_waiver':
      return 'tag--positive';
    case 'partial':
      return 'tag--caution';
    default:
      return '';
  }
}

/** Status tone class for an auto-check status. Anything needing a human is caution, not decoration. */
export function autoCheckTone(status: SourceStatus): string {
  switch (status) {
    case 'ok':
      return 'tag--positive';
    case 'blocked':
    case 'broken':
    case 'error':
    case 'skipped':
      return 'tag--caution';
    default:
      return '';
  }
}

const FIELD_SHORT: Record<string, string> = {
  robotics: 'Robotics',
  ai: 'AI',
  automation: 'Automation',
  space: 'Space',
  business: 'Business',
  engineering: 'Engineering',
  cs: 'CS',
  any: 'Any field',
};

export function fieldShort(field: string): string {
  return FIELD_SHORT[field] ?? field;
}

/** A plain-language sentence for the answer strip describing the active search. */
export function describeQuery(filters: FilterState, shown: number, total: number): string {
  const bits: string[] = [];
  const q = filters.q.trim();
  if (q) bits.push(`matching “${q}”`);
  if (filters.fields.length) bits.push(`in ${filters.fields.map(fieldShort).join(' / ')}`);
  if (filters.countries.length) bits.push(`in ${filters.countries.join(', ')}`);
  if (filters.fundingTypes.length) bits.push(`funding: ${filters.fundingTypes.map((t) => t.replace('_', ' ')).join(' / ')}`);
  if (filters.routes.length) bits.push(`route: ${filters.routes.map((r) => r.replace('_', ' ')).join(' / ')}`);
  if (filters.fee) bits.push(`application fee: ${filters.fee}`);
  if (filters.deadlineWithin !== null) bits.push(`closing within ${filters.deadlineWithin} days`);
  if (filters.hiddenGemOnly) bits.push('hidden gems only');
  if (filters.professorHelps) bits.push('professor contact helpful');

  const scope = bits.length ? bits.join(', ') : 'all curated programmes';
  let sentence = `${shown} of ${total} programmes — ${scope}.`;
  if (shown === 0) {
    sentence = `No programmes match ${scope} — try removing a filter.`;
  }
  return sentence;
}

/** ISO timestamp -> "28 Dec 2026, 18:40 UTC" (short, stable, timezone-independent). */
export function formatTimestamp(iso: string | null): string {
  if (!iso) return 'never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${hh}:${mm} UTC`;
}

/** ISO date -> "3 Jan 2027" */
export function formatDate(iso: string): string {
  const [y, m, day] = iso.split('-').map(Number);
  if (!y || !m || !day) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${months[m - 1]} ${y}`;
}
