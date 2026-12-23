/**
 * Run commands: execute requests, collections, folders, suites, and code snippets.
 *
 * Positional-name syntax:
 *   http-forge run collection "Auth Flow" --env staging
 *   http-forge run suite "Regression" --env prod
 *   http-forge run request "Login" --collection "Auth"
 *   http-forge run folder "Auth/Login" --collection "Auth"
 *
 * Path-based syntax (workspace-relative directory):
 *   http-forge run collections/my-api
 *   http-forge run suites/smoke-tests
 *   http-forge run collections/my-api/folders/auth
 *   http-forge run collections/my-api/requests/login
 */

import { createNodeContainer, runCollection, runFolder, runRequest, runSuite, runSuites } from '@http-forge/core';
import * as fs from 'fs';
import * as path from 'path';
import {
  finalizeCiReports,
  installStdoutGuard,
  logResolution,
  mergeProcessEnv,
  outputResult,
  parseArgs,
  formatAgentOutput,
  prepareRunResult,
} from '../output/format';

// ────────────────────────────────────────────────────────
// Run-request
// ────────────────────────────────────────────────────────

export async function handleRunRequest(args: string[]): Promise<void> {
  const opts = parseArgs(args);
  mergeProcessEnv(opts);
  const restore = installStdoutGuard();

  if (!opts.collection || !opts.request) {
    console.error('Error: --collection and --request are required');
    process.exit(2);
  }

  try {
    const result = await runRequest({
      workspaceFolder: opts.workspace,
      collectionRef: opts.collection,
      requestRef: opts.request,
      folderRef: opts.folder,
      onResolve: logResolution,
      environment: opts.environment,
      variables: opts.variables,
      include: opts.include,
      reporters: opts.reporters.map((r) => r.name),
    });
    emitRunResult(result, opts);
    finalizeCiReports(result, opts);
  } catch (err) {
    console.error('Error:', (err as Error).message);
    process.exit(2);
  } finally {
    restore();
    process.exit(0);
  }
}

// ────────────────────────────────────────────────────────
// Run-collection
// ────────────────────────────────────────────────────────

export async function handleRunCollection(args: string[]): Promise<void> {
  const opts = parseArgs(args);
  mergeProcessEnv(opts);
  const restore = installStdoutGuard();

  if (!opts.collection) {
    console.error('Error: --collection is required');
    process.exit(2);
  }

  try {
    const result = await runCollection({
      workspaceFolder: opts.workspace,
      collectionRef: opts.collection,
      onResolve: logResolution,
      environment: opts.environment,
      variables: opts.variables,
      iterations: opts.iterations,
      concurrency: opts.concurrency,
      stopOnError: opts.stopOnError,
      delay: opts.delay,
      include: opts.include,
      reporters: opts.reporters.map((r) => r.name),
    });
    emitRunResult(result, opts);
    finalizeCiReports(result, opts);
  } catch (err) {
    console.error('Error:', (err as Error).message);
    process.exit(2);
  } finally {
    restore();
    process.exit(0);
  }
}

// ────────────────────────────────────────────────────────
// Run-folder
// ────────────────────────────────────────────────────────

export async function handleRunFolder(args: string[]): Promise<void> {
  const opts = parseArgs(args);
  mergeProcessEnv(opts);
  const restore = installStdoutGuard();

  if (!opts.collection) {
    console.error('Error: --collection is required');
    process.exit(2);
  }
  if (!opts.folder) {
    console.error('Error: --folder is required');
    process.exit(2);
  }

  try {
    const result = await runFolder({
      workspaceFolder: opts.workspace,
      collectionRef: opts.collection,
      folderRef: opts.folder,
      onResolve: logResolution,
      recursive: opts.recursive,
      environment: opts.environment,
      variables: opts.variables,
      iterations: opts.iterations,
      concurrency: opts.concurrency,
      stopOnError: opts.stopOnError,
      delay: opts.delay,
      include: opts.include,
      reporters: opts.reporters.map((r) => r.name),
    });
    emitRunResult(result, opts);
    finalizeCiReports(result, opts);
  } catch (err) {
    console.error('Error:', (err as Error).message);
    process.exit(2);
  } finally {
    restore();
    process.exit(0);
  }
}

// ────────────────────────────────────────────────────────
// Run-suite
// ────────────────────────────────────────────────────────

