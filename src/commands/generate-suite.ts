/**
 * generate-suite command — scan a backend project and generate a runnable test
 * suite (`{suite-id}/suite.json`) from the discovered endpoints, creating the
 * underlying requests in a target collection.
 *
 *   http-forge generate-suite --path ./backend --collection "My API"
 *   http-forge generate-suite --path ./backend --collection "My API" --base-url https://api.example.com
 *   http-forge generate-suite --path ./backend --collection "My API" --dry-run
 *
 * All discovery/generation logic lives in @http-forge/core. This file is a thin
 * CLI adapter: arg parsing + output formatting only.
 */

import * as path from 'path';
import type { KeyValueEntry } from '@http-forge/core';
import { previewHashOf } from '../output/preview-hash';
import { auditCliWrite, findOverwrites, guardOverwrites } from '../output/write-safety';
import {
    ApiDiscoveryService,
    DiscoveryConfig,
    ExpressDiscoveryProvider,
    FastApiDiscoveryProvider,
    FastifyDiscoveryProvider,
    LambdaDiscoveryProvider,
    NestDiscoveryProvider,
    SpringDiscoveryProvider,
    createNodeContainer,
    buildStatusAssertionScript,
    generateFlowFromEndpoints,
    generateSuiteFromEndpoints,
    runSuite,
} from '@http-forge/core';

export async function handleGenerateSuite(args: string[]): Promise<void> {
  if (args[0] === '--help' || args[0] === '-h') {
    printUsage();
    return;
  }

  let projectPath: string | undefined;
  let collectionRef: string | undefined;
  let baseUrl = '';
  let dryRun = false;
  let assertBodySchema = false;
  let runAfter = false;
  let flowOut: string | undefined;
  let outputFormat: 'json' | 'table' = 'json';
  let workspace = process.env.HTTP_FORGE_WORKSPACE ?? process.cwd();
  let expectedPreviewHash: string | undefined;
  let force = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--path' || arg === '-p') && i + 1 < args.length) projectPath = args[++i];
    else if ((arg === '--collection' || arg === '-c') && i + 1 < args.length) collectionRef = args[++i];
    else if (arg === '--base-url' && i + 1 < args.length) baseUrl = args[++i].replace(/\/+$/, '');
    else if (arg === '--dry-run') dryRun = true;
    else if (arg === '--preview-hash' && i + 1 < args.length) expectedPreviewHash = args[++i];
    else if (arg === '--assert-body-schema') assertBodySchema = true;
    else if (arg === '--run') runAfter = true;
    else if (arg === '--flow-out' && i + 1 < args.length) flowOut = args[++i];
    else if (arg === '--json') outputFormat = 'json';
    else if (arg === '--output' && i + 1 < args.length) outputFormat = args[++i] === 'table' ? 'table' : 'json';
    else if (arg === '--workspace' && i + 1 < args.length) workspace = args[++i];
    else if (arg === '--force') force = true;
  }

  const root = projectPath ?? workspace;

  const container = createNodeContainer(workspace);
  try {
    const collections = container.collection.getAllCollections();
    const col = collectionRef
      ? collections.find((c) => c.id === collectionRef || c.name === collectionRef)
      : collections[0];
    if (!col) {
      console.error(collectionRef
        ? `Error: collection "${collectionRef}" not found.`
        : 'Error: no collection found (create one first).');
      process.exit(2);
    }

    const service = new ApiDiscoveryService({
      providers: [
        new ExpressDiscoveryProvider(),
        new NestDiscoveryProvider(),
        new FastifyDiscoveryProvider(),
        new LambdaDiscoveryProvider(),
        new SpringDiscoveryProvider(),
        new FastApiDiscoveryProvider(),
      ],
    });
    const discoveryConfig: DiscoveryConfig = container.config.getDiscoveryConfig();

    const result = await service.discover({ workspaceFolder: root, ...discoveryConfig });
    if (result.endpoints.length === 0) {
      console.log(`No endpoints discovered in ${root}.`);
      return;
    }

    const previewHash = previewHashOf({
      command: 'generate suite',
      collectionId: col.id,
      collectionName: col.name,
      baseUrl,
      assertBodySchema,
      endpoints: result.endpoints,
    });
    if (expectedPreviewHash && expectedPreviewHash !== previewHash) {
      await auditCliWrite(workspace, { tool: 'generate suite', target: col.name, previewHash, expectedPreviewHash }, true);
      console.error('Error: preview hash is stale; the discovered plan changed since the preview. Request a new preview.');
      process.exit(3);
    }

    // Create a request per endpoint in the collection (unless dry-run), so the
    // suite nodes reference real requestIds.
    const created: Array<{ name: string; id: string }> = [];
    const endpoints = [];
    for (const ep of result.endpoints) {
      if (!dryRun) {
        const path = (ep.resolvedPath ?? ep.pathExpression).replace(/^\/+/, '');
        const url = baseUrl ? `${baseUrl}/${path}` : (ep.resolvedPath ?? ep.pathExpression);
        const headers: KeyValueEntry[] = (ep.params ?? [])
          .filter((p) => p.location === 'header')
          .map((p) => ({ key: p.name, value: p.example ?? '', enabled: true }));
        const query: KeyValueEntry[] = (ep.params ?? [])
          .filter((p) => p.location === 'query')
          .map((p) => ({ key: p.name, value: p.example ?? '', enabled: true }));
        const params: Record<string, string> = {};
        for (const p of ep.params ?? []) {
          if (p.location === 'path') {
            params[p.name] = p.type === 'integer' ? '1' : p.type === 'number' ? '1.0' : p.example ?? 'test';
          }
        }
        if (ep.auth?.type === 'jwt' || ep.auth?.type === 'bearer') {
          headers.push({ key: 'Authorization', value: 'Bearer {{TOKEN}}', enabled: true });
        }
        const opts = {
          collectionId: col.id,
          name: ep.source?.symbolName || `${ep.method || 'GET'} ${ep.pathExpression}`,
          method: ep.method || 'GET',
          url,
          headers,
          query,
          params,
          body: ep.requestBody?.type === 'json'
            ? { type: 'raw' as const, format: 'json' as const, content: '{}' }
            : undefined,
          scripts: { postResponse: buildStatusAssertionScript(ep, assertBodySchema) },
          description: `Discovered from ${ep.source?.filePath} (${ep.framework}, ${ep.confidence}).`,
        };
        const req = await container.collection.createRequest(opts);
        created.push({ name: req.name, id: req.id });
        endpoints.push({ ...ep, id: req.id });
      } else {
        endpoints.push(ep);
      }
    }

    if (!dryRun) {
      await container.collection.saveCollection(col);
    }

    const { suite, derived } = generateSuiteFromEndpoints(endpoints, {
      collectionId: col.id,
      collectionName: col.name,
      name: `Generated ${col.name} suite`,
      assertBodySchema,
    });

    const flowSource = generateFlowFromEndpoints(endpoints, {
      requestPathOf: (ep) => ep.source?.symbolName || `${ep.method || 'GET'} ${ep.pathExpression}`,
      name: `${suite.name} flow`,
    });

    // --dry-run never writes, including the legacy flow artifact.
    if (flowOut && !dryRun) {
      guardOverwrites('generate suite', findOverwrites([{ path: flowOut, content: flowSource }]), force);
      const fs = require('fs');
      fs.mkdirSync(require('path').dirname(flowOut), { recursive: true });
      fs.writeFileSync(flowOut, flowSource, 'utf-8');
    }

    if (!dryRun) {
      await container.testSuite.updateSuite(suite);
      await auditCliWrite(workspace, {
        tool: 'generate suite',
        target: suite.name,
        previewHash,
        expectedPreviewHash,
        summary: `suite ${suite.id}, ${created.length} request(s) in ${col.name}`,
      });
    }

    // ── Phase 2 loop: generate → run against the live server ─────────────
    let runResult: unknown;
    if (runAfter && !dryRun) {
      process.stderr.write(`\nRunning suite "${suite.name}" against the configured environment...\n`);
      runResult = await runSuite({ workspaceFolder: workspace, suiteId: suite.id });
    }

    if (outputFormat === 'json') {
      process.stdout.write(
        JSON.stringify(
          {
            suite: suite.id,
            name: suite.name,
            collection: col.name,
            dryRun,
            aiGenerated: suite.ai_generated,
            derived,
            endpointCount: suite.nodes.length,
            requestsCreated: dryRun ? undefined : created,
            flowSource,
            previewHash,
            run: runAfter && !dryRun ? runResult : undefined,
          },
          null,
          2
        ) + '\n'
      );
    } else {
      console.log(`\n${dryRun ? '[dry-run] ' : ''}Generated suite "${suite.name}" (${suite.nodes.length} endpoint${suite.nodes.length !== 1 ? 's' : ''}):`);
      console.log(`  suite id: ${suite.id}`);
      console.log(`  collection: ${col.name}`);
      console.log(`  ai_generated: ${suite.ai_generated}`);
      console.log('');
      if (dryRun) {
        console.log(`  previewHash: ${previewHash}`);
        console.log('  dry-run — no requests were created. Re-run with --preview-hash <hash> to persist.');
      } else {
        console.log(`  created ${created.length} request(s)`);
      }
      const suiteDir = path.join(
        container.config.getSuitesPath(),
        ...(suite.folderPath ? suite.folderPath.split('/') : []),
        suite.id
      );
      console.log(`  saved to: ${suiteDir}/suite.json`);
      if (runAfter) {
        const summary = (runResult as { summary?: { passed?: number; warned?: number; failed?: number; total?: number } })?.summary;
        if (summary) {
          console.log(`\n  run result: ${summary.passed}/${summary.total} passed${summary.warned ? `, ${summary.warned} warned` : ''}${summary.failed ? `, ${summary.failed} failed` : ''}`);
        }
      }
    }
  } finally {
    container.dispose();
  }
}

