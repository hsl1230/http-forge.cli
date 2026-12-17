/**
 * Streaming HAR post-filter used by `http-forge capture`.
 *
 * Captures can be hundreds of megabytes because Playwright embeds image and
 * media bodies. This module prunes entries without loading the whole HAR as a
 * single string, keeping only API entries by default and/or URL substring
 * matches.
 */

import * as fs from 'node:fs';
import { isApiHarEntry } from '@http-forge/core';

export interface HarFilterSummary {
  total: number;
  kept: number;
  hosts: string[];
}

export interface HarFilterOptions {
  /** Keep only API resource types (xhr/fetch/etc.). */
  apiOnly: boolean;
  /** Optional case-insensitive URL substring filter. */
  filterText?: string;
}

/**
 * Filter a HAR file in place by resource type and/or URL substring. Entries are
 * parsed one at a time so large captures can be pruned safely.
 */
export async function filterHarFile(
  filePath: string,
  options: HarFilterOptions,
): Promise<HarFilterSummary> {
  const filterText = options.filterText?.toLowerCase();
  const shouldWrite = options.apiOnly || Boolean(filterText);
  const tempPath = `${filePath}.http-forge-filter.tmp`;
  let fd: number | undefined;
  if (shouldWrite) fd = fs.openSync(tempPath, 'w');

  let total = 0;
  let kept = 0;
  const hosts = new Set<string>();
  let wroteAny = false;

  let prefixDone = false;
  let prefixBuffer = '';
  let suffixMode = false;
  let entryActive = false;
  let depth = 0;
  let inString = false;
  let escaped = false;
  let entryParts: string[] = [];
  let entryStart = 0;

  const handleEntry = (text: string): void => {
    total++;
    let entry: any;
    try {
      entry = JSON.parse(text);
    } catch {
      return;
    }
    if (options.apiOnly && !isApiHarEntry(entry)) return;
    const url = String(entry?.request?.url ?? '');
    if (filterText && !url.toLowerCase().includes(filterText)) return;

    kept++;
    try {
      hosts.add(new URL(url).host);
    } catch {
      hosts.add('<invalid-url>');
    }
    if (fd !== undefined) {
      if (wroteAny) fs.writeSync(fd, ',');
      fs.writeSync(fd, text);
      wroteAny = true;
    }
  };

  const processEntriesChunk = (chunk: string): string | undefined => {
    let i = 0;
    // A chunk boundary can split an entry; the continuation starts at index 0.
    if (entryActive) entryStart = 0;
    while (i < chunk.length) {
      const ch = chunk[i];
      if (!entryActive) {
        if (ch === ']') {
          if (fd !== undefined) fs.writeSync(fd, ']');
          return chunk.slice(i + 1);
        }
        if (ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t' || ch === ',') {
          i++;
          continue;
        }
        entryActive = true;
        entryStart = i;
        depth = 0;
        inString = false;
        escaped = false;
        entryParts = [];
      }

      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
      } else if (ch === '"') {
        inString = true;
      } else if (ch === '{' || ch === '[') {
        depth++;
      } else if (ch === '}' || ch === ']') {
        depth--;
        if (depth === 0) {
          entryParts.push(chunk.slice(entryStart, i + 1));
          const text = entryParts.join('');
          entryParts = [];
          entryActive = false;
          entryStart = i + 1;
          handleEntry(text);
        }
      }
      i++;
    }

    if (entryActive) {
      entryParts.push(chunk.slice(entryStart));
    }
    return undefined;
  };

  try {
    const stream = fs.createReadStream(filePath, { encoding: 'utf-8' });
    for await (const rawChunk of stream) {
      const chunk = String(rawChunk);
      if (suffixMode) {
        if (fd !== undefined) fs.writeSync(fd, chunk);
        continue;
      }
      if (!prefixDone) {
        prefixBuffer += chunk;
        const match = /"entries"\s*:\s*\[/.exec(prefixBuffer);
        if (!match) continue;
        prefixDone = true;
        const end = match.index + match[0].length;
        if (fd !== undefined) fs.writeSync(fd, prefixBuffer.slice(0, end));
        const rest = prefixBuffer.slice(end);
        prefixBuffer = '';
        const suffix = processEntriesChunk(rest);
        if (suffix !== undefined) {
          suffixMode = true;
          if (fd !== undefined) fs.writeSync(fd, suffix);
        }
      } else {
        const suffix = processEntriesChunk(chunk);
        if (suffix !== undefined) {
          suffixMode = true;
          if (fd !== undefined) fs.writeSync(fd, suffix);
        }
      }
    }

    if (!prefixDone) {
      throw new Error('Invalid HAR: missing log.entries');
    }
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }

  if (shouldWrite) {
    try {
      fs.renameSync(tempPath, filePath);
    } catch (error) {
      try { fs.rmSync(tempPath, { force: true }); } catch { /* ignore */ }
      throw error;
    }
  }

  return { total, kept, hosts: [...hosts].sort() };
}
