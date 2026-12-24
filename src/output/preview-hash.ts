/** Deterministic preview hashes for CLI apply flows. */

import { createHash } from 'node:crypto';

export function previewHashOf(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
