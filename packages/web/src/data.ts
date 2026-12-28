import { DatasetSchema, type Dataset } from '@arachni/schema';
import rawDataset from '../../../data/scholarships.json';

/**
 * The site is static: the refreshed dataset is bundled at build time. Parsing
 * it with the shared zod schema means a bad refresh fails the build loudly
 * instead of rendering broken cards.
 */
function loadDataset(): Dataset {
  const parsed = DatasetSchema.safeParse(rawDataset);
  if (!parsed.success) {
    throw new Error(`data/scholarships.json does not match the Arachni schema:\n${parsed.error.message}`);
  }
  return parsed.data;
}

export const dataset: Dataset = loadDataset();
