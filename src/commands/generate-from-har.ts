import * as fs from 'fs';
import {
  createNodeContainer,
  generateAssertionsFromResponse,
  parseHar,
} from '@http-forge/core';

export async function handleGenerateFromHar(args: string[]): Promise<void> {
  let workspace = process.cwd();
  let harPath = '';
  let collectionName = 'Generated from HAR';
  let generateAssertions = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--workspace' && i + 1 < args.length) workspace = args[++i];
    else if (args[i] === '--har' && i + 1 < args.length) harPath = args[++i];
    else if (args[i] === '--collection' && i + 1 < args.length) collectionName = args[++i];
    else if (args[i] === '--assertions') generateAssertions = true;
    else if (args[i] === '--help' || args[i] === '-h') {
      console.log(`
Usage: http-forge generate-from-har [options]

Generate a collection from a HAR (HTTP Archive) file.

Options:
  --har <path>           Path to the HAR file (required)
  --collection <name>    Collection name (default: "Generated from HAR")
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
  const parsed = JSON.parse(harRaw);
  const entries = parsed?.log?.entries || [];

  const { requests } = parseHar(parsed, { generateAssertions });

  // Deduplicate by method + URL
  const seen = new Set<string>();
  const unique = requests.filter((r) => {
    const key = `${r.method}:${r.url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  console.log(`Found ${entries.length} entries, ${unique.length} unique requests.`);

  const container = createNodeContainer(workspace);
  const collectionService = container.collection;

  const collection = await collectionService.createCollection(collectionName);
  for (const req of unique) {
    const script = generateAssertions && req.responseStatus
      ? generateAssertionsFromResponse({
          status: req.responseStatus,
          contentType: req.responseContentType,
          body: req.responseBody,
        })
      : '';
    await collectionService.createRequest({
      collectionId: collection.id,
      name: req.name,
      method: req.method,
      url: req.url,
      headers: req.headers,
      query: req.query,
      body: req.body ?? undefined,
      ...(script ? { scripts: { postResponse: script } } : {}),
    });
  }

  console.log(`Created collection "${collectionName}" with ${unique.length} requests.`);
  console.log(`Collection ID: ${collection.id}`);
}
