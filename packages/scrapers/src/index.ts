import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { refresh } from './refresh';
import { NEEDS_MANUAL_ATTENTION, SOURCE_STATUS_LABELS } from '@arachni/schema';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

function parseArgs(argv: string[]): { offline: boolean; only?: string[]; quiet: boolean; updateCurated: boolean } {
  let offline = false;
  let quiet = false;
  let updateCurated = false;
  let only: string[] | undefined;
  for (const arg of argv) {
    if (arg === '--offline') offline = true;
    else if (arg === '--quiet') quiet = true;
    else if (arg === '--update-curated') updateCurated = true;
    else if (arg.startsWith('--only=')) only = arg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean);
  }
  return { offline, only, quiet, updateCurated };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const log = args.quiet ? undefined : (line: string) => console.log(line);

  console.log(
    `Arachni refresh${args.offline ? ' (offline)' : ''}${args.updateCurated ? ' (update curated)' : ''}` +
      `${args.only?.length ? ` — only ${args.only.join(', ')}` : ''}`,
  );

  const { dataset, datasetPath } = await refresh({
    root: REPO_ROOT,
    offline: args.offline,
    only: args.only,
    updateCurated: args.updateCurated,
    log,
  });

  const attention = dataset.sources.filter((s) => NEEDS_MANUAL_ATTENTION.includes(s.status));
  const drift = dataset.sources.filter((s) => s.deadlineDrift);

  console.log('');
  console.log(`Wrote ${path.relative(process.cwd(), datasetPath)}`);
  console.log(
    `  programmes: ${dataset.meta.recordCount} · sources: ${dataset.meta.sourceCount} ` +
      `(auto-parsed ${dataset.meta.sourcesAutoParsed}, link-ok ${dataset.meta.sourcesLinkOk}, ` +
      `need manual attention ${dataset.meta.sourcesNeedManual}) · deadline drift ${dataset.meta.reviewCount}`,
  );

  if (drift.length) {
    console.log('\nDeadline drift — auto-check saw a different date from the curated record:');
    for (const s of drift) {
      console.log(
        `  ! ${s.sourceId}: page says opens ${s.signals?.opens ?? '—'} / closes ${s.signals?.closes ?? '—'} — ${s.notes}`,
      );
    }
  }

  if (attention.length) {
    console.log('\nCannot be verified automatically — the site will list these with an "open manually" link:');
    for (const s of attention) {
      console.log(`  - ${s.sourceId} [${SOURCE_STATUS_LABELS[s.status]}]: ${s.notes}`);
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
