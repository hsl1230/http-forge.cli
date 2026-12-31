/**
 * Local HTTP viewer server for a resolved HTTP Forge collection.
 *
 * Owns the Node HTTP transport and route table; browser assets, request
 * mapping, and tree projection live in their own modules.
 */

import {
  buildResultFileName,
  createNodeContainerWithOptions,
  PersistentCookieJar,
  flattenRequests,
  generateCollectionDocs,
  resolveCollectionRef,
  runCollection,
  runFolder,
  runRequest,
  runSuite,
  runSuites,
  ResultStorageService,
  resolveSuiteDirectory,
  suiteRefForSuite,
  TestSuiteStore,
  type Collection,
  type CollectionFolderItem,
  type CollectionRequest,
  type CollectionRequestItem,
  type ConsoleOutputSource,
  type ISuiteRunObserver,
  type RequestAuth,
  type ResultSummary,
  type ServiceContainer,
  type SuiteFlowNode,
  type SuiteRequestNode,
  type TestSuite,
} from '@http-forge/core';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import path from 'node:path';
import { URL } from 'node:url';
import { openBrowser, openBrowserApp } from '../common/browser';
import { ViewerMcpController } from './mcp-controller';
import { readBody, readJsonObject, sendJson } from '../common/http-helpers';
import {
  formatConsoleEntry,
  formatRunCompleteSummary,
  formatScriptConsoleEntry,
  type LiveLogEntry,
  type LiveLogLevel,
  type LiveRunSummaryLike,
} from './live-console';
import { createViewerConsoleService, ViewerConsoleLog } from './viewer-console';
import {
  HTTP_METHODS,
  normalizeBodyForSave,
  normalizeSchemaForSave,
  toKeyValueEntries,
  toParamRecord,
  toRequestDetail,
  toScripts,
  toSettings,
  toUnknownRecord,
  toWebSocketConfig,
} from '../common/request-mappers';
import { renderCollectionEditorPage } from '../pages/collection-editor-page';
import { renderEnvironmentEditorPage } from '../pages/environment-editor-page';
import { renderFolderEditorPage } from '../pages/folder-editor-page';
import { renderRunnerPage, withViewerChrome } from '../pages/runner-page';
import { renderViewerIndexPage } from '../pages/index-page';
import { renderSuiteEditorPage } from '../pages/suite-editor-page';
import { renderSuiteScriptPage } from '../pages/suite-script-page';
import { FAVICON_SVG } from '../common/icons';
import type { RunnerRequest, ViewArgs, ViewerWorkspace } from '../common/types';
import { buildSuiteTree, mapCollectionItems } from '../common/workspace-tree';

/**
 * Locate the Monaco build copied by `scripts/copy-monaco.js`.
 *
 * The asset step writes `dist/view/monaco/vs`, a sibling of this module's
 * `dist/view/server/` output. Returning null lets the asset route answer 404,
 * which the client treats as "use the CDN" rather than as a fatal error.
 */
function resolveMonacoRoot(): string | null {
  const candidate = path.join(__dirname, '..', 'monaco', 'vs');
  try {
    return fs.statSync(candidate).isDirectory() ? candidate : null;
  } catch {
    return null;
  }
}

/** Depth-first folder lookup with its display path. */
function findFolderEntry(
  items: Collection['items'],
  folderId: string,
  parentPath = '',
): { folder: CollectionFolderItem; path: string } | undefined {
  for (const item of items) {
    if (item.type !== 'folder') continue;
    const path = parentPath ? `${parentPath}/${item.name}` : item.name;
    if (item.id === folderId) return { folder: item, path };
    const nested = findFolderEntry(item.items ?? [], folderId, path);
    if (nested) return nested;
  }
  return undefined;
}

interface LiveRunRecord {
  id: string;
  kind: 'suite' | 'collection' | 'folder';
  label: string;
  status: 'running' | 'completed' | 'error';
  logs: LiveLogEntry[];
  results: Array<Record<string, unknown>>;
  progress?: Record<string, unknown>;
  summary?: unknown;
  suiteRunId?: string;
  error?: string;
  startedAt: string;
  finishedAt?: string;
}

function pushLiveLog(record: LiveRunRecord, level: LiveLogLevel, line: string): void {
  record.logs.push({ level, line, timestamp: new Date().toISOString() });
}

/**
 * Settle a live run and emit the closing `Run complete:` channel line.
 *
 * The extension writes that line from the suite-run handler's `finally` block,
 * i.e. after the observer's `onRunFinish` (which may log `Run error`) and after
 * the surrounding `catch` (which logs `Run error` a second time). Emitting it
 * here — from each run's `.finally` — preserves that ordering and makes the
 * line appear for completed, aborted, and failed runs alike.
 */
function finishLiveRun(record: LiveRunRecord): void {
  // Match the extension's `finally` block: reconcile the bar to the requests
  // that actually executed so a run that finished below its estimate still
  // reports 100% (and an aborted run reports its real progress).
  const progress = record.progress ?? {};
  const completed = record.results.length;
  const current = completed > 0 ? completed : Number(progress.current ?? 0);
  record.progress = { ...progress, current, total: Math.max(current, 1) };

  // `record.summary` is populated by the observer's `onRunFinish`; fall back to
  // the last progress tick when a run failed before that fired, mirroring the
  // extension, whose `StatisticsService` summary always exists.
  const summary = (record.summary ?? progressAsSummary(record.progress)) as LiveRunSummaryLike;
  pushLiveLog(record, 'info', formatConsoleEntry('info', formatRunCompleteSummary(summary), 'Test Suite').line);
  record.finishedAt = record.finishedAt ?? new Date().toISOString();
}

/** Shape the last progress tick like a run summary. */
function progressAsSummary(progress: Record<string, unknown> | undefined): LiveRunSummaryLike {
  const count = (key: string): number => {
    const value = progress?.[key];
    return typeof value === 'number' ? value : 0;
  };
  return {
    passed: count('passed'),
    warned: count('warned'),
    failed: count('failed'),
    skipped: count('skipped'),
  };
}