/** Resolve a suite name or id to a suite id, or return the input as-is. */
async function resolveSuiteId(workspace: string, ref: string): Promise<string> {
  const container = createNodeContainer(workspace);
  try {
    const suites = await container.testSuite.getAllSuites();
    // exact id match
    if (suites.find((s) => s.id === ref)) return ref;
    // exact name match
    const byName = suites.find((s) => s.name === ref);
    if (byName) return byName.id;
    // case-insensitive name match
    const q = ref.toLowerCase();
    const byNameCI = suites.find((s) => s.name.toLowerCase() === q);
    if (byNameCI) return byNameCI.id;
    // fall through — let runSuite produce the "not found" error
    return ref;
  } finally {
    container.dispose();
  }
}

export async function handleRunSuite(args: string[]): Promise<void> {
  const opts = parseArgs(args);
  mergeProcessEnv(opts);
  const restore = installStdoutGuard();

  const runMultiple = opts.suites || opts.allSuites || opts.suiteFolder;
  if (!runMultiple && !opts.suite) {
    console.error('Error: --suite, --suites, --all-suites, or --suite-folder is required');
    process.exit(2);
  }

  try {
    let suiteIds: string[] = [];
    if (opts.allSuites) {
      const container = createNodeContainer(opts.workspace);
      try {
        const suites = await container.testSuite.getAllSuites();
        suiteIds = suites.filter(s => !s.isTemporary).map(s => s.id);
      } finally {
        container.dispose();
      }
    } else if (opts.suiteFolder) {
      const container = createNodeContainer(opts.workspace);
      try {
        const folder = opts.suiteFolder;
        const prefix = folder ? `${folder}/` : '';
        const suites = await container.testSuite.getAllSuites();
        suiteIds = suites
          .filter(s => !s.isTemporary && (s.folderPath === folder || (s.folderPath || '').startsWith(prefix)))
          .map(s => s.id);
      } finally {
        container.dispose();
      }
    } else if (opts.suites) {
      const refs = opts.suites.split(',').map(s => s.trim()).filter(Boolean);
      const container = createNodeContainer(opts.workspace);
      try {
        const suites = await container.testSuite.getAllSuites();
        suiteIds = refs.map(ref => {
            if (suites.find(s => s.id === ref)) return ref;
            const byName = suites.find(s => s.name === ref);
            if (byName) return byName.id;
            const byNameCI = suites.find(s => s.name.toLowerCase() === ref.toLowerCase());
            if (byNameCI) return byNameCI.id;
            return ref;
        });
      } finally {
        container.dispose();
      }
    } else {
      const suiteId = await resolveSuiteId(opts.workspace, opts.suite!);
      suiteIds = [suiteId];
    }

    if (suiteIds.length === 0) {
      console.error('Error: no suites found');
      process.exit(2);
    }

    if (suiteIds.length === 1) {
      const result = await runSuite({
        workspaceFolder: opts.workspace,
        suiteId: suiteIds[0],
        environment: opts.environment,
        variables: opts.variables,
        iterations: opts.iterations,
        concurrency: opts.concurrency,
        stopOnError: opts.stopOnError,
        delay: opts.delay,
        requestFilter: opts.requestFilter,
        include: opts.include,
        reporters: opts.reporters.map((r) => r.name),
      });
      emitRunResult(result, opts);
      finalizeCiReports(result, opts);
    } else {
      const result = await runSuites({
        workspaceFolder: opts.workspace,
        suiteIds,
        name: opts.suites ? `Suites: ${opts.suites}` : opts.suiteFolder ? `Folder: ${opts.suiteFolder}` : 'All Test Suites',
        environment: opts.environment,
        variables: opts.variables,
        iterations: opts.iterations,
        concurrency: opts.concurrency,
        stopOnError: opts.stopOnError,
        delay: opts.delay,
        requestFilter: opts.requestFilter,
        include: opts.include,
        reporters: opts.reporters.map((r) => r.name),
      });
      emitRunResult(result, opts);
      finalizeCiReports(result, opts);
    }
  } catch (err) {
    console.error('Error:', (err as Error).message);
    process.exit(2);
  } finally {
    restore();
    process.exit(0);
  }
}

// ────────────────────────────────────────────────────────
// Path-based dispatch helpers
// ────────────────────────────────────────────────────────

