/**
 * Write-safety helpers shared by CLI commands that write files or workspace
 * definitions: an overwrite guard and a metadata-only audit trail.
 */

import { FileMcpMutationAuditLog } from '@http-forge/core';
import * as fs from 'node:fs';
import { CLI_EXIT_CODES } from './cli-contract';

export interface PlannedFile {
  path: string;
  content: string;
}

/** Files that already exist with different content and would be replaced. */
export function findOverwrites(planned: readonly PlannedFile[]): string[] {
  return planned
    .filter((file) => {
      try {
        return fs.readFileSync(file.path, 'utf-8') !== file.content;
      } catch {
        return false;
      }
    })
    .map((file) => file.path);
}

/**
 * Refuse to replace existing files unless --force was given. Exits with the
 * gate-failure code so CI and agents can tell it apart from usage errors.
 */
export function guardOverwrites(command: string, overwrites: readonly string[], force: boolean): void {
  if (force || overwrites.length === 0) return;
  console.error(
    `Error: "${command}" would overwrite ${overwrites.length} existing file(s) with different content:\n` +
    overwrites.map((file) => `  ${file}`).join('\n') +
    '\nReview with --dry-run, then re-run with --force to replace them.'
  );
  process.exit(CLI_EXIT_CODES.GATE_FAILED);
}

export interface CliWriteAudit {
  /** CLI command, e.g. "env set". */
  tool: string;
  /** What was written: environment/key, collection or suite name, file path. */
  target: string;
  previewHash?: string;
  expectedPreviewHash?: string;
  summary?: string;
}

/**
 * Append a metadata-only audit line (`source: "cli"`) to the workspace's
 * mutation log. Never records values or content. Best-effort: an audit
 * failure must not fail a write that already happened.
 */
export type CliRejectReason = 'stale-preview' | 'preview-required' | 'proposal-rejected';

/**
 * Append a metadata-only audit line. `rejected` marks a refused or rejected
 * write: `true` means a stale preview, or pass the specific reason.
 */
export async function auditCliWrite(workspace: string, entry: CliWriteAudit, rejected: boolean | CliRejectReason = false): Promise<void> {
  const reason: CliRejectReason | undefined = rejected === true ? 'stale-preview' : rejected || undefined;
  try {
    await new FileMcpMutationAuditLog(workspace).append({
      type: reason ? 'apply_rejected' : 'apply',
      tool: entry.tool,
      target: entry.target,
      ...(entry.previewHash ? { previewHash: entry.previewHash } : {}),
      ...(entry.expectedPreviewHash ? { expectedPreviewHash: entry.expectedPreviewHash } : {}),
      boundToPreview: Boolean(entry.expectedPreviewHash),
      ...(reason ? { reason } : {}),
      source: 'cli',
      ...(entry.summary ? { summary: entry.summary } : {}),
    });
  } catch {
    // Best-effort audit.
  }
}
