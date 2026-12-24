/**
 * capture command — record browser traffic into a HAR 1.2 file.
 *
 *   http-forge capture --url https://app.example.com --out capture.har
 *   http-forge capture --url https://app.example.com --interactive --out login.har
 *
 * Uses Playwright when it is available (optional peer dependency). The command
 * only captures traffic; importing/inventorying the HAR is handled by the
 * existing `import collection --har` and `inventory build --har` commands.
 */

import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline';
import { createNodeContainer, runCollection } from '@http-forge/core';
import { importHarContent } from '../services/collection-import-service';
import { filterHarFile } from '../services/har-filter';
import { installStdoutGuard } from '../output/format';

interface HarCapturePage {
  goto(url: string, options?: { waitUntil?: string; timeout?: number }): Promise<unknown>;
}

interface HarCaptureContext {
  newPage(): Promise<HarCapturePage>;
  close(): Promise<void>;
}

interface HarCaptureBrowser {
  newContext(options?: Record<string, unknown>): Promise<HarCaptureContext>;
  close(): Promise<void>;
}

interface PlaywrightModule {
  chromium: {
    launch(options?: Record<string, unknown>): Promise<HarCaptureBrowser>;
  };
}

interface CaptureArgs {
  url?: string;
  out?: string;
  workspace: string;
  headless: boolean;
  interactive: boolean;
  waitMs: number;
  timeoutMs: number;
  playwrightPath?: string;
  executablePath?: string;
  /** Combined flow: import the captured traffic as a collection (with assertions). */
  generate: boolean;
  /** Combined flow: run the generated collection right after import. */
  run: boolean;
  collectionName?: string;
  /** Capture all traffic instead of only API requests. */
  all: boolean;
  /** Optional case-insensitive URL substring filter (Chrome DevTools style). */
  filter?: string;
  json: boolean;
}

function parseArgs(args: string[]): CaptureArgs {
  const parsed: CaptureArgs = {
    workspace: process.env.HTTP_FORGE_WORKSPACE ?? process.cwd(),
    headless: true,
    interactive: false,
    waitMs: 1000,
    timeoutMs: 30000,
    generate: false,
    run: false,
    all: false,
    json: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--url' || arg === '-u') && i + 1 < args.length) {
      parsed.url = args[++i];
    } else if ((arg === '--out' || arg === '-o') && i + 1 < args.length) {
      parsed.out = args[++i];
    } else if (arg === '--workspace' && i + 1 < args.length) {
      parsed.workspace = args[++i];
    } else if (arg === '--wait' && i + 1 < args.length) {
      parsed.waitMs = Math.max(0, Number(args[++i]) || 0);
    } else if (arg === '--timeout' && i + 1 < args.length) {
      parsed.timeoutMs = Math.max(1, Number(args[++i]) || 30000);
    } else if (arg === '--playwright-path' && i + 1 < args.length) {
      parsed.playwrightPath = args[++i];
    } else if (arg === '--executable-path' && i + 1 < args.length) {
      parsed.executablePath = args[++i];
    } else if (arg === '--headed') {
      parsed.headless = false;
    } else if (arg === '--headless') {
      parsed.headless = true;
    } else if (arg === '--interactive') {
      parsed.interactive = true;
      parsed.headless = false;
    } else if (arg === '--generate') {
      parsed.generate = true;
    } else if (arg === '--run') {
      parsed.run = true;
      parsed.generate = true;
    } else if ((arg === '--name' || arg === '-n') && i + 1 < args.length) {
      parsed.collectionName = args[++i];
    } else if (arg === '--all') {
      parsed.all = true;
    } else if (arg === '--filter' && i + 1 < args.length) {
      parsed.filter = args[++i];
    } else if (arg === '--json') {
      parsed.json = true;
    }
  }

  return parsed;
}

