import * as fs from 'fs';
import * as path from 'path';
import {
  buildMockRoutesFromCollection,
  createEnvAiProvider,
  createMockServer,
  createNodeContainer,
  generateMockResponses,
  generateMockRoutesFromIntent,
  generateMockRoutesFromSpec,
  type MockEndpointSpec,
  type MockRoute,
} from '@http-forge/core';

export async function handleMockServer(args: string[]): Promise<void> {
  let workspace = process.cwd();
  let port = 3001;
  let collectionRef = '';
  let specFile = '';
  let intent = '';
  let useAi = false;
  let jsonOutput = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--workspace' && i + 1 < args.length) workspace = args[++i];
    else if (args[i] === '--port' && i + 1 < args.length) port = parseInt(args[++i], 10);
    else if (args[i] === '--collection' && i + 1 < args.length) collectionRef = args[++i];
    else if (args[i] === '--spec' && i + 1 < args.length) specFile = args[++i];
    else if (args[i] === '--intent' && i + 1 < args.length) intent = args[++i];
    else if (args[i] === '--ai') useAi = true;
    else if (args[i] === '--json') jsonOutput = true;
    else if (args[i] === '--help' || args[i] === '-h') {
      console.log(`
Usage: http-forge mock [options]

Start a local mock server. Routes come from a collection, an AI-generated
OpenAPI spec, or a natural-language description.

Options:
  --collection <ref>   Collection name or ID to mock
  --spec <file>        OpenAPI spec file (JSON/YAML) to mock
  --intent <text>      Describe the API to mock (e.g. "a users CRUD API")
  --ai                 Use AI to generate realistic response bodies for the collection
  --port <number>      Port to listen on (default: 3001)
  --workspace <path>   Workspace folder (default: cwd)
  --json               Print the resolved route table as JSON and exit
  -h, --help           Show this help

Examples:
  http-forge mock --collection "Users API"
  http-forge mock --collection "Users API" --ai --port 4000
  http-forge mock --spec ./openapi.yaml
  http-forge mock --intent "A todo list API with list, create and delete"
`);
      return;
    }
  }

  if (!collectionRef && !specFile && !intent) {
    console.error('Error: one of --collection, --spec, or --intent is required');
    process.exit(2);
  }
  if ([collectionRef, specFile, intent].filter(Boolean).length > 1) {
    console.error('Error: --collection, --spec, and --intent are mutually exclusive');
    process.exit(2);
  }
  if (useAi && !collectionRef) {
    console.error('Error: --ai only applies to --collection');
    process.exit(2);
  }

  const routes = await resolveRoutes();
  if (routes.length === 0) {
    console.error('Error: no mock routes were produced');
    process.exit(2);
  }

  if (jsonOutput) {
    process.stdout.write(`${JSON.stringify(routes, null, 2)}\n`);
    return;
  }

  const server = await createMockServer({ routes, port });
  console.log(`Mock server running on ${server.url}`);
  console.log(`Routes: ${server.routes.length}`);
  for (const route of server.routes) {
    console.log(`  ${route.method.padEnd(6)} ${route.path}`);
  }
  console.log('Press Ctrl+C to stop.');

  await new Promise<void>((resolve) => {
    process.on('SIGINT', () => {
      server.close().finally(resolve);
    });
  });
  process.exit(0);

  async function resolveRoutes(): Promise<MockRoute[]> {
    if (intent) {
      const ai = requireAi();
      console.log('Generating mock routes from description…');
      return generateMockRoutesFromIntent(ai, intent);
    }

    if (specFile) {
      const ai = requireAi();
      const specPath = path.resolve(workspace, specFile);
      if (!fs.existsSync(specPath)) {
        console.error(`Spec file not found: ${specPath}`);
        process.exit(2);
      }
      console.log(`Generating mock routes from ${path.basename(specPath)}…`);
      return generateMockRoutesFromSpec(ai, fs.readFileSync(specPath, 'utf-8'));
    }

    const container = createNodeContainer(workspace);
    try {
      const collectionService = container.collection;
      const collection =
        collectionService.getCollectionByName(collectionRef) ||
        collectionService.getCollection(collectionRef);
      if (!collection) {
        console.error(`Collection not found: ${collectionRef}`);
        process.exit(2);
      }

      const baseRoutes = buildMockRoutesFromCollection(collection);
      if (!useAi) return baseRoutes;

      const ai = requireAi();
      console.log('Generating AI mock responses…');
      const endpoints: MockEndpointSpec[] = baseRoutes.map((route) => ({
        method: route.method,
        path: route.path,
        name: route.name,
      }));
      return generateMockResponses(ai, endpoints);
    } finally {
      container.dispose?.();
    }
  }

  function requireAi() {
    const ai = createEnvAiProvider();
    if (!ai) {
      console.error('Error: No AI provider configured. Set OPENAI_API_KEY or ANTHROPIC_API_KEY.');
      process.exit(2);
    }
    return ai;
  }
}
