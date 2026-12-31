import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import {
  CuratedProgrammeSchema,
  DatasetSchema,
  SourceRegistrySchema,
  type CuratedProgramme,
  type Dataset,
  type SourceHealth,
  type SourceRegistry,
} from '@arachni/schema';
import { ADAPTERS_BY_ID, LINK_ONLY_ADAPTER } from './adapters';
import { syncCuratedYaml } from './curated-sync';
import { mergeDataset } from './merge';
import { runChecks } from './runner';

export const DATA_PATHS = {
  curated: 'data/curated/programmes.yaml',
  registry: 'data/sources.yaml',
  dataset: 'data/scholarships.json',
} as const;

export interface RefreshOptions {
  /** Repo root that contains `data/`. */
  root: string;
  offline?: boolean;
  only?: string[];
  now?: Date;
  delayMs?: number;
  /** Apply successful adapter signals to data/curated/programmes.yaml in place. */
  updateCurated?: boolean;
  log?: (line: string) => void;
}

export interface RefreshResult {
  dataset: Dataset;
  datasetPath: string;
}

export async function refresh(opts: RefreshOptions): Promise<RefreshResult> {
  const root = path.resolve(opts.root);
  const registry = loadRegistry(path.join(root, DATA_PATHS.registry));
  const curatedPath = path.join(root, DATA_PATHS.curated);
  let curated = loadCurated(curatedPath);
  validateReferences(registry, curated);

  const datasetPath = path.join(root, DATA_PATHS.dataset);
  const previous = readPrevious(datasetPath);

  const checks = await runChecks({
    registry,
    offline: opts.offline,
    only: opts.only,
    now: opts.now,
    previous,
    delayMs: opts.delayMs,
    log: opts.log,
  });

  if (opts.updateCurated) {
    const synced = syncCuratedYaml(readFileSync(curatedPath, 'utf8'), checks, { now: opts.now });
    if (synced.changed) {
      writeFileSync(curatedPath, synced.yaml, 'utf8');
      curated = loadCurated(curatedPath);
      validateReferences(registry, curated);
      opts.log?.(`Curated YAML: updated ${synced.changes.length} field(s), ${synced.entryCount} entries preserved.`);
      for (const change of synced.changes) {
        opts.log?.(`  ${change.programmeId}.${change.field}: ${String(change.from)} -> ${String(change.to)}`);
      }
    } else {
      opts.log?.(`Curated YAML: no signal changes; ${synced.entryCount} entries preserved.`);
    }
  }

  const dataset = mergeDataset(curated, checks, { now: opts.now });
  writeFileSync(datasetPath, `${JSON.stringify(dataset, null, 2)}\n`, 'utf8');
  return { dataset, datasetPath };
}

export function loadRegistry(file: string): SourceRegistry {
  const raw = parseYaml(readFileSync(file, 'utf8'));
  const parsed = SourceRegistrySchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid source registry ${file}:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export function loadCurated(file: string): CuratedProgramme[] {
  const raw = parseYaml(readFileSync(file, 'utf8'));
  const parsed = z.array(CuratedProgrammeSchema).safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid curated programmes ${file}:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export function readPrevious(datasetPath: string): SourceHealth[] | undefined {
  if (!existsSync(datasetPath)) return undefined;
  try {
    const parsed = DatasetSchema.safeParse(JSON.parse(readFileSync(datasetPath, 'utf8')));
    return parsed.success ? parsed.data.sources : undefined;
  } catch {
    return undefined;
  }
}

export function validateReferences(registry: SourceRegistry, curated: CuratedProgramme[]): void {
  const problems: string[] = [];

  const programmeIds = new Set<string>();
  for (const p of curated) {
    if (programmeIds.has(p.id)) problems.push(`Duplicate programme id "${p.id}" in curated programmes`);
    programmeIds.add(p.id);
  }

  const sourceIds = new Set<string>();
  for (const s of registry.sources) {
    if (sourceIds.has(s.id)) problems.push(`Duplicate source id "${s.id}" in source registry`);
    sourceIds.add(s.id);
    if (!programmeIds.has(s.programmeId)) {
      problems.push(`Source "${s.id}" points at unknown programme "${s.programmeId}"`);
    }
    if (s.adapter !== LINK_ONLY_ADAPTER && !ADAPTERS_BY_ID[s.adapter]) {
      problems.push(
        `Source "${s.id}" uses unknown adapter "${s.adapter}" (known: ${[LINK_ONLY_ADAPTER, ...Object.keys(ADAPTERS_BY_ID)].join(', ')})`,
      );
    }
  }

  const programmesWithSource = new Set(registry.sources.map((s) => s.programmeId));
  for (const p of curated) {
    if (!programmesWithSource.has(p.id)) {
      problems.push(`Programme "${p.id}" has no entry in data/sources.yaml (add at least a link-only source)`);
    }
  }

  if (problems.length) {
    throw new Error(`Configuration problems:\n  - ${problems.join('\n  - ')}`);
  }
}
