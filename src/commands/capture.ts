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
import { parseHar } from '@http-forge/core';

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
}

function parseArgs(args: string[]): CaptureArgs {
  const parsed: CaptureArgs = {
    workspace: process.env.HTTP_FORGE_WORKSPACE ?? process.cwd(),
    headless: true,
    interactive: false,
    waitMs: 1000,
    timeoutMs: 30000,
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

function summarizeHar(filePath: string): { entries: number; hosts: string[] } {
  const raw = fs.readFileSync(filePath, 'utf-8');
  const { requests } = parseHar(raw);
  const hosts = new Set<string>();
  for (const request of requests) {
    try {
      hosts.add(new URL(request.url).host);
    } catch {
      hosts.add('<invalid-url>');
    }
  }
  return { entries: requests.length, hosts: [...hosts].sort() };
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
  const summary = summarizeHar(outPath);
  console.log('');
  console.log(`Captured ${summary.entries} request(s) to ${outPath}`);
  if (summary.hosts.length) console.log(`Hosts: ${summary.hosts.join(', ')}`);
  console.log('');
  console.log('Next steps:');
  console.log(`  http-forge inventory build --har "${outPath}"`);
  console.log(`  http-forge import collection --har "${outPath}" --name "Captured API"`);
  if (navigationError) process.exitCode = 1;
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
  -h, --help               Show this help

Examples:
  http-forge capture --url https://app.example.com --out capture.har
  http-forge capture --url https://app.example.com --interactive --out login.har
  http-forge capture --url http://localhost:3000 --playwright-path ./node_modules --out local.har

After capturing:
  http-forge inventory build --har capture.har
  http-forge import collection --har capture.har --name "Captured API"

`);
}