function createLiveRun(
  runs: Map<string, LiveRunRecord>,
  kind: LiveRunRecord['kind'],
  label: string,
): LiveRunRecord {
  const record: LiveRunRecord = {
    id: randomUUID(),
    kind,
    label,
    status: 'running',
    logs: [],
    results: [],
    startedAt: new Date().toISOString(),
  };
  runs.set(record.id, record);
  if (runs.size > 50) {
    const oldest = runs.keys().next().value;
    if (oldest) runs.delete(oldest);
  }
  return record;
}

/**
 * Observer that mirrors the VS Code extension's suite-run handler: same
 * `Starting run` / `Run complete` / `Run error` / `Run stopped by user` lines
 * at the same severities, and `onLog` forwarded at its own level instead of
 * being flattened into the message text.
 */
function createLiveObserver(record: LiveRunRecord): ISuiteRunObserver {
  return {
    onRunStart: (info) => {
      record.suiteRunId = info.runId;
      // Seed the progress bar from the estimate, like the extension's webview.
      record.progress = {
        current: 0,
        total: info.totalRequests,
        passed: 0,
        failed: 0,
        warned: 0,
        skipped: 0,
      };
      pushLiveLog(
        record,
        'info',
        formatConsoleEntry(
          'info',
          `Starting run: ${info.totalRequests} estimated request calls across ${info.iterations} iteration(s)`,
          'Test Suite',
        ).line,
      );
    },
    onRequestResult: (info) => {
      const result = info.result;
      // The extension's channel does not print a per-request line here (it only
      // pushes webview messages), so keep this branch to result bookkeeping.
      record.results.push({
        name: result.name,
        requestId: result.requestId,
        method: result.executedRequest?.method ?? 'GET',
        url: result.executedRequest?.url,
        status: result.response?.status,
        passed: result.passed,
        warned: result.warned === true,
        duration: result.duration,
        assertions: result.assertions?.length ?? 0,
        failedAssertions: result.assertions?.filter((assertion) => !assertion.passed).length ?? 0,
        iteration: info.iteration,
        collectionId: info.collectionId,
        collectionName: info.collectionName,
        groupPath: info.groupPath,
        groupType: info.groupType,
        httpDuration: result.response?.time ?? result.duration,
        resultFile: buildResultFileName(info.summary.i, info.summary.it, info.summary.r),
      });
    },
    onProgress: (progress) => {
      // Never let the estimate lag the executed count (the extension clamps the
      // same way), so the bar cannot overshoot and the text never reads 12 / 10.
      record.progress = { ...progress, total: Math.max(progress.total, progress.current) };
    },
    onRunFinish: (info) => {
      record.summary = info.summary;
      if (info.status === 'error' && info.error) {
        pushLiveLog(record, 'error', formatConsoleEntry('error', `Run error: ${info.error}`, 'Test Suite').line);
      }
      // The extension's `Run complete` line comes from the handler's `finally`
      // block — after the observer and after the catch that re-logs a run
      // error. `finishLiveRun` emits it at the same point (see each run's
      // `.finally`), so the ordering matches: error(s) first, summary last.
    },
    onLog: (level, message) => {
      pushLiveLog(record, level, formatConsoleEntry(level, message, 'Test Suite').line);
    },
  };
}

/**
 * The extension logs script output through `ConsoleService.logRawLines(output,
 * '<requestName> [<phase>]')`, which unwraps each `[level] message` line and
 * re-emits it at that severity with the source prefix. Do the same here.
 */
function liveConsoleOutputHandler(
  record: LiveRunRecord,
): (messages: string[], source: ConsoleOutputSource) => void {
  return (messages, source) => {
    const sourceLabel = `${source.requestName} [${source.phase}]`;
    for (const message of messages) {
      const entry = formatScriptConsoleEntry(message, sourceLabel);
      pushLiveLog(record, entry.level, entry.line);
    }
  };
}

/**
 * Component suite ids for a persisted composite plan. Composite suites store
 * external suite refs, not source ids; map the refs back so the run uses core
 * `runSuites` (which builds folder hooks once) instead of `runSuite` (which
 * would also discover the root hook chain and duplicate it).
 */
async function resolveCompositeSuiteIds(
  container: ServiceContainer,
  suite: TestSuite,
): Promise<string[] | undefined> {
  if (!suite.isTemporary || !suite.id.startsWith('composite-')) return undefined;
  const suites = await container.testSuite.getAllSuites();
  const idByRef = new Map(
    suites
      .filter((candidate) => !candidate.isTemporary)
      .map((candidate) => [suiteRefForSuite(candidate), candidate.id]),
  );
  const ids = new Set<string>();
  for (const node of suite.nodes) {
    if (node.type !== 'suite' || node.hook === true) continue;
    const id = idByRef.get(String(node.suiteRef ?? ''));
    if (id) ids.add(id);
  }
  return ids.size ? [...ids] : undefined;
}

function openBrowserOnListen(url: string, shouldOpen: boolean, app?: boolean): void {
  if (shouldOpen) (app ? openBrowserApp : openBrowser)(url);
}