/** Emit a run result in plain/table/JSON or `--agent` format. */
function emitRunResult(
  result: unknown,
  opts: {
    agent?: boolean;
    output?: 'json' | 'table';
    detail?: 'summary' | 'full';
    offset?: number;
    limit?: number;
  },
): void {
  if (opts.agent) {
    console.log(formatAgentOutput(result, opts));
  } else {
    outputResult(prepareRunResult(result, opts), opts.output ?? 'table');
  }
}

/** Extract --workspace value from an args list, falling back to env/cwd. */
function extractWorkspace(args: string[]): string {
  for (let i = 0; i < args.length - 1; i++) {
    if (args[i] === '--workspace') return args[i + 1];
  }
  return process.env.HTTP_FORGE_WORKSPACE ?? process.cwd();
}

/**
 * Walk up from `startDir` toward `root`, returning the first directory that
 * contains `filename`, or undefined if none is found.
 */
function findAncestorWithFile(
  startDir: string,
  filename: string,
  root: string
): string | undefined {
  let current = path.resolve(startDir);
  const resolvedRoot = path.resolve(root);
  while (current.length >= resolvedRoot.length) {
    if (fs.existsSync(path.join(current, filename))) return current;
    if (current === resolvedRoot) break;
    current = path.dirname(current);
  }
  return undefined;
}

/** Return true if `flag` already appears in `args`. */
function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

/**
 * Path-based run dispatch — resolves a workspace-relative directory path and
 * detects what to run from its marker file:
 *
 *   suite.json      → run suite
 *   collection.json → run collection
 *   folder.json     → run folder  (derives --collection from ancestor)
 *   request.json    → run request (derives --collection from ancestor)
 */
async function handleRunPath(relPath: string, remainingArgs: string[]): Promise<void> {
  const workspace = extractWorkspace(remainingArgs);
  let absPath = path.isAbsolute(relPath) ? relPath : path.join(workspace, relPath);

  if (!fs.existsSync(absPath)) {
    console.error(`Error: "${relPath}" does not exist relative to workspace "${workspace}"`);
    process.exit(2);
  }

  // Allow dropping a marker file path directly (e.g. `.../{suite-id}/suite.json`
  // or a legacy `.../{suite-id}.suite.json`) as well as the containing directory.
  const stat = fs.statSync(absPath);
  if (stat.isFile()) {
    const base = path.basename(absPath);
    if (base === 'suite.json' || base.endsWith('.suite.json')) {
      const suite = JSON.parse(fs.readFileSync(absPath, 'utf-8'));
      const ref = suite.id ?? suite.name;
      if (!ref) { console.error('Error: suite file has no id or name'); process.exit(2); }
      await handleRunSuite(['--suite', ref, ...remainingArgs]);
      return;
    }
    if (['collection.json', 'folder.json', 'request.json'].includes(base)) {
      absPath = path.dirname(absPath);
    } else {
      console.error(`Error: "${relPath}" is not a supported run target file`);
      process.exit(2);
    }
  } else if (!stat.isDirectory()) {
    console.error(`Error: "${relPath}" is not a directory or run target file`);
    process.exit(2);
  }

  const suiteJson   = path.join(absPath, 'suite.json');
  const colJson     = path.join(absPath, 'collection.json');
  const folderJson  = path.join(absPath, 'folder.json');
  const requestJson = path.join(absPath, 'request.json');

  if (fs.existsSync(suiteJson)) {
    const suite = JSON.parse(fs.readFileSync(suiteJson, 'utf-8'));
    const ref = suite.id ?? suite.name;
    if (!ref) { console.error('Error: suite.json has no id or name'); process.exit(2); }
    await handleRunSuite(['--suite', ref, ...remainingArgs]);

  } else if (fs.existsSync(colJson)) {
    const col = JSON.parse(fs.readFileSync(colJson, 'utf-8'));
    const ref = col.id ?? col.name;
    if (!ref) { console.error('Error: collection.json has no id or name'); process.exit(2); }
    await handleRunCollection(['--collection', ref, ...remainingArgs]);

  } else if (fs.existsSync(folderJson)) {
    const folder = JSON.parse(fs.readFileSync(folderJson, 'utf-8'));
    const folderRef = folder.id ?? folder.name;
    if (!folderRef) { console.error('Error: folder.json has no id or name'); process.exit(2); }
    const extraArgs: string[] = [];
    if (!hasFlag(remainingArgs, '--collection')) {
      const colDir = findAncestorWithFile(path.dirname(absPath), 'collection.json', workspace);
      if (!colDir) {
        console.error(`Error: could not find a collection.json ancestor for "${relPath}"`);
        process.exit(2);
      }
      const col = JSON.parse(fs.readFileSync(path.join(colDir, 'collection.json'), 'utf-8'));
      extraArgs.push('--collection', col.id ?? col.name);
    }
    await handleRunFolder(['--folder', folderRef, ...extraArgs, ...remainingArgs]);

  } else if (fs.existsSync(requestJson)) {
    const req = JSON.parse(fs.readFileSync(requestJson, 'utf-8'));
    const requestRef = req.id ?? req.name;
    if (!requestRef) { console.error('Error: request.json has no id or name'); process.exit(2); }
    const extraArgs: string[] = [];
    if (!hasFlag(remainingArgs, '--collection')) {
      const colDir = findAncestorWithFile(path.dirname(absPath), 'collection.json', workspace);
      if (!colDir) {
        console.error(`Error: could not find a collection.json ancestor for "${relPath}"`);
        process.exit(2);
      }
      const col = JSON.parse(fs.readFileSync(path.join(colDir, 'collection.json'), 'utf-8'));
      extraArgs.push('--collection', col.id ?? col.name);
    }
    await handleRunRequest(['--request', requestRef, ...extraArgs, ...remainingArgs]);

  } else {
    console.error(
      `Error: no collection.json, folder.json, request.json, or suite.json found in "${relPath}"`
    );
    process.exit(2);
  }
}

