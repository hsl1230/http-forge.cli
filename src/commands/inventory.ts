/**
 * inventory command — build or inspect a source-agnostic API inventory.
 *
 *   http-forge inventory build --path ./backend
 *   http-forge inventory build --openapi ./openapi.yaml --out .http-forge/inventory.json
 *   http-forge inventory build --har ./capture.har --collection "Legacy API"
 *   http-forge inventory list --inventory .http-forge/inventory.json
 *
 * All normalization and merge behavior lives in @http-forge/core.
 */

import {
  ApiDiscoveryService,
  ApiInventoryService,
  CollectionInventoryAdapter,
  CurlInventoryAdapter,
  extractGraphQLOperations,
  GraphQLInventoryAdapter,
  HarInventoryAdapter,
  ManualInventoryAdapter,
  OpenApiInventoryAdapter,
  SourceCodeInventoryAdapter,
  createNodeContainer,
  resolveCollectionRef,
  ServiceIdentifiers,
  type ApiInventory,
  type ApiInventoryInput,
  type IOpenApiImporter,
  ExpressDiscoveryProvider,
  FastApiDiscoveryProvider,
  FastifyDiscoveryProvider,
  LambdaDiscoveryProvider,
  NestDiscoveryProvider,
  SpringDiscoveryProvider,
} from '@http-forge/core';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { outputListResult } from '../output/format';

const ALL_PROVIDERS = [
  new ExpressDiscoveryProvider(),
  new NestDiscoveryProvider(),
  new FastifyDiscoveryProvider(),
  new LambdaDiscoveryProvider(),
  new SpringDiscoveryProvider(),
  new FastApiDiscoveryProvider(),
];

interface InventoryArgs {
  action: 'build' | 'add' | 'list';
  projectPath?: string;
  collectionRef?: string;
  openApi?: string;
  har?: string;
  curl?: string;
  graphql?: string;
  graphqlEndpoint?: string;
  name?: string;
  inventoryPath?: string;
  out?: string;
  workspace: string;
  output: 'json' | 'table';
}

function parseArgs(args: string[]): InventoryArgs {
  const hasAction = args[0] === 'build' || args[0] === 'add' || args[0] === 'list';
  const action = args[0] === 'list' || args[0] === 'add' ? args[0] : 'build';
  const parsed: InventoryArgs = {
    action,
    workspace: process.env.HTTP_FORGE_WORKSPACE ?? process.cwd(),
    output: 'json',
  };

  for (let i = hasAction ? 1 : 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--path' || arg === '-p') && i + 1 < args.length) {
      parsed.projectPath = args[++i];
    } else if ((arg === '--collection' || arg === '-c') && i + 1 < args.length) {
      parsed.collectionRef = args[++i];
    } else if (arg === '--openapi' && i + 1 < args.length) {
      parsed.openApi = args[++i];
    } else if (arg === '--har' && i + 1 < args.length) {
      parsed.har = args[++i];
    } else if (arg === '--curl' && i + 1 < args.length) {
      parsed.curl = args[++i];
    } else if (arg === '--graphql' && i + 1 < args.length) {
      parsed.graphql = args[++i];
    } else if (arg === '--graphql-endpoint' && i + 1 < args.length) {
      parsed.graphqlEndpoint = args[++i];
    } else if ((arg === '--name' || arg === '-n') && i + 1 < args.length) {
      parsed.name = args[++i];
    } else if ((arg === '--inventory' || arg === '--from') && i + 1 < args.length) {
      parsed.inventoryPath = args[++i];
    } else if ((arg === '--out' || arg === '-o') && i + 1 < args.length) {
      parsed.out = args[++i];
    } else if (arg === '--workspace' && i + 1 < args.length) {
      parsed.workspace = args[++i];
    } else if (arg === '--output' && i + 1 < args.length) {
      parsed.output = args[++i] === 'table' ? 'table' : 'json';
    } else if (arg === '--json') {
      parsed.output = 'json';
    }
  }

  return parsed;
}

function writeInventory(filePath: string, inventory: ApiInventory): void {
  const absolute = path.resolve(process.cwd(), filePath);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, JSON.stringify(inventory, null, 2) + '\n', 'utf-8');
  console.error(`Inventory written to ${absolute}`);
}

function printInventory(inventory: ApiInventory, output: 'json' | 'table'): void {
  if (output === 'json') {
    process.stdout.write(JSON.stringify({
      sourceCount: inventory.sources.length,
      endpointCount: inventory.endpoints.length,
      sources: inventory.sources,
      warnings: inventory.warnings,
      endpoints: inventory.endpoints,
    }, null, 2) + '\n');
    return;
  }

  console.log(`\nAPI Inventory — ${inventory.sources.length} source(s), ${inventory.endpoints.length} endpoint(s)`);
  if (inventory.warnings.length > 0) {
    console.log('Warnings:');
    for (const warning of inventory.warnings) {
      console.log(`  - ${warning.code}: ${warning.message}`);
    }
  }
  console.log('');
  outputListResult(
    inventory.endpoints.map((endpoint) => ({
      method: endpoint.method,
      path: endpoint.resolvedPath ?? endpoint.pathExpression,
      operation: endpoint.tags?.find((tag) => tag.startsWith('operation:'))?.slice('operation:'.length) ?? '',
      confidence: endpoint.confidence,
      source: endpoint.sourceKind ?? 'source-code',
      framework: endpoint.framework,
    })),
    'table',
    ['method', 'path', 'operation', 'confidence', 'source', 'framework'],
  );
}

