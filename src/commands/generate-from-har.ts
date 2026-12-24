import * as fs from 'fs';
import { createNodeContainer } from '@http-forge/core';
import { importHarContent } from '../services/collection-import-service';
import { previewHashOf } from '../output/preview-hash';
import { auditCliWrite } from '../output/write-safety';

export async function handleGenerateFromHar(args: string[]): Promise<void> {
  let workspace = process.cwd();
  let harPath = '';
  let collectionName = 'Generated from HAR';
  let generateAssertions = false;
  let dryRun = false;
  let expectedPreviewHash: string | undefined;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--workspace' && i + 1 < args.length) workspace = args[++i];
    else if (args[i] === '--har' && i + 1 < args.length) harPath = args[++i];
    else if ((args[i] === '--collection' || args[i] === '--name') && i + 1 < args.length) collectionName = args[++i];
    else if (args[i] === '--assertions') generateAssertions = true;
    else if (args[i] === '--dry-run') dryRun = true;
    else if (args[i] === '--preview-hash' && i + 1 < args.length) expectedPreviewHash = args[++i];
    else if (args[i] === '--help' || args[i] === '-h') {
      console.log(`
Usage: http-forge generate-from-har [options]

Canonical replacement: http-forge import collection --har <path> --name <name> [options]
Alias: http-forge generate-from-har (deprecated).

Generate a collection from a HAR (HTTP Archive) file. Captures matching existing
requests are recorded as history under the host-matching environment; only
unmatched captures are added to the new collection.

Options:
  --har <path>           Path to the HAR file (required)
  --name <name>          Collection name (default: "Generated from HAR")
  --collection <name>    Deprecated alias for --name (generate-from-har only)
  --assertions           Derive post-response assertions from observed responses
  --dry-run              Preview without importing and print previewHash
  --preview-hash <hash>  Apply only if the HAR/options match the preview
  --workspace <path>     Workspace folder (default: cwd)
  -h, --help             Show this help
`);
      return;
    }
  }

  if (!harPath) {
    console.error('Error: --har <path> is required');
    process.exit(2);
  }

  const harRaw = fs.readFileSync(harPath, 'utf-8');
  const previewHash = previewHashOf({
    command: 'import collection --har',
    raw: harRaw,
    name: collectionName,
    assertions: generateAssertions,
    workspace,
  });
  const audit = { tool: 'import collection --har', target: collectionName ?? harPath, previewHash, expectedPreviewHash };
  if (expectedPreviewHash && expectedPreviewHash !== previewHash) {
    await auditCliWrite(workspace, audit, true);
    console.error('Error: preview hash is stale; the HAR file or options changed since the preview. Request a new preview.');
    process.exit(3);
  }
  if (dryRun) {
    console.log(`[dry-run] Would import HAR: ${harPath}`);
    console.log(`  collection: ${collectionName}`);
    console.log(`  previewHash: ${previewHash}`);
    return;
  }
  const container = createNodeContainer(workspace);
  try {
    const result = await importHarContent(container, harRaw, {
      name: collectionName,
      generateAssertions,
      groupByHost: false,
      dedupe: true,
    });
    await auditCliWrite(workspace, { ...audit, summary: `created ${result.createdRequestCount} request(s), matched ${result.matchedCount}` });

    if (result.matchedCount > 0) {
      console.log(
        `Matched ${result.matchedCount} capture(s) to existing requests (history recorded).`,
      );
    }
    if (result.environmentsCreated.length > 0) {
      console.log(`Environments created: ${result.environmentsCreated.join(', ')}`);
    }
    if (result.collection) {
      console.log(
        `Created collection "${result.collection.name}" with ${result.createdRequestCount} requests.`,
      );
      console.log(`Collection ID: ${result.collection.id}`);
    } else {
      console.log('No new collection created (all captures matched existing requests).');
    }
  } finally {
    container.dispose();
  }
}