// ────────────────────────────────────────────────────────
// `run` group — positional-name syntax
// ────────────────────────────────────────────────────────

/**
 * Extract the first positional argument (not a flag and not a flag value) from
 * the args list. Flags that consume the following arg are listed in
 * `flagsWithValues`.
 */
function extractFirstPositional(args: string[]): [string | undefined, string[]] {
  const flagsWithValues = new Set([
    '--workspace', '--env', '--environment', '--collection', '--request', '--suite',
    '--folder', '--suite-folder', '--output', '--var', '--include', '--reporter', '--out',
    '--delay', '--iterations', '--concurrency', '--request-filter',
  ]);

  const remaining: string[] = [];
  let positional: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      remaining.push(arg);
      if (flagsWithValues.has(arg) && i + 1 < args.length) {
        remaining.push(args[++i]);
      }
    } else if (!positional) {
      positional = arg;
    } else {
      remaining.push(arg);
    }
  }

  return [positional, remaining];
}

/**
 * `http-forge run <type> [name] [options]`
 *
 * Shorter, positional-name routing over the underlying flag-based handlers:
 *
 *   http-forge run collection "Auth Flow" --env staging
 *   http-forge run suite "Regression" --env prod --stop-on-error
 *   http-forge run request "Login" --collection "Auth" --include body,headers
 *   http-forge run folder "Auth/Login" --collection "Auth"
 *
 * The resource name is the first non-flag argument; all other flags are passed
 * through unchanged to the underlying handler.
 */
