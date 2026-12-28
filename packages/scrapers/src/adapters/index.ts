import type { SourceAdapter } from './types';
import { unoosaPnstAdapter } from './unoosa-pnst';
import { kthScholarshipAdapter } from './kth-scholarship';
import { kaistTimelineAdapter } from './kaist-timeline';
import { acuQecsAdapter } from './acu-qecs';
import { skoltechAdmissionsAdapter } from './skoltech-admissions';

/** Special adapter name for sources we only link-check (no parsing). */
export const LINK_ONLY_ADAPTER = 'link-only';

/** Adapters that parse deadline/status signals from a primary-source page. */
export const ADAPTERS: SourceAdapter[] = [
  unoosaPnstAdapter,
  kthScholarshipAdapter,
  kaistTimelineAdapter,
  acuQecsAdapter,
  skoltechAdmissionsAdapter,
];

export const ADAPTERS_BY_ID: Record<string, SourceAdapter> = Object.fromEntries(ADAPTERS.map((a) => [a.id, a]));

export { ParseError } from './types';
export type { SourceAdapter, AdapterContext, AdapterResult } from './types';