function loadPlaywright(workspace: string, explicitPath?: string): PlaywrightModule {
  const roots = [
    explicitPath,
    path.join(workspace, 'node_modules'),
    path.join(process.cwd(), 'node_modules'),
    path.join(__dirname, '..', '..', 'node_modules'),
  ].filter((entry): entry is string => Boolean(entry));

  for (const root of roots) {
    const requireFrom = createRequire(path.join(root, '__http_forge_capture__.js'));
    for (const moduleName of ['playwright', '@playwright/test']) {
      try {
        const loaded = requireFrom(moduleName) as PlaywrightModule;
        if (loaded?.chromium) return loaded;
      } catch {
        // Try the next module/root.
      }
    }
  }

  throw new Error(
    'Playwright is required for HAR capture. Install it with "npm install --save-dev playwright" ' +
    '(or pass --playwright-path <node_modules directory>).',
  );
}

function waitForEnter(prompt: string): Promise<void> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(prompt, () => {
      rl.close();
      resolve();
    });
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function handleCapture(args: string[]): Promise<void> {
  if (args[0] === '--help' || args[0] === '-h') {
    printUsage();
    return;
  }

  const parsed = parseArgs(args);
  if (!parsed.url) {
    console.error('Error: --url <url> is required');
    printUsage();
    process.exit(2);
  }
  const outPath = path.resolve(parsed.out ?? 'capture.har');
  const restoreStdout = parsed.json ? installStdoutGuard() : undefined;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  if (fs.existsSync(outPath)) fs.rmSync(outPath);

  const playwright = loadPlaywright(parsed.workspace, parsed.playwrightPath);
  const browser = await playwright.chromium.launch({
    headless: parsed.headless,
    ...(parsed.executablePath ? { executablePath: path.resolve(parsed.executablePath) } : {}),
  });
  let navigationError: string | undefined;
  try {
    const context = await browser.newContext({
      recordHar: { path: outPath, content: 'embed' },
    });
    try {
      const page = await context.newPage();
      console.log(`Capturing ${parsed.url} → ${outPath}`);
      try {
        await page.goto(parsed.url, { waitUntil: 'networkidle', timeout: parsed.timeoutMs });
      } catch (error) {
        navigationError = error instanceof Error ? error.message : String(error);
        console.warn(`Warning: navigation did not complete cleanly: ${navigationError}`);
      }
      if (parsed.waitMs > 0) await sleep(parsed.waitMs);
      if (parsed.interactive) {
        await waitForEnter('Interact with the page, then press Enter to stop capture… ');
      }
    } finally {
      // Closing the context flushes the HAR file.
      await context.close();
    }
  } finally {
    await browser.close();
  }

  if (!fs.existsSync(outPath)) {
    throw new Error(`HAR file was not written: ${outPath}`);
  }
  const summary = await filterHarFile(outPath, {
    apiOnly: !parsed.all,
    filterText: parsed.filter,
  });
  console.log('');
  console.log(`Captured ${summary.kept} request(s) to ${outPath}`);
  const skipped = summary.total - summary.kept;
  if (skipped > 0) {
    if (parsed.filter) {
      console.log(
        `Filtered out ${skipped} request(s)${parsed.all ? '' : ' (non-API)'} not matching --filter "${parsed.filter}"`,
      );
    } else if (!parsed.all) {
      console.log(`Filtered out ${skipped} non-API request(s) (use --all to keep them)`);
    }
  }
  if (summary.hosts.length) console.log(`Hosts: ${summary.hosts.join(', ')}`);

  if (parsed.generate) {
    await generateFromCapture(outPath, parsed);
  } else {
    console.log('');
    console.log('Next steps:');
    console.log(`  http-forge inventory build --har "${outPath}"`);
    console.log(`  http-forge import collection --har "${outPath}" --name "Captured API" --assertions`);
  }
  if (parsed.json) {
    restoreStdout?.();
    process.stdout.write(JSON.stringify({
      captured: true,
      url: parsed.url,
      har: outPath,
      kept: summary.kept,
      total: summary.total,
      skipped,
      hosts: summary.hosts,
      generated: parsed.generate,
      ran: parsed.run,
      collection: parsed.collectionName ?? null,
    }, null, 2) + '\n');
  } else {
    restoreStdout?.();
  }
  if (navigationError) process.exitCode = 1;
}

/**
 * Combined capture → generate flow: turn the captured HAR into a collection
 * with assertions derived from observed responses, and optionally run it.
 */