export async function handleRunGroup(args: string[]): Promise<void> {
  const subcommand = args[0];

  if (!subcommand || subcommand === '--help' || subcommand === '-h') {
    console.log(`
Usage: http-forge run <type|path> [name] [options]

Types:
  collection <name|slug|id>   Run all requests in a collection
  suite <name|id>             Run a test suite
  request <name|slug|id>      Run a single request (also needs --collection)
  folder <path|slug|id>       Run requests under a folder (also needs --collection)

Path-based (workspace-relative directory or marker file):
  <path>                      Auto-detect type from collection.json / folder.json /
                              request.json / suite.json in that directory, or pass
                              .../suite.json, .../{suite-id}.suite.json,
                              .../collection.json, .../folder.json, or .../request.json

Options:
  --env <name>         Environment to activate (default: $HTTP_FORGE_ENV)
  --environment <name> Same as --env (long form)
  --workspace <path>   Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  --collection <ref>   Collection name or id (required for 'request' and 'folder')
  --iterations <num>   Number of iterations
  --concurrency <num>  Parallel virtual users
  --stop-on-error      Stop on first failure
  --exit-code          Exit 1 when any assertion fails
  --reporter <spec>    Generate a report: html, junit, or name:path
  --var <KEY=VALUE>    Override a variable
  --include <field>    Extra output fields
  --output json|table  Display format (default: json)
  --json               Short for --output json
  --agent              Shared redacted/bounded envelope for agent consumption
  --detail <level>     summary (drop heavy bodies/results) or full
  --offset <num>       Zero-based offset for paging failed requests
  --limit <num>        Page size for failed requests (default 50, max 200)

Examples:
  http-forge run collection "Auth Flow" --env staging
  http-forge run suite "Regression" --env prod --stop-on-error
  http-forge run request "Login" --collection "Auth" --include body,headers
  http-forge run folder "Auth/Login" --collection "Auth" --env dev
  http-forge run collections/my-api --env staging
  http-forge run suites/smoke-tests --env prod --exit-code
  http-forge run suites/smoke-tests/suite.json --env prod
  http-forge run collections/my-api/folders/auth --env dev
  http-forge run collections/my-api/requests/login
`);
    return;
  }

  const restArgs = args.slice(1);

  switch (subcommand) {
    case 'collection': {
      const [name, remaining] = extractFirstPositional(restArgs);
      await handleRunCollection(name ? ['--collection', name, ...remaining] : remaining);
      break;
    }
    case 'suite': {
      const [name, remaining] = extractFirstPositional(restArgs);
      await handleRunSuite(name ? ['--suite', name, ...remaining] : remaining);
      break;
    }
    case 'request': {
      const [name, remaining] = extractFirstPositional(restArgs);
      await handleRunRequest(name ? ['--request', name, ...remaining] : remaining);
      break;
    }
    case 'folder': {
      const [name, remaining] = extractFirstPositional(restArgs);
      await handleRunFolder(name ? ['--folder', name, ...remaining] : remaining);
      break;
    }
    default:
      // Not a known type keyword — try path-based dispatch
      if (!subcommand.startsWith('--')) {
        await handleRunPath(subcommand, args.slice(1));
      } else {
        console.error(
          `Unknown run type: "${subcommand}". Valid: collection, suite, request, folder, or a workspace-relative path`
        );
        process.exit(2);
      }
  }
}

// ────────────────────────────────────────────────────────
// Copy-as (code snippet generation)
// ────────────────────────────────────────────────────────

