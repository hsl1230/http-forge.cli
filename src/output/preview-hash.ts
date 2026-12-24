/** Deterministic preview hashes for CLI apply flows. */

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';

export function previewHashOf(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

/**
 * Fingerprint the current content of files a command is about to replace, so
 * a preview hash goes stale when a target changes after the preview. Missing
 * files map to null. Only digests are kept, never file content.
 */
export function fileStateOf(paths: readonly string[]): Record<string, string | null> {
  const state: Record<string, string | null> = {};
  for (const filePath of [...paths].sort()) {
    try {
      state[filePath] = createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
    } catch {
      state[filePath] = null;
    }
  }
  return state;
}

/** Fingerprint a value (e.g. a variable about to be replaced) without keeping it. */
export function valueStateOf(value: unknown): string | null {
  return value === undefined ? null : previewHashOf(value);
}
