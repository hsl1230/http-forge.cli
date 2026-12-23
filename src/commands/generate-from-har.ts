import * as fs from 'fs';
import { createNodeContainer } from '@http-forge/core';
import { importHarContent } from '../services/collection-import-service';

export async function handleGenerateFromHar(args: string[]): Promise<void> {
  let workspace = process.cwd();
  let harPath = '';
  let collectionName = 'Generated from HAR';
  let generateAssertions = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--workspace' && i + 1 < args.length) workspace = args[++i];
    else if (args[i] === '--har' && i + 1 < args.length) harPath = args[++i];
    else if ((args[i] === '--collection' || args[i] === '--name') && i + 1 < args.length) collectionName = args[++i];
    else if (args[i] === '--assertions') generateAssertions = true;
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
  const container = createNodeContainer(workspace);
  try {
    const result = await importHarContent(container, harRaw, {
      name: collectionName,
      generateAssertions,
      groupByHost: false,
      dedupe: true,
    });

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