async function buildInventory(parsed: InventoryArgs): Promise<ApiInventory> {
  const container = createNodeContainer(parsed.workspace);
  try {
    const discoveryService = new ApiDiscoveryService({
      providers: ALL_PROVIDERS,
      indexFilePath: path.join(parsed.workspace, '.http-forge', 'discovery.json'),
    });

    const service = new ApiInventoryService({
      adapters: [
        new SourceCodeInventoryAdapter(discoveryService),
        new CollectionInventoryAdapter(),
        new OpenApiInventoryAdapter(container.resolve<IOpenApiImporter>(ServiceIdentifiers.OpenApiImporter)),
        new HarInventoryAdapter(),
        new CurlInventoryAdapter(),
        new GraphQLInventoryAdapter({ extractOperations: extractGraphQLOperations }),
        new ManualInventoryAdapter(),
      ],
    });

    const sources: ApiInventoryInput[] = [];

    if (parsed.action === 'add' && parsed.inventoryPath && fs.existsSync(parsed.inventoryPath)) {
      const existing = JSON.parse(fs.readFileSync(parsed.inventoryPath, 'utf-8')) as ApiInventory;
      if (existing.endpoints.length > 0) {
        sources.push({
          kind: 'manual',
          endpoints: existing.endpoints,
          sourceRef: {
            kind: 'manual',
            uri: parsed.inventoryPath,
            label: 'Existing inventory',
          },
        });
      }
    }

    if (parsed.projectPath) {
      sources.push({ kind: 'source-code', workspaceFolder: path.resolve(parsed.projectPath) });
    }
    if (parsed.collectionRef) {
      const { collection } = resolveCollectionRef(container.collection.getAllCollections(), parsed.collectionRef);
      sources.push({ kind: 'collection', collection });
    }
    if (parsed.openApi) {
      const isUrl = /^https?:\/\//i.test(parsed.openApi);
      sources.push({
        kind: 'openapi',
        ...(isUrl ? { url: parsed.openApi } : { filePath: path.resolve(parsed.openApi) }),
        collectionName: parsed.name,
      });
    }
    if (parsed.har) {
      sources.push({
        kind: 'har',
        filePath: path.resolve(parsed.har),
        collectionName: parsed.name,
      });
    }
    if (parsed.curl) {
      sources.push({
        kind: 'curl',
        command: parsed.curl,
        collectionName: parsed.name,
      });
    }
    if (parsed.graphql) {
      const document = fs.readFileSync(path.resolve(parsed.graphql), 'utf-8');
      sources.push({
        kind: 'graphql',
        document,
        endpointUrl: parsed.graphqlEndpoint,
        sourceRef: {
          kind: 'graphql',
          uri: path.resolve(parsed.graphql),
          label: parsed.name,
        },
      });
    }

    if (sources.length === 0) {
      sources.push({ kind: 'source-code', workspaceFolder: path.resolve(parsed.workspace) });
    }

    return await service.build({ sources });
  } finally {
    // Read-only command: release file watchers so the event loop can exit.
    container.dispose();
  }
}

export async function handleInventory(args: string[]): Promise<void> {
  if (args[0] === '--help' || args[0] === '-h') {
    printUsage();
    return;
  }

  const parsed = parseArgs(args);

  if (parsed.action === 'list') {
    const inventoryPath = path.resolve(parsed.inventoryPath ?? path.join(parsed.workspace, '.http-forge', 'inventory.json'));
    if (!fs.existsSync(inventoryPath)) {
      console.error(`Error: inventory file not found: ${inventoryPath}`);
      process.exit(1);
    }
    const inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf-8')) as ApiInventory;
    printInventory(inventory, parsed.output);
    return;
  }

  if (parsed.action === 'add') {
    const target = path.resolve(
      parsed.out ?? parsed.inventoryPath ?? path.join(parsed.workspace, '.http-forge', 'inventory.json'),
    );
    parsed.inventoryPath = target;
    parsed.out = target;
  }

  const inventory = await buildInventory(parsed);
  if (parsed.out) {
    writeInventory(parsed.out, inventory);
  }
  printInventory(inventory, parsed.output);
}

function printUsage(): void {
  process.stdout.write(`
Usage: http-forge inventory <build|add|list> [options]

Build a source-agnostic API inventory from source code, imported collections,
OpenAPI specs, HAR captures, or inline cURL commands.

Actions:
  build                     Build and print an inventory
  add                       Merge new sources into an existing inventory snapshot
  list                      Read a saved inventory JSON file

Build/add options:
  -p, --path <path>         Source-code project root (default: workspace)
  -c, --collection <ref>    Include an existing collection (id, slug, or name)
  --openapi <file|url>      Include an OpenAPI spec
  --har <file>              Include a HAR 1.2 capture
  --curl <command>          Include an inline cURL request
  --graphql <file>          Include GraphQL operations from a document
  --graphql-endpoint <url>  GraphQL endpoint URL (default: /graphql)
  -n, --name <name>         Collection name for OpenAPI/HAR/cURL/GraphQL sources
  -o, --out <file>          Write the inventory JSON snapshot

Inventory file options:
  --inventory, --from <file> Existing inventory to merge (add) or read (list)
                            (default: .http-forge/inventory.json)

Common options:
  --workspace <path>        Workspace folder (default: \$HTTP_FORGE_WORKSPACE or cwd)
  --format json|table       Output format (default: json)
  --json                    Short for --format json
  -h, --help                Show this help

Examples:
  http-forge inventory build --path ./backend
  http-forge inventory build --openapi ./openapi.yaml --out .http-forge/inventory.json
  http-forge inventory build --har ./capture.har --collection "Legacy API"
  http-forge inventory list --inventory .http-forge/inventory.json --format table

`);
}