async function generateFromCapture(harPath: string, parsed: CaptureArgs): Promise<void> {
  const raw = fs.readFileSync(harPath, 'utf-8');
  const name = parsed.collectionName ?? 'Captured API';

  const container = createNodeContainer(parsed.workspace);
  try {
    const importResult = await importHarContent(container, raw, {
      name,
      generateAssertions: true,
    });
    const collection = importResult.collection;
    if (importResult.matchedCount > 0) {
      console.log('');
      console.log(
        `Matched ${importResult.matchedCount} capture(s) to existing requests (history recorded)`,
      );
    }
    if (importResult.environmentsCreated.length > 0) {
      console.log(`Environments created: ${importResult.environmentsCreated.join(', ')}`);
    }
    if (!collection) {
      console.log('');
      console.log('No new collection created (all captured requests matched existing requests).');
      return;
    }

    const requests = flattenRequests(collection.items);
    const withAssertions = requests.filter(
      (request: any) => Boolean(request.scripts?.postResponse)
    ).length;

    console.log('');
    console.log(`Created collection "${collection.name}" (${collection.id})`);
    console.log(`  Requests: ${requests.length} (${withAssertions} with generated assertions)`);

    if (!parsed.run) {
      console.log(`  Run it with: http-forge run collection "${collection.name}"`);
      return;
    }

    console.log('');
    console.log(`Running collection "${collection.name}"…`);
    const result: any = await runCollection({
      workspaceFolder: parsed.workspace,
      collectionRef: collection.id,
    });
    const passed = result?.passedCount ?? result?.summary?.passed ?? 0;
    const total = result?.totalCount ?? result?.summary?.total ?? requests.length;
    const failed = result?.failedRequests?.length ?? result?.summary?.failed ?? 0;
    console.log(`Result: ${passed}/${total} passed, ${failed} failed`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    container.dispose?.();
  }
}

function flattenRequests(items: any[]): any[] {
  const out: any[] = [];
  for (const item of items ?? []) {
    if (item?.type === 'folder') out.push(...flattenRequests(item.items ?? []));
    else if (item?.type === 'request' || item?.method) out.push(item);
  }
  return out;
}

function printUsage(): void {
  process.stdout.write(`
Usage: http-forge capture --url <url> [options]

Record browser traffic into a HAR 1.2 file. Requires Playwright to be installed
(it is an optional peer dependency of this CLI).

Options:
  --url, -u <url>          Page URL to open (required)
  --out, -o <file>         Output HAR file (default: capture.har)
  --workspace <path>       Workspace folder used to resolve Playwright
                           (default: \$HTTP_FORGE_WORKSPACE or cwd)
  --playwright-path <dir>  Explicit node_modules directory containing Playwright
  --executable-path <file> Explicit Chromium executable (advanced)
  --headed                 Show the browser window
  --headless               Hide the browser window (default)
  --interactive            Keep the browser open until Enter is pressed (implies --headed)
  --wait <ms>              Wait after page load before closing (default: 1000)
  --timeout <ms>           Navigation timeout (default: 30000)
  --generate               Also import the captured traffic as a collection with
                           assertions derived from the observed responses
  --run                    Run the generated collection after import (implies --generate)
  --name, -n <name>        Collection name for --generate (default: "Captured API")
  --json                   Emit a machine-readable summary (progress goes to stderr)
  --all                    Keep all requests (images, scripts, CSS, documents…)
  --filter <text>          Only keep requests whose URL contains <text>
                           (case-insensitive; matches Chrome DevTools filter)
  -h, --help               Show this help

Examples:
  http-forge capture --url https://app.example.com --out capture.har
  http-forge capture --url https://app.example.com --interactive --out login.har
  http-forge capture --url http://localhost:3000 --playwright-path ./node_modules --out local.har
  http-forge capture --url https://app.example.com --filter "api.example.com" --out api.har
  http-forge capture --url https://app.example.com --all --out everything.har
  http-forge capture --url https://app.example.com --generate --name "Checkout API"
  http-forge capture --url https://app.example.com --run

After capturing:
  http-forge inventory build --har capture.har
  http-forge import collection --har capture.har --name "Captured API" --assertions

`);
}
