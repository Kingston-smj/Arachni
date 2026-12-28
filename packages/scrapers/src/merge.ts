import {
  SCHEMA_VERSION,
  FX_AS_OF,
  NEEDS_MANUAL_ATTENTION,
  SourceHealthSchema,
  stipendToUsdMonthly,
  type CuratedProgramme,
  type Dataset,
  type Programme,
  type SourceHealth,
  type SourceStatus,
  type Verification,
} from '@arachni/schema';

/** Lower rank = "more verified". Used to pick one status per programme. */
const STATUS_RANK: Record<SourceStatus, number> = {
  ok: 0,
  manual: 1,
  error: 2,
  broken: 3,
  blocked: 4,
  skipped: 5,
};

export interface MergeOptions {
  now?: Date;
  /** Preserve programme names on source-health entries for the UI banner. */
  attachNames?: boolean;
}

/**
 * Combine curated facts with the latest auto-check results.
 * Curated facts are never silently overwritten: conflicting deadlines set
 * `deadlineDrift`, which the UI surfaces as "needs review".
 */
export function mergeDataset(curated: CuratedProgramme[], checks: SourceHealth[], opts: MergeOptions = {}): Dataset {
  const now = opts.now ?? new Date();
  const names = new Map(curated.map((p) => [p.id, p.name]));
  const byProgramme = new Map<string, SourceHealth[]>();

  const health: SourceHealth[] = checks.map((raw) => {
    const check = SourceHealthSchema.parse({
      ...raw,
      programmeName: names.get(raw.programmeId) ?? raw.programmeId,
    });
    const list = byProgramme.get(check.programmeId) ?? [];
    list.push(check);
    byProgramme.set(check.programmeId, list);
    return check;
  });

  const programmes: Programme[] = curated.map((p) => {
    const own = byProgramme.get(p.id) ?? [];

    const driftChecks = own.filter((c) => hasDeadlineDrift(p, c));
    const deadlineDrift = driftChecks.length > 0;
    for (const c of own) c.deadlineDrift = driftChecks.includes(c);

    const bestStatus = own.length
      ? own.map((c) => c.status).sort((a, b) => STATUS_RANK[a] - STATUS_RANK[b])[0]!
      : 'skipped';

    const linkStates = own.map((c) => c.linkAlive).filter((v): v is boolean => v !== null);
    const linkAlive = linkStates.length === 0 ? null : linkStates.some(Boolean);

    const checkedTimes = own
      .filter((c) => c.status !== 'skipped')
      .map((c) => c.checkedAt)
      .sort();
    const lastChecked = checkedTimes.length ? checkedTimes[checkedTimes.length - 1]! : null;

    const verification: Verification = {
      sourceType: 'official',
      lastChecked,
      autoCheckStatus: bestStatus,
      linkAlive,
      deadlineDrift,
      sourceIds: own.map((c) => c.sourceId),
    };

    const stipend = p.funding.stipend;
    const usdMonthlyApprox = stipendToUsdMonthly(stipend);

    return {
      ...p,
      funding: { ...p.funding, stipend: { ...stipend, usdMonthlyApprox } },
      verification,
    };
  });

  const sourcesAutoParsed = health.filter((h) => h.status === 'ok').length;
  const sourcesLinkOk = health.filter((h) => h.status === 'manual').length;
  const sourcesNeedManual = health.filter((h) => NEEDS_MANUAL_ATTENTION.includes(h.status)).length;
  const reviewCount = programmes.filter((p) => p.verification.deadlineDrift).length;

  return {
    meta: {
      generatedAt: now.toISOString(),
      schemaVersion: SCHEMA_VERSION,
      recordCount: programmes.length,
      sourceCount: health.length,
      sourcesAutoParsed,
      sourcesLinkOk,
      sourcesNeedManual,
      reviewCount,
      fxAsOf: FX_AS_OF,
    },
    programmes,
    sources: health,
  };
}

export function hasDeadlineDrift(p: CuratedProgramme, check: SourceHealth): boolean {
  const sig = check.signals;
  if (!sig || check.status !== 'ok') return false;
  if (p.deadline.closes && sig.closes && sig.closes !== p.deadline.closes) return true;
  if (p.deadline.opens && sig.opens && sig.opens !== p.deadline.opens) return true;
  return false;
}