function printUsage(): void {
  process.stdout.write(`
Usage: http-forge generate suite --collection <ref> [options]

Alias: http-forge generate-suite (deprecated).

Scan a backend project from source code and generate a runnable test suite
({suite-id}/suite.json) from the discovered endpoints. Requests are created in
the target collection first; generated suites are tagged ai_generated:true.

Options:
  -p, --path <path>       Project root to scan (default: $HTTP_FORGE_WORKSPACE or cwd)
  -c, --collection <ref>  Target collection (id or name; default: first collection)
  --base-url <url>        Base URL to prefix discovered paths (e.g. https://api.example.com)
  --dry-run               Preview the generated suite without creating requests or saving
  --preview-hash <hash>   Apply only if the discovered plan still matches the preview
  --assert-body-schema    Also assert JSON array response bodies
  --run                   Execute the generated suite against the configured environment after saving
  --flow-out <path>       Write the legacy .flow.js artifact to this file (skipped with --dry-run)
  --force                 Replace an existing --flow-out file whose content differs
  --format json|table     Output format (default: json)
  --json                  Short for --format json
  --workspace <path>      Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  -h, --help              Show this help

Examples:
  http-forge generate suite --path ./backend --collection "My API" --dry-run
  http-forge generate suite --path ./backend --collection "My API" --base-url https://api.example.com
`);
}
