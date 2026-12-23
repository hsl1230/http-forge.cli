/**
 * refresh-agents-md command — check the versioned `.http-forge/AGENTS.md`
 * guide for staleness, and optionally refresh it with backup.
 *
 *   http-forge refresh-agents-md --workspace <root>   (dry-run status)
 *   http-forge refresh-agents-md --apply               (backup + rewrite)
 *
 * Dry-run by default (mirrors `suggest-env` without `--apply`): nothing is
 * written unless `--apply` is passed. All guide logic lives in
 * `@http-forge/core` (agents-md).
 */

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'path';
import {
  getAgentsMdStatus,
  refreshAgentsMd,
} from '@http-forge/core';

function guidePreviewHash(forgeDir: string): string {
  const status = getAgentsMdStatus(forgeDir);
  const current = status.exists && fs.existsSync(status.path)
    ? fs.readFileSync(status.path, 'utf-8')
    : '';
  return createHash('sha256').update(JSON.stringify({
    path: status.path,
    exists: status.exists,
    current,
    latestVersion: status.latestVersion,
  })).digest('hex');
}

export async function handleRefreshAgentsMd(args: string[]): Promise<void> {
  if (args[0] === '--help' || args[0] === '-h') {
    printUsage();
    return;
  }

  let workspace: string | undefined;
  let outputFormat: 'json' | 'table' = 'json';
  let apply = false;
  let expectedPreviewHash: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--workspace' || arg === '-w') && i + 1 < args.length) workspace = args[++i];
    else if (arg === '--apply' || arg === '--refresh') apply = true;
    else if (arg === '--preview-hash' && i + 1 < args.length) expectedPreviewHash = args[++i];
    else if (arg === '--json') outputFormat = 'json';
    else if (arg === '--output' && i + 1 < args.length) outputFormat = args[++i] === 'table' ? 'table' : 'json';
  }

  const root = workspace ?? process.env.HTTP_FORGE_WORKSPACE ?? process.cwd();
  const forgeDir = path.join(root, '.http-forge');

  if (!apply) {
    const status = getAgentsMdStatus(forgeDir);
    const previewHash = guidePreviewHash(forgeDir);
    if (outputFormat === 'json') {
      process.stdout.write(
        JSON.stringify({
          path: status.path,
          exists: status.exists,
          currentVersion: status.currentVersion,
          latestVersion: status.latestVersion,
          stale: status.stale,
          previewHash,
          hint: status.stale
            ? 'Re-run with --apply --preview-hash <hash> to back up the current guide to AGENTS.md.bak and write the latest template.'
            : undefined,
        }, null, 2) + '\n'
      );
    } else {
      console.log(`Guide: ${status.path}`);
      console.log(`  exists: ${status.exists}`);
      console.log(`  version: ${status.currentVersion} (latest: ${status.latestVersion})`);
      console.log(`  stale: ${status.stale}`);
      if (status.stale) {
        console.log('\n  Re-run with --apply to refresh (backs up to AGENTS.md.bak).');
      }
    }
    return;
  }

    const previewHash = guidePreviewHash(forgeDir);
    if (expectedPreviewHash && expectedPreviewHash !== previewHash) {
      console.error('Error: preview hash is stale; the guide changed since the preview. Request a new preview.');
      process.exit(3);
    }
  const result = refreshAgentsMd(forgeDir);
  if (outputFormat === 'json') {
    process.stdout.write(
      JSON.stringify({
        path: result.path,
        backupPath: result.backupPath,
        previousVersion: result.previousVersion,
        version: result.version,
        created: result.created,
      }, null, 2) + '\n'
    );
    return;
  }

  console.log(`Guide: ${result.path}`);
  if (result.created) {
    console.log(`  created at version ${result.version} (no previous file, no backup).`);
  } else {
    console.log(`  refreshed v${result.previousVersion} → v${result.version}`);
    console.log(`  backup: ${result.backupPath}`);
  }
}

function printUsage(): void {
  process.stdout.write(`
Usage: http-forge generate ai-agent [--workspace <root>] [--apply] [--format json|table]

Aliases: http-forge refresh-agents-md, http-forge ensure-workspace, http-forge generate-ai-agent (deprecated).

Refresh or create the versioned .http-forge workspace guide and supporting files.
Dry-run by default (nothing is written); pass --apply to back up the current
guide to AGENTS.md.bak and write the latest template. --apply also ensures
.http-forge/http-forge.config.json, .http-forge/assets/jsconfig.json,
.http-forge/assets/http-forge-globals.d.ts, and
.http-forge/assets/lib/package.json exist (without overwriting them).

Options:
  --workspace, -w <path>  Workspace root (default: $HTTP_FORGE_WORKSPACE or cwd)
  --apply                 Back up and rewrite the guide; ensure support files
  --refresh               Deprecated alias for --apply
  --preview-hash <hash>   Apply only if the guide state still matches the preview
  --format json|table     Output format (default: json)
  --json                  Short for --format json
  -h, --help              Show this help

Examples:
  http-forge generate ai-agent --workspace ./my-project
  http-forge generate ai-agent --apply
`);
}