export async function startViewer(parsed: ViewArgs): Promise<void> {
  // Host console channel: core diagnostics (ModuleLoader, …) are buffered here
  // and rendered by the runner page instead of being written to the terminal.
  const consoleLog = new ViewerConsoleLog();
  const consoleService = createViewerConsoleService(consoleLog);
  const container = createNodeContainerWithOptions(parsed.workspace, { consoleService });
  const cookieJar = new PersistentCookieJar(container.cookie);
  const mcpController = new ViewerMcpController(
    parsed.workspace,
    (() => {
      try {
        const port = container.config.getMcpConfig?.().port;
        return typeof port === 'number' && Number.isFinite(port) ? port : 3100;
      } catch {
        return 3100;
      }
    })(),
  );
  let sessionVariables: Record<string, string> = {};
  // Serialize runs that share the long-lived container so run-scoped state
  // (script module loader, secret resolver caches) cannot interleave.
  let runQueue: Promise<unknown> = Promise.resolve();
  const runWithLock = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = runQueue.then(fn, fn);
    runQueue = next.catch(() => undefined);
    return next;
  };
  let collection: Collection | null = null;
  let environments: string[] = [];
  let selectedEnvironment: string | undefined;
  const variableKeys = new Set<string>();
  try {
    const collections = container.collection.getAllCollections();
    // `--collection` is optional: without it the viewer opens with the first
    // collection selected and lets the user switch from the tree.
    if (!parsed.collectionRef) {
      collection = collections[0] ?? null;
    } else {
      ({ collection } = resolveCollectionRef(collections, parsed.collectionRef));
    }
    environments = container.environmentConfig.getEnvironmentNames();
    selectedEnvironment = parsed.environment
      ?? (environments.includes(container.environmentConfig.getSelectedEnvironment())
        ? container.environmentConfig.getSelectedEnvironment()
        : environments[0]);
    for (const environment of container.environmentConfig.getAllEnvironments()) {
      for (const key of Object.keys(environment.variables ?? {})) variableKeys.add(key);
    }
    if (collection) {
      for (const key of Object.keys(collection.variables ?? {})) variableKeys.add(key);
    }
  } catch (error) {
    container.dispose();
    throw error;
  }

  const allCollections = container.collection.getAllCollections();
  const files = new Map<string, string>();
  for (const candidate of allCollections) {
    const prefix = `collections/${candidate.id}/`;
    for (const file of generateCollectionDocs(candidate).files) {
      files.set(prefix + file.path, file.content);
    }
  }
  const indexCollections = allCollections.map((candidate) => ({
    id: candidate.id,
    name: candidate.name,
    description: candidate.description,
    requestCount: flattenRequests(candidate).length,
  }));
  files.set('index.html', renderViewerIndexPage(indexCollections));

  // Monaco is copied into dist/view/monaco/vs at build time. Resolve it once at
  // startup: a missing directory means the build skipped the asset step, and the
  // viewer then falls back to the CDN loader instead of serving 404s.
  const monacoRoot = resolveMonacoRoot();

  const requestSummaries = (target: Collection): RunnerRequest[] =>
    flattenRequests(target).map(({ request, folderPath }) => ({
      id: request.id,
      name: request.name,
      method: request.method,
      url: request.url,
      folderPath,
    }));
  const resolveCollection = (id?: string | null): Collection | undefined =>
    id ? container.collection.getCollectionById(id) : collection;

  /** Depth-first search for a suite request node by its folder slug. */
  const findSuiteRequestNode = (
    nodes: SuiteFlowNode[] | undefined,
    slug: string,
  ): SuiteRequestNode | undefined => {
    for (const node of nodes ?? []) {
      if (node.type === 'request' && node.request?.slug === slug) return node;

      const childLists: Array<SuiteFlowNode[] | undefined> = [];
      if ('nodes' in node) childLists.push(node.nodes);
      if ('then' in node) childLists.push(node.then);
      if ('else' in node) childLists.push(node.else);
      if ('default' in node) childLists.push(node.default);
      if ('elseif' in node && Array.isArray(node.elseif)) {
        for (const branch of node.elseif) childLists.push(branch.nodes);
      }
      if ('cases' in node && Array.isArray(node.cases)) {
        for (const entry of node.cases) childLists.push(entry.nodes);
      }
      for (const list of childLists) {
        const found = findSuiteRequestNode(list, slug);
        if (found) return found;
      }
    }
    return undefined;
  };

  const suiteStore = (suite: TestSuite): TestSuiteStore => {
    const store = new TestSuiteStore(container.collection);
    store.setSuite(suite);
    store.setSuiteDir(resolveSuiteDirectory(container.config.getSuitesPath(), suite));
    return store;
  };

  const loadSuiteRequestTarget = async (suiteId: string, slug: string) => {
    const suite = await container.testSuite.getSuite(suiteId);
    if (!suite) return undefined;
    const node = findSuiteRequestNode(suite.nodes, slug);
    if (!node) return undefined;
    const store = suiteStore(suite);
    return { suite, node, store, entry: store.resolveRequestEntry(node.request) };
  };
  const collectionList = () => container.collection.getAllCollections().map((candidate) => ({
    id: candidate.id,
    name: candidate.name,
    requestCount: flattenRequests(candidate).length,
  }));

  const workspaceTree = async () => ({
    collections: container.collection.getAllCollections().map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      type: 'collection',
      children: mapCollectionItems(candidate.items),
    })),
    suites: buildSuiteTree(await container.testSuite.getAllSuites()),
    // Names/active only: environment values may contain secrets.
    environments: container.environmentConfig.getAllEnvironments()
      .map((environment) => ({
        name: environment.name,
        active: environment.name === selectedEnvironment,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    selectedEnvironment,
  });

  const workspace: ViewerWorkspace = {
    collectionId: collection?.id ?? null,
    collectionName: collection?.name ?? '',
    collections: collectionList(),
    environments,
    selectedEnvironment,
  };
  files.set('runner.html', renderRunnerPage(collection?.name ?? '', workspace));
  files.set('collection.html', renderCollectionEditorPage());
  files.set('folder.html', renderFolderEditorPage());
  files.set('suite.html', renderSuiteEditorPage());
  files.set('suite-script.html', renderSuiteScriptPage());
  files.set('environment.html', renderEnvironmentEditorPage());
  const liveRuns = new Map<string, LiveRunRecord>();
  const liveRunAborts = new Map<string, AbortController>();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);

    // DNS-rebinding guard: accept only loopback (or the explicitly bound host).
    const hostHeader = (req.headers.host ?? '').replace(/:\d+$/, '');
    const allowedHosts = new Set(['127.0.0.1', 'localhost', '::1', '[::1]', parsed.host]);
    if (!['0.0.0.0', '::'].includes(parsed.host) && !allowedHosts.has(hostHeader)) {
      sendJson(res, 403, { error: `Host not allowed: ${hostHeader}` });
      return;
    }

    try {
      const segments = pathname.split('/').filter(Boolean);
      const { handleMetaRoutes } = await import('./routes/meta-routes');
      const metaHandled = await handleMetaRoutes(
        {
          container,
          collection,
          environments,
          selectedEnvironment,
          variableKeys,
          getSessionVariables: () => sessionVariables,
          collectionList,
          consoleLog,
          sendJson,
          readJsonObject,
        },
        req, res, pathname, segments, url,
      );
      if (metaHandled) return;

      if (pathname === '/api/mcp/status' && req.method === 'GET') {
        sendJson(res, 200, mcpController.status());
        return;
      }

      if (pathname === '/api/mcp/start' && req.method === 'POST') {
        try {
          sendJson(res, 200, await mcpController.start());
        } catch (error) {
          sendJson(res, 500, {
            error: error instanceof Error ? error.message : String(error),
          });
        }
        return;
      }

      if (pathname === '/api/mcp/stop' && req.method === 'POST') {
        sendJson(res, 200, await mcpController.stop());
        return;
      }

      if (segments[0] === 'api' && segments[1] === 'suites' && segments[3] === 'external') {
        const { handleSuiteExternalRoutes } = await import('./routes/suite-external-routes');
        const externalHandled = await handleSuiteExternalRoutes({ container }, req, res, segments, url);
        if (externalHandled) return;
      }

      if (segments[0] === 'api' && segments[1] === 'suites' && segments[3] === 'references') {
        const { handleSuiteReferenceRoutes } = await import('./routes/suite-reference-routes');
        const referenceHandled = await handleSuiteReferenceRoutes({ container }, req, res, segments, url);
        if (referenceHandled) return;
      }

      if (pathname === '/api/requests') {
        const target = resolveCollection(url.searchParams.get('collectionId'));
        if (!target) {
          sendJson(res, 404, { error: 'Collection not found' });
          return;
        }
        sendJson(res, 200, requestSummaries(target));
        return;
      }

      if (pathname === '/api/request') {
        const id = url.searchParams.get('id') ?? '';
        const target = resolveCollection(url.searchParams.get('collectionId'));
        if (!target) {
          sendJson(res, 404, { error: 'Collection not found' });
          return;
        }
        const summary = requestSummaries(target).find((request) => request.id === id);
        if (!summary) {
          sendJson(res, 404, { error: `Unknown request id: ${id}` });
          return;
        }
        const detail = container.collection.getRequestDetail(target.id, id);
        const request = detail ?? flattenRequests(target).find(({ request: candidate }) => candidate.id === id)?.request;
        if (!request) {
          sendJson(res, 404, { error: `Request detail not found: ${id}` });
          return;
        }
        sendJson(res, 200, toRequestDetail(summary, request));
        return;
      }

      if (pathname.startsWith('/api/graphql/')) {
        const { handleGraphQLRoutes } = await import('./routes/graphql-routes');
        const handled = await handleGraphQLRoutes(
          { container, selectedEnvironment, sendJson, readJsonObject },
          req, res, pathname,
        );
        if (handled) return;
      }

      if (pathname === '/api/run' && req.method === 'POST') {
        const { handleRunRoutes } = await import('./routes/run-routes');
        const handled = await handleRunRoutes(
          {
            container,
            parsed,
            selectedEnvironment,
            environments,
            cookieJar,
            sessionVariables,
            setSessionVariables: (v) => { sessionVariables = v; },
            resolveCollection: (id) => resolveCollection(id),
            requestSummaries: (target) => requestSummaries(target),
            runWithLock: <T>(fn: () => Promise<T>) => {
              const next = runQueue.then(fn, fn);
              runQueue = next.catch(() => undefined);
              return next;
            },
            sendJson,
            readJsonObject,
            readBody,
          },
          req, res, pathname, url,
        );
        if (handled) return;
      }

      if (pathname === '/api/suites' && req.method === 'GET') {
        const { handleSuiteRoutes } = await import('./routes/suite-routes');
        const handled = await handleSuiteRoutes(
          { container, sendJson, readJsonObject },
          req, res, pathname, ['api', 'suites'],
        );
        if (handled) return;
      }

      if (pathname === '/api/suites/temp' && req.method === 'POST') {
        const body = await readJsonObject(req);
        const collectionId = String(body.collectionId ?? '').trim();
        if (!collectionId) {
          sendJson(res, 400, { error: 'collectionId is required' });
          return;
        }
        const folderPath = typeof body.folderPath === 'string' ? body.folderPath.trim() : '';
        const recursive = body.recursive !== false;
        const suite = folderPath
          ? await container.testSuite.createTempSuiteFromFolder(collectionId, folderPath, recursive)
          : await container.testSuite.createTempSuiteFromCollection(collectionId);
        if (!suite) {
          sendJson(res, 404, { error: folderPath ? 'No requests found under folder' : 'Collection not found' });
          return;
        }
        sendJson(res, 201, { id: suite.id, name: suite.name });
        return;
      }

      if (pathname === '/api/run/suite' && req.method === 'POST') {
        const body = await readJsonObject(req);
        const suiteId = String(body.suiteId ?? '').trim();
        if (!suiteId) {
          sendJson(res, 400, { error: 'suiteId is required' });
          return;
        }
        if (environments.length === 0) {
          sendJson(res, 400, { error: 'No environments are configured.' });
          return;
        }
        const environment = typeof body.environment === 'string' && body.environment
          ? body.environment
          : selectedEnvironment;
        const suite = await container.testSuite.getSuite(suiteId);
        const compositeSuiteIds = suite ? await resolveCompositeSuiteIds(container, suite) : undefined;
        const result = compositeSuiteIds && suite
          ? await runSuites({
              workspaceFolder: parsed.workspace,
              suiteIds: compositeSuiteIds,
              consoleService,
              name: suite.name,
              iterations: suite.config.iterations,
              stopOnError: suite.config.stopOnError,
              delay: suite.config.delayBetweenRequests,
              environment,
              include: ['perRequest'],
            })
          : await runSuite({
              workspaceFolder: parsed.workspace,
              suiteId,
              environment,
              consoleService,
              include: ['perRequest'],
            });
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/run/collection' && req.method === 'POST') {
        const body = await readJsonObject(req);
        const collectionId = typeof body.collectionId === 'string' ? body.collectionId : collection?.id;
        if (!collectionId) {
          sendJson(res, 400, { error: 'No collection available.' });
          return;
        }
        if (environments.length === 0) {
          sendJson(res, 400, { error: 'No environments are configured.' });
          return;
        }
        const environment = typeof body.environment === 'string' && body.environment
          ? body.environment
          : selectedEnvironment;
        const result = await runCollection({
          workspaceFolder: parsed.workspace,
          collectionId,
          environment,
          consoleService,
          include: ['perRequest'],
        });
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/run/folder' && req.method === 'POST') {
        const body = await readJsonObject(req);
        const collectionId = typeof body.collectionId === 'string' ? body.collectionId : collection?.id;
        if (!collectionId) {
          sendJson(res, 400, { error: 'No collection available.' });
          return;
        }
        const folderPath = String(body.folderPath ?? '').trim();
        if (!folderPath) {
          sendJson(res, 400, { error: 'folderPath is required' });
          return;
        }
        if (environments.length === 0) {
          sendJson(res, 400, { error: 'No environments are configured.' });
          return;
        }
        const environment = typeof body.environment === 'string' && body.environment
          ? body.environment
          : selectedEnvironment;
        const result = await runFolder({
          workspaceFolder: parsed.workspace,
          collectionId,
          folderPath,
          environment,
          consoleService,
          include: ['perRequest'],
        });
        sendJson(res, 200, result);
        return;
      }

      // ── Live runs (background + polling) ─────────────────────────────────
      if (pathname === '/api/live/run/suite' && req.method === 'POST') {
        const body = await readJsonObject(req);
        const suiteId = String(body.suiteId ?? '').trim();
        if (!suiteId) {
          sendJson(res, 400, { error: 'suiteId is required' });
          return;
        }
        const environment = typeof body.environment === 'string' && body.environment
          ? body.environment
          : selectedEnvironment;
        const suite = await container.testSuite.getSuite(suiteId);
        const compositeSuiteIds = suite ? await resolveCompositeSuiteIds(container, suite) : undefined;
        const record = createLiveRun(liveRuns, 'suite', `Suite ${suiteId}`);
        const abort = new AbortController();
        liveRunAborts.set(record.id, abort);
        const liveRun = compositeSuiteIds && suite
          ? runSuites({
              workspaceFolder: parsed.workspace,
              suiteIds: compositeSuiteIds,
              consoleService,
              name: suite.name,
              iterations: suite.config.iterations,
              stopOnError: suite.config.stopOnError,
              delay: suite.config.delayBetweenRequests,
              environment,
              include: ['perRequest'],
              abortSignal: abort.signal,
              observer: createLiveObserver(record),
              onConsoleOutput: liveConsoleOutputHandler(record),
            })
          : runSuite({
              workspaceFolder: parsed.workspace,
              suiteId,
              environment,
              consoleService,
              include: ['perRequest'],
              abortSignal: abort.signal,
              observer: createLiveObserver(record),
              onConsoleOutput: liveConsoleOutputHandler(record),
            });
        void liveRun
          .then((result) => {
            record.status = 'completed';
            record.summary = record.summary ?? (result as { summary?: unknown })?.summary;
            record.finishedAt = new Date().toISOString();
          })
          .catch((error) => {
            record.status = 'error';
            record.error = error instanceof Error ? error.message : String(error);
            pushLiveLog(record, 'error', formatConsoleEntry('error', `Run error: ${record.error}`, 'Test Suite').line);
            record.finishedAt = new Date().toISOString();
          })
          .finally(() => {
            liveRunAborts.delete(record.id);
            finishLiveRun(record);
          });
        sendJson(res, 202, { runId: record.id });
        return;
      }

      if (pathname === '/api/live/run/collection' && req.method === 'POST') {
        const body = await readJsonObject(req);
        const collectionId = typeof body.collectionId === 'string' ? body.collectionId : collection?.id;
        if (!collectionId) {
          sendJson(res, 400, { error: 'No collection available.' });
          return;
        }
        const environment = typeof body.environment === 'string' && body.environment
          ? body.environment
          : selectedEnvironment;
        const record = createLiveRun(liveRuns, 'collection', `Collection ${collectionId}`);
        const abort = new AbortController();
        liveRunAborts.set(record.id, abort);
        void runCollection({
          workspaceFolder: parsed.workspace,
          collectionId,
          environment,
          consoleService,
          include: ['perRequest'],
          abortSignal: abort.signal,
          observer: createLiveObserver(record),
          onConsoleOutput: liveConsoleOutputHandler(record),
        })
          .then((result) => {
            record.status = 'completed';
            record.summary = record.summary ?? (result as { summary?: unknown })?.summary;
            record.finishedAt = new Date().toISOString();
          })
          .catch((error) => {
            record.status = 'error';
            record.error = error instanceof Error ? error.message : String(error);
            pushLiveLog(record, 'error', formatConsoleEntry('error', `Run error: ${record.error}`, 'Test Suite').line);
            record.finishedAt = new Date().toISOString();
          })
          .finally(() => {
            liveRunAborts.delete(record.id);
            finishLiveRun(record);
          });
        sendJson(res, 202, { runId: record.id });
        return;
      }

      if (pathname === '/api/live/run/folder' && req.method === 'POST') {
        const body = await readJsonObject(req);
        const collectionId = typeof body.collectionId === 'string' ? body.collectionId : collection?.id;
        if (!collectionId) {
          sendJson(res, 400, { error: 'No collection available.' });
          return;
        }
        const folderPath = String(body.folderPath ?? '').trim();
        if (!folderPath) {
          sendJson(res, 400, { error: 'folderPath is required' });
          return;
        }
        const environment = typeof body.environment === 'string' && body.environment
          ? body.environment
          : selectedEnvironment;
        const record = createLiveRun(liveRuns, 'folder', `Folder ${folderPath}`);
        const abort = new AbortController();
        liveRunAborts.set(record.id, abort);
        void runFolder({
          workspaceFolder: parsed.workspace,
          collectionId,
          folderPath,
          environment,
          consoleService,
          include: ['perRequest'],
          abortSignal: abort.signal,
          observer: createLiveObserver(record),
          onConsoleOutput: liveConsoleOutputHandler(record),
        })
          .then((result) => {
            record.status = 'completed';
            record.summary = record.summary ?? (result as { summary?: unknown })?.summary;
            record.finishedAt = new Date().toISOString();
          })
          .catch((error) => {
            record.status = 'error';
            record.error = error instanceof Error ? error.message : String(error);
            pushLiveLog(record, 'error', formatConsoleEntry('error', `Run error: ${record.error}`, 'Test Suite').line);
            record.finishedAt = new Date().toISOString();
          })
          .finally(() => {
            liveRunAborts.delete(record.id);
            finishLiveRun(record);
          });
        sendJson(res, 202, { runId: record.id });
        return;
      }

      const stopMatch = pathname.match(/^\/api\/live\/([^/]+)\/stop$/);
      if (stopMatch && req.method === 'POST') {
        const runId = decodeURIComponent(stopMatch[1]);
        const abort = liveRunAborts.get(runId);
        if (!abort) {
          sendJson(res, 404, { error: 'Live run not found or already finished' });
          return;
        }
        abort.abort();
        const record = liveRuns.get(runId);
        if (record) {
          pushLiveLog(record, 'warn', formatConsoleEntry('warn', 'Run stopped by user', 'Test Suite').line);
        }
        sendJson(res, 200, { stopped: true, runId });
        return;
      }

      const liveMatch = pathname.match(/^\/api\/live\/([^/]+)$/);
      if (liveMatch && req.method === 'GET') {
        const record = liveRuns.get(decodeURIComponent(liveMatch[1]));
        if (!record) {
          sendJson(res, 404, { error: 'Live run not found' });
          return;
        }
        sendJson(res, 200, record);
        return;
      }

      // ── Collection / folder / request management ────────────────────────
      if (segments[0] === 'api' && segments[1] === 'collections') {
        const { handleCollectionImportExportRoutes } = await import('./routes/collection-import-export-routes');
        const importExportHandled = await handleCollectionImportExportRoutes(
          { container },
          req,
          res,
          segments,
          url,
        );
        if (importExportHandled) return;

        const collectionId = segments[2];

        if (segments.length === 2) {
          const { handleCollectionCollectionRoutes } = await import('./routes/collection-routes');
          const handled = await handleCollectionCollectionRoutes(
            { container, sendJson, readJsonObject },
            req,
            res,
            pathname,
            segments,
          );
          if (handled) return;
        }

        if (collectionId) {
          if (segments.length === 3) {
            if (req.method === 'GET') {
              const target = container.collection.getCollectionById(collectionId);
              if (!target) {
                sendJson(res, 404, { error: 'Collection not found' });
                return;
              }
              sendJson(res, 200, {
                id: target.id,
                name: target.name,
                description: target.description ?? '',
                variables: target.variables ?? {},
                auth: target.auth ?? { type: 'inherit' },
                scripts: target.scripts ?? {},
                requestCount: flattenRequests(target).length,
              });
              return;
            }
            if (req.method === 'PUT') {
              const target = container.collection.getCollectionById(collectionId);
              if (!target) {
                sendJson(res, 404, { error: 'Collection not found' });
                return;
              }
              const body = await readJsonObject(req);
              if (typeof body.name === 'string' && body.name.trim()) target.name = body.name.trim();
              if (typeof body.description === 'string') target.description = body.description;
              if (body.variables && typeof body.variables === 'object' && !Array.isArray(body.variables)) {
                target.variables = Object.fromEntries(
                  Object.entries(body.variables as Record<string, unknown>)
                    .map(([key, value]) => [key, String(value ?? '')]),
                );
              }
              if (body.auth && typeof body.auth === 'object' && !Array.isArray(body.auth)) {
                target.auth = body.auth as RequestAuth;
              }
              const scripts = toScripts(body.scripts);
              if (scripts) target.scripts = scripts;
              await container.collection.saveCollection(target);
              sendJson(res, 200, { updated: true, id: target.id, name: target.name });
              return;
            }
            if (req.method === 'PATCH') {
              const body = await readJsonObject(req);
              const name = String(body.name ?? '').trim();
              if (!name) {
                sendJson(res, 400, { error: 'name is required' });
                return;
              }
              sendJson(res, 200, { updated: await container.collection.renameCollection(collectionId, name) });
              return;
            }
            if (req.method === 'DELETE') {
              sendJson(res, 200, { deleted: await container.collection.deleteCollection(collectionId) });
              return;
            }
          }

          if (segments.length === 4 && segments[3] === 'duplicate' && req.method === 'POST') {
            const body = await readJsonObject(req);
            const newName = String(body.name ?? '').trim() || undefined;
            const duplicate = await container.collection.duplicateCollection(collectionId, newName ?? (container.collection.getCollectionById(collectionId)?.name + ' (Copy)')!);
            sendJson(res, 201, { id: duplicate.id, name: duplicate.name });
            return;
          }

          if (segments.length === 4 && segments[3] === 'requests' && req.method === 'POST') {
            const body = await readJsonObject(req);
            const created = await container.collection.createRequest({
              collectionId,
              ...(typeof body.parentId === 'string' ? { parentId: body.parentId } : {}),
              name: String(body.name ?? 'New Request').trim() || 'New Request',
              method: 'GET',
              url: '',
            });
            sendJson(res, 201, created);
            return;
          }

          if (segments.length === 5 && segments[3] === 'requests') {
            const requestId = segments[4];
            if (req.method === 'PATCH') {
              const body = await readJsonObject(req);
              const updates: Partial<CollectionRequestItem> = {};
              if (typeof body.name === 'string') updates.name = body.name;
              if (typeof body.method === 'string') updates.method = body.method;
              if (typeof body.url === 'string') updates.url = body.url;
              if (body.requestType === 'http' || body.requestType === 'websocket') {
                updates.requestType = body.requestType;
              }
              const websocket = toWebSocketConfig(body.websocket);
              if (websocket) updates.websocket = websocket;
              else if (body.requestType === 'http') updates.websocket = undefined;
              const headers = toKeyValueEntries(body.headers);
              if (headers) updates.headers = headers;
              const query = toKeyValueEntries(body.query);
              if (query) updates.query = query;
              const currentRequest = container.collection.findRequest(collectionId, requestId);
              const effectiveMethod = typeof body.method === 'string'
                ? body.method
                : currentRequest?.method;
              const requestBody = normalizeBodyForSave(body.body, effectiveMethod);
              if (requestBody !== undefined) updates.body = requestBody;
              const scripts = toScripts(body.scripts);
              if (scripts) updates.scripts = scripts;
              const settings = toSettings(body.settings);
              if (settings) updates.settings = settings;
              const params = toParamRecord(body.params);
              if (Object.keys(params).length > 0) updates.params = params;
              const bodySchema = normalizeSchemaForSave(body.bodySchema);
              if (bodySchema !== undefined) updates.bodySchema = bodySchema as any;
              const responseSchema = normalizeSchemaForSave(body.responseSchema);
              if (responseSchema !== undefined) updates.responseSchema = responseSchema as any;
              if (body.auth && typeof body.auth === 'object' && !Array.isArray(body.auth)) {
                const auth = body.auth as Record<string, unknown>;
                if (
                  typeof auth.type === 'string'
                  && ['none', 'inherit', 'basic', 'bearer', 'apikey', 'oauth2'].includes(auth.type)
                ) {
                  updates.auth = auth as RequestAuth;
                }
              }
              sendJson(res, 200, { updated: await container.collection.updateRequest(collectionId, requestId, updates) });
              return;
            }
            if (req.method === 'DELETE') {
              sendJson(res, 200, { deleted: await container.collection.deleteRequest(collectionId, requestId) });
              return;
            }
          }

          if (segments.length === 4 && segments[3] === 'folders' && req.method === 'POST') {
            const body = await readJsonObject(req);
            const created = await container.collection.createFolder({
              collectionId,
              ...(typeof body.parentId === 'string' ? { parentId: body.parentId } : {}),
              name: String(body.name ?? 'New Folder').trim() || 'New Folder',
            });
            sendJson(res, 201, created);
            return;
          }

          if (segments.length === 6 && segments[3] === 'folders' && segments[5] === 'duplicate' && req.method === 'POST') {
            const folderId = segments[4];
            const body = await readJsonObject(req);
            const target = container.collection.getCollectionById(collectionId);
            const entry = target ? findFolderEntry(target.items, folderId) : undefined;
            if (!target || !entry) {
              sendJson(res, 404, { error: 'Folder not found' });
              return;
            }
            const newName = String(body.name ?? '').trim() || undefined;
            const duplicate = await container.collection.duplicateFolder(collectionId, folderId, newName ?? (entry.folder.name + ' (Copy)'));
            sendJson(res, 201, { id: duplicate.id, name: duplicate.name });
            return;
          }

          if (segments.length === 5 && segments[3] === 'folders') {
            const folderId = segments[4];
            if (req.method === 'GET' || req.method === 'PUT') {
              const target = container.collection.getCollectionById(collectionId);
              const entry = target ? findFolderEntry(target.items, folderId) : undefined;
              if (!target || !entry) {
                sendJson(res, 404, { error: 'Folder not found' });
                return;
              }
              const folder = entry.folder;
              if (req.method === 'GET') {
                sendJson(res, 200, {
                  id: folder.id,
                  name: folder.name,
                  path: entry.path,
                  description: folder.description ?? '',
                  auth: folder.auth ?? { type: 'inherit' },
                  scripts: folder.scripts ?? {},
                  itemCount: folder.items?.length ?? 0,
                  collectionId,
                  collectionName: target.name,
                });
                return;
              }
              const body = await readJsonObject(req);
              if (typeof body.name === 'string' && body.name.trim()) folder.name = body.name.trim();
              if (typeof body.description === 'string') folder.description = body.description;
              if (body.auth && typeof body.auth === 'object' && !Array.isArray(body.auth)) {
                folder.auth = body.auth as RequestAuth;
              }
              const folderScripts = toScripts(body.scripts);
              if (folderScripts) folder.scripts = folderScripts;
              await container.collection.saveCollection(target);
              sendJson(res, 200, { updated: true, id: folder.id, name: folder.name });
              return;
            }
            if (req.method === 'PATCH') {
              const body = await readJsonObject(req);
              const name = String(body.name ?? '').trim();
              if (!name) {
                sendJson(res, 400, { error: 'name is required' });
                return;
              }
              sendJson(res, 200, { updated: await container.collection.renameFolder(collectionId, folderId, name) });
              return;
            }
            if (req.method === 'DELETE') {
              sendJson(res, 200, { deleted: await container.collection.deleteFolder(collectionId, folderId) });
              return;
            }
          }
        }
      }

      if (segments[0] === 'api' && segments[1] === 'suites') {
        if (segments.length >= 5 && segments[3] === 'requests') {
          const suiteId = segments[2];
          const slug = segments[4];
          const target = await loadSuiteRequestTarget(suiteId, slug);
          if (!target || !target.entry) {
            sendJson(res, 404, { error: 'Suite request not found' });
            return;
          }
          const current = target.entry.request;
          const summary = {
            id: target.node.request.requestId,
            name: target.node.request.name,
            method: target.node.request.method,
            url: current.url,
            folderPath: target.node.request.folderPath,
          };
          if (segments.length === 5 && req.method === 'GET') {
            sendJson(res, 200, {
              ...toRequestDetail(summary, current),
              suiteId,
              slug,
              collectionId: target.node.request.collectionId,
              requestId: target.node.request.requestId,
            });
            return;
          }
          if (segments.length === 5 && req.method === 'PUT') {
            const body = await readJsonObject(req);
            const patch = (body.request && typeof body.request === 'object' && !Array.isArray(body.request)
              ? body.request
              : body) as Record<string, unknown>;
            const updated: CollectionRequest = { ...current };
            if (typeof patch.name === 'string' && patch.name.trim()) updated.name = patch.name.trim();
            if (typeof patch.method === 'string') updated.method = patch.method.toUpperCase();
            if (typeof patch.url === 'string') updated.url = patch.url;
            if (patch.requestType === 'http' || patch.requestType === 'websocket') {
              updated.requestType = patch.requestType;
            }
            const websocket = toWebSocketConfig(patch.websocket);
            if (websocket) updated.websocket = websocket;
            else if (patch.requestType === 'http') updated.websocket = undefined;
            const headers = toKeyValueEntries(patch.headers);
            if (headers) updated.headers = headers;
            const query = toKeyValueEntries(patch.query);
            if (query) updated.query = query;
            const effectiveMethod = typeof patch.method === 'string' ? patch.method : current.method;
            const requestBody = normalizeBodyForSave(patch.body, effectiveMethod);
            if (requestBody !== undefined) updated.body = requestBody;
            const scripts = toScripts(patch.scripts);
            if (scripts) updated.scripts = scripts;
            const settings = toSettings(patch.settings);
            if (settings) updated.settings = settings;
            const params = toParamRecord(patch.params);
            if (Object.keys(params).length > 0) updated.params = params;
            const bodySchema = normalizeSchemaForSave(patch.bodySchema);
            if (bodySchema !== undefined) updated.bodySchema = bodySchema as any;
            const responseSchema = normalizeSchemaForSave(patch.responseSchema);
            if (responseSchema !== undefined) updated.responseSchema = responseSchema as any;
            if (patch.auth && typeof patch.auth === 'object' && !Array.isArray(patch.auth)) {
              const auth = patch.auth as Record<string, unknown>;
              if (
                typeof auth.type === 'string'
                && ['none', 'inherit', 'basic', 'bearer', 'apikey', 'oauth2'].includes(auth.type)
              ) {
                updated.auth = auth as RequestAuth;
              }
            }
            target.store.updateSuiteRequest(slug, updated);
            await container.testSuite.updateSuite(target.suite);
            sendJson(res, 200, { updated: true, suiteId, slug });
            return;
          }
          if (segments.length === 6 && segments[5] === 'reset' && req.method === 'POST') {
            const resetRequest = target.store.resyncFromCollection(slug);
            if (!resetRequest) {
              sendJson(res, 400, { error: 'Request could not be reset from its collection' });
              return;
            }
            await container.testSuite.updateSuite(target.suite);
            sendJson(res, 200, { reset: true, suiteId, slug });
            return;
          }
          sendJson(res, 405, { error: 'Unsupported suite request operation' });
          return;
        }
        // Delegate suite-level routes (create, get, put, patch, delete, duplicate)
        // to the extracted handler. Nested suite-request routes are handled above.
        const { handleSuiteRoutes } = await import('./routes/suite-routes');
        const handled = await handleSuiteRoutes(
          { container, sendJson, readJsonObject },
          req, res, pathname, segments,
        );
        if (handled) return;
      }

      const { handleResultRoutes } = await import('./routes/result-routes');
      const resultHandled = await handleResultRoutes(
        { container, parsed, selectedEnvironment, sendJson, readJsonObject, setSelectedEnvironment: (name) => { selectedEnvironment = name; } },
        req, res, pathname, segments, url,
      );
      if (resultHandled) return;

      if (pathname.startsWith('/api/schema/')) {
        const { handleSchemaRoutes } = await import('./routes/schema-routes');
        const handled = await handleSchemaRoutes(
          { container, selectedEnvironment, sendJson, readJsonObject },
          req, res, pathname, segments,
        );
        if (handled) return;
      }

      if (segments[0] === 'api' && segments[1] === 'suite-folders') {
        const { handleSuiteFolderRoutes } = await import('./routes/suite-folder-routes');
        const handled = await handleSuiteFolderRoutes(
          { container, sendJson, readJsonObject },
          req, res, pathname, segments,
        );
        if (handled) return;
      }

      if (segments[0] === 'api' && segments[1] === 'environments') {
        const { handleEnvironmentRoutes } = await import('./routes/environment-routes');
        const handled = await handleEnvironmentRoutes(
          { container, selectedEnvironment, sendJson, readJsonObject, setSelectedEnvironment: (name) => { selectedEnvironment = name; } },
          req, res, pathname, segments,
        );
        if (handled) return;
      }

      if (pathname.startsWith('/monaco/')) {
        const { handleAssetRoutes } = await import('./routes/asset-routes');
        const handled = await handleAssetRoutes({ monacoRoot }, req, res, pathname);
        if (handled) return;
      }

      if (pathname === '/favicon.svg' || pathname === '/favicon.ico') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'image/svg+xml');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.end(FAVICON_SVG);
        return;
      }

      if (pathname === '/api/http-forge-globals.d.ts' && req.method === 'GET') {
        const fs = await import('node:fs/promises');
        const path = await import('node:path');
        const filePath = path.join(parsed.workspace, '.http-forge', 'assets', 'http-forge-globals.d.ts');
        try {
          const content = await fs.readFile(filePath, 'utf-8');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(content);
        } catch {
          res.statusCode = 404;
          res.end();
        }
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: `Method ${req.method} not allowed` });
        return;
      }

      const key = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const content = files.get(key);
      if (content === undefined) {
        sendJson(res, 404, { error: `Not found: ${pathname}` });
        return;
      }
      const isHtml = key.endsWith('.html');
      let payload = isHtml && key === 'index.html' ? withViewerChrome(content) : content;
      if (isHtml && !payload.includes('rel="icon"')) {
        payload = payload.replace('</head>', '<link rel="icon" type="image/svg+xml" href="/favicon.svg"></head>');
      }
      res.writeHead(200, {
        'Content-Type': isHtml ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8',
        'Content-Length': Buffer.byteLength(payload),
      });
      res.end(req.method === 'HEAD' ? undefined : payload);
    } catch (error) {
      sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(parsed.port, parsed.host, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : parsed.port;
      const viewerUrl = `http://${parsed.host}:${port}/`;
      const runnerUrl = `${viewerUrl}runner.html`;
      if (parsed.json) {
        console.log(JSON.stringify({
          viewer: true,
          collection: collection?.name ?? '(none)',
          host: parsed.host,
          port,
          url: viewerUrl,
          runnerUrl,
          requests: collection ? flattenRequests(collection).length : 0,
          environments,
        }));
      } else {
        console.log(`HTTP Forge viewer${collection ? ' for "' + collection.name + '"' : ''}`);
        console.log(`  Runner:   ${runnerUrl}`);
        console.log(`  Docs:     ${viewerUrl}`);
        console.log(`  Requests: ${collection ? flattenRequests(collection).length : 0}`);
        console.log(`  Envs:     ${environments.length ? environments.join(', ') : '(none)'}`);
        console.log('Press Ctrl+C to stop.');
      }
      if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.host)) {
        console.warn(`Warning: bound to ${parsed.host}; the runner can execute requests for anyone who can reach it.`);
      }
      openBrowserOnListen(runnerUrl, parsed.open, parsed.openApp);
    });

    const close = () => {
      server.close(() => resolve());
    };
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
    server.once('close', () => {
      void mcpController.dispose();
      container.dispose();
      resolve();
    });
  });
}