export async function handleCopyAs(args: string[]): Promise<void> {
  if (args[0] === '--help' || args[0] === '-h') {
    console.log(`
Usage: http-forge copy-as [options]

Generate a ready-to-run request snippet in curl, fetch, or python.

Required:
  --collection <ref>      Collection id, slug, or display name
  --request <ref>         Request id, slug, or display name
  --lang <name>           Target language: curl, fetch, python

Options:
  --folder <path>         Scope resolution to a sub-folder
  --env <name>            Environment to resolve variables against
  --environment <name>    Same as --env (long form)
  --workspace <path>      Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  -h, --help              Show this help

Examples:
  http-forge copy-as --collection my-api --request get-users --lang curl
  http-forge copy-as --collection my-api --request "Create User" --lang python
`);
    return;
  }

  let workspace = process.cwd();
  let collectionRef: string | undefined;
  let requestRef: string | undefined;
  let folderRef: string | undefined;
  let lang: string | undefined;
  let environment: string | undefined;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--workspace' && i + 1 < args.length) workspace = args[++i];
    else if (args[i] === '--collection' && i + 1 < args.length) collectionRef = args[++i];
    else if (args[i] === '--request' && i + 1 < args.length) requestRef = args[++i];
    else if (args[i] === '--folder' && i + 1 < args.length) folderRef = args[++i];
    else if ((args[i] === '--env' || args[i] === '--environment') && i + 1 < args.length) environment = args[++i];
    else if (args[i] === '--lang' && i + 1 < args.length) lang = args[++i];
  }

  if (!collectionRef || !requestRef || !lang) {
    console.error('Error: --collection, --request, and --lang are required');
    process.exit(2);
  }

  const supportedLangs = ['curl', 'fetch', 'python'];
  if (!supportedLangs.includes(lang)) {
    console.error(`Error: --lang must be one of: ${supportedLangs.join(', ')}`);
    process.exit(2);
  }

  const container = createNodeContainer(workspace);
  const configuredCollectionsDir = container.config.getCollectionsPath();
  const baseDir = configuredCollectionsDir;

  if (!fs.existsSync(baseDir)) {
    console.error(
      `Error: collections directory not found at ${baseDir}. ` +
      'Update storage.root in .http-forge/http-forge.config.json if needed.'
    );
    container.dispose();
    process.exit(2);
  }

  const requestJsonPath = findRequestJson(baseDir, collectionRef, requestRef, folderRef);
  if (!requestJsonPath) {
    console.error(`Error: could not find request "${requestRef}" in collection "${collectionRef}"`);
    container.dispose();
    process.exit(2);
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { generateSnippet, parseRequest } = require('@http-forge/codegen');
    const collectionDir = path.dirname(requestJsonPath.replace(/\/[^/]+\/request\.json$/, ''));
    const req = parseRequest(requestJsonPath, collectionDir);
    if (!req) {
      console.error('Error: failed to parse request.json');
      container.dispose();
      process.exit(2);
    }

    if (environment) {
      req.url = container.environmentConfig.resolveVariables(req.url, environment);

      if (req.headers) {
        for (const [k, v] of Object.entries(req.headers)) {
          req.headers[k] = container.environmentConfig.resolveVariables(String(v), environment);
        }
      }

      if (req.queryParams) {
        for (const [k, v] of Object.entries(req.queryParams)) {
          req.queryParams[k] = container.environmentConfig.resolveVariables(String(v), environment);
        }
      }

      if (typeof req.body === 'string') {
        req.body = container.environmentConfig.resolveVariables(req.body, environment);
      } else if (req.body && typeof req.body === 'object') {
        req.body = container.environmentConfig.resolveVariablesInObject(req.body, environment);
      }
    }

    process.stdout.write(generateSnippet(req, lang) + '\n');
    container.dispose();
    process.exit(0);
  } catch {
    try {
      const container = createNodeContainer(workspace);
      const raw = JSON.parse(fs.readFileSync(requestJsonPath, 'utf-8'));
      const method = (raw.method ?? 'GET').toUpperCase();
      const url = environment
        ? container.environmentConfig.resolveVariables(raw.url ?? '', environment)
        : (raw.url ?? '');
      const headers: Array<[string, string]> = (raw.headers ?? [])
        .filter((h: any) => h.enabled !== false)
        .map((h: any) => {
          const value = environment
            ? container.environmentConfig.resolveVariables(String(h.value ?? ''), environment)
            : String(h.value ?? '');
          return [h.name as string, value] as [string, string];
        });

      if (lang === 'curl') {
        const parts = [`curl -X ${method} '${url}'`];
        for (const [k, v] of headers) parts.push(`  -H '${k}: ${v}'`);
        process.stdout.write(parts.join(' \\\n') + '\n');
        container.dispose();
        process.exit(0);
      } else {
        console.error('Install @http-forge/codegen for fetch/python snippet support.');
        container.dispose();
        process.exit(2);
      }
    } catch (e) {
      console.error(`Error reading request.json: ${(e as Error).message}`);
      try { container.dispose(); } catch { /* best-effort */ }
      process.exit(2);
    }
  }
}

function findRequestJson(
  baseDir: string,
  collectionRef: string,
  requestRef: string,
  folderRef?: string
): string | null {
  let collectionDirs: string[];
  try {
    collectionDirs = fs.readdirSync(baseDir).filter((d) =>
      fs.statSync(path.join(baseDir, d)).isDirectory()
    );
  } catch { return null; }

  const q = collectionRef.toLowerCase();
  const matchedCols = collectionDirs.filter(
    (d) => d === collectionRef || d.toLowerCase().includes(q)
  );

  for (const col of matchedCols) {
    const found = searchRequestJson(path.join(baseDir, col), requestRef, folderRef);
    if (found) return found;
  }
  return null;
}

function searchRequestJson(dir: string, requestRef: string, folderRef?: string): string | null {
  let entries: string[];
  try { entries = fs.readdirSync(dir); } catch { return null; }

  const q = requestRef.toLowerCase();
  for (const entry of entries) {
    const full = path.join(dir, entry);
    if (!fs.statSync(full).isDirectory()) continue;

    const candidate = path.join(full, 'request.json');
    if (fs.existsSync(candidate) && (entry === requestRef || entry.toLowerCase().includes(q))) {
      return candidate;
    }
    const found = searchRequestJson(full, requestRef, folderRef);
    if (found) return found;
  }
  return null;
}
