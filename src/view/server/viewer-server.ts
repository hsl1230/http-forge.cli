/**
 * Local HTTP viewer server for a resolved HTTP Forge collection.
 *
 * Owns the Node HTTP transport and route table; browser assets, request
 * mapping, and tree projection live in their own modules.
 */

import {
  buildResultFileName,
  createNodeContainer,
  PersistentCookieJar,
  flattenRequests,
  generateCollectionDocs,
  resolveCollectionRef,
  runCollection,
  runFolder,
  runRequest,
  runSuite,
  ResultStorageService,
  resolveSuiteDirectory,
  TestSuiteStore,
  type Collection,
  type CollectionFolderItem,
  type CollectionRequest,
  type CollectionRequestItem,
  type ISuiteRunObserver,
  type RequestAuth,
  type ResultSummary,
  type SuiteFlowNode,
  type SuiteRequestNode,
  type TestSuite,
} from '@http-forge/core';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import { URL } from 'node:url';
import { openBrowser } from '../common/browser';
import { readBody, readJsonObject, sendJson } from '../common/http-helpers';
import {
  HTTP_METHODS,
  toKeyValueEntries,
  toRequestBody,
  toRequestDetail,
  toScripts,
  toSettings,
  toStringRecord,
  toUnknownRecord,
} from '../common/request-mappers';
import { renderCollectionEditorPage } from '../pages/collection-editor-page';
import { renderEnvironmentEditorPage } from '../pages/environment-editor-page';
import { renderFolderEditorPage } from '../pages/folder-editor-page';
import { renderRunnerPage, withViewerChrome } from '../pages/runner-page';
import { renderSuiteEditorPage } from '../pages/suite-editor-page';
import type { RunnerRequest, ViewArgs, ViewerWorkspace } from '../common/types';
import { buildSuiteTree, mapCollectionItems } from '../common/workspace-tree';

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
  logs: string[];
  results: Array<Record<string, unknown>>;
  progress?: Record<string, unknown>;
  summary?: unknown;
  suiteRunId?: string;
  error?: string;
  startedAt: string;
  finishedAt?: string;
}

function pushLiveLog(record: LiveRunRecord, line: string): void {
  record.logs.push(line);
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

function createLiveObserver(record: LiveRunRecord): ISuiteRunObserver {
  return {
    onRunStart: (info) => {
      record.suiteRunId = info.runId;
      pushLiveLog(record, `Run started: ${info.suiteName} (${info.totalRequests} requests, ${info.iterations} iteration(s))`);
    },
    onRequestResult: (info) => {
      const result = info.result;
      const method = result.executedRequest?.method ?? 'GET';
      const passed = result.passed;
      record.results.push({
        name: result.name,
        requestId: result.requestId,
        method,
        url: result.executedRequest?.url,
        status: result.response?.status,
        passed,
        warned: result.warned === true,
        duration: result.duration,
        assertions: result.assertions?.length ?? 0,
        failedAssertions: result.assertions?.filter((assertion) => !assertion.passed).length ?? 0,
        iteration: info.iteration,
        collectionId: info.collectionId,
        collectionName: info.collectionName,
        groupPath: info.groupPath,
        httpDuration: result.response?.time ?? result.duration,
        resultFile: buildResultFileName(info.summary.i, info.summary.it, info.summary.r),
      });
      pushLiveLog(
        record,
        `${passed ? '✓' : '✗'} ${method} ${result.name} → ${result.response?.status ?? ''} (${result.duration ?? 0}ms)`,
      );
    },
    onProgress: (progress) => {
      record.progress = { ...progress };
    },
    onRunFinish: (info) => {
      record.summary = info.summary;
      pushLiveLog(
        record,
        `Run finished: ${info.status} · ${info.summary.passed} passed, ${info.summary.failed} failed, ${info.summary.warned} warned`,
      );
    },
    onLog: (level, message) => {
      pushLiveLog(record, `[${level}] ${message}`);
    },
  };
}

function openBrowserOnListen(url: string, shouldOpen: boolean): void {
  if (shouldOpen) openBrowser(url);
}

export async function startViewer(parsed: ViewArgs): Promise<void> {
  if (!parsed.collectionRef) throw new Error('collectionRef is required');

  const container = createNodeContainer(parsed.workspace);
  const cookieJar = new PersistentCookieJar(container.cookie);
  let sessionVariables: Record<string, string> = {};
  // Serialize runs that share the long-lived container so run-scoped state
  // (script module loader, secret resolver caches) cannot interleave.
  let runQueue: Promise<unknown> = Promise.resolve();
  const runWithLock = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = runQueue.then(fn, fn);
    runQueue = next.catch(() => undefined);
    return next;
  };
  let collection: Collection;
  let environments: string[] = [];
  let selectedEnvironment: string | undefined;
  const variableKeys = new Set<string>();
  try {
    const collections = container.collection.getAllCollections();
    ({ collection } = resolveCollectionRef(collections, parsed.collectionRef));
    environments = container.environmentConfig.getEnvironmentNames();
    selectedEnvironment = parsed.environment
      ?? (environments.includes(container.environmentConfig.getSelectedEnvironment())
        ? container.environmentConfig.getSelectedEnvironment()
        : environments[0]);
    for (const environment of container.environmentConfig.getAllEnvironments()) {
      for (const key of Object.keys(environment.variables ?? {})) variableKeys.add(key);
    }
    for (const key of Object.keys(collection.variables ?? {})) variableKeys.add(key);
  } catch (error) {
    container.dispose();
    throw error;
  }

  const bundle = generateCollectionDocs(collection);
  const files = new Map(bundle.files.map((file) => [file.path, file.content]));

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
    collectionId: collection.id,
    collectionName: collection.name,
    collections: collectionList(),
    environments,
    selectedEnvironment,
  };
  files.set('runner.html', renderRunnerPage(collection.name, workspace));
  files.set('collection.html', renderCollectionEditorPage());
  files.set('folder.html', renderFolderEditorPage());
  files.set('suite.html', renderSuiteEditorPage());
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
      if (pathname === '/health') {
        sendJson(res, 200, {
          status: 'ok',
          collection: collection.name,
          requests: flattenRequests(collection).length,
          environments: environments.length,
        });
        return;
      }

      if (pathname === '/api/workspace') {
        sendJson(res, 200, { ...workspace, collections: collectionList() });
        return;
      }

      if (pathname === '/api/tree') {
        sendJson(res, 200, await workspaceTree());
        return;
      }

      if (pathname === '/api/variables') {
        // Names only: never expose environment values (they may hold secrets).
        sendJson(res, 200, { variables: [...variableKeys].sort() });
        return;
      }

      if (pathname === '/api/globals') {
        if (req.method === 'GET') {
          sendJson(res, 200, {
            variables: container.environmentConfig.getSharedConfig()?.globalVariables ?? {},
          });
          return;
        }
        if (req.method === 'PUT') {
          const body = await readJsonObject(req);
          if (!body.variables || typeof body.variables !== 'object' || Array.isArray(body.variables)) {
            sendJson(res, 400, { error: 'variables object is required' });
            return;
          }
          const shared = container.environmentConfig.getSharedConfig();
          if (!shared) {
            sendJson(res, 404, { error: 'Shared environment config not found' });
            return;
          }
          shared.globalVariables = Object.fromEntries(
            Object.entries(body.variables as Record<string, unknown>)
              .map(([key, value]) => [key, String(value ?? '')]),
          );
          container.environmentConfig.saveSharedConfig(shared);
          container.environmentConfig.clearGlobalVariables();
          sendJson(res, 200, { updated: true, variables: shared.globalVariables });
          return;
        }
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

      if (pathname === '/api/run' && req.method === 'POST') {
        const raw = await readBody(req);
        const payload = JSON.parse(raw || '{}') as {
          collectionId?: unknown;
          requestId?: unknown;
          environment?: unknown;
          headers?: unknown;
          query?: unknown;
          variables?: unknown;
          body?: unknown;
          method?: unknown;
          url?: unknown;
          scripts?: unknown;
          settings?: unknown;
        };
        const target = resolveCollection(typeof payload.collectionId === 'string' ? payload.collectionId : undefined);
        if (!target) {
          sendJson(res, 404, { error: 'Collection not found' });
          return;
        }
        if (
          typeof payload.requestId !== 'string'
          || !requestSummaries(target).some((request) => request.id === payload.requestId)
        ) {
          sendJson(res, 400, { error: 'Unknown requestId' });
          return;
        }
        const method = typeof payload.method === 'string' ? payload.method.toUpperCase() : undefined;
        if (method !== undefined && !HTTP_METHODS.includes(method as typeof HTTP_METHODS[number])) {
          sendJson(res, 400, { error: `Unsupported method "${method}"` });
          return;
        }
        const urlOverride = typeof payload.url === 'string' && payload.url.trim()
          ? payload.url.trim()
          : undefined;
        if (environments.length === 0) {
          sendJson(res, 400, {
            error: 'No environments are configured. Add one under .http-forge/assets/environments and reopen the viewer.',
          });
          return;
        }
        const environment = typeof payload.environment === 'string' && payload.environment
          ? payload.environment
          : selectedEnvironment;
        if (!environment || !environments.includes(environment)) {
          sendJson(res, 400, {
            error: `Unknown environment "${String(environment)}". Available: ${environments.join(', ')}`,
          });
          return;
        }
        const scriptsOverride = toScripts(payload.scripts);
        const settingsOverride = toSettings(payload.settings);
        const requestId = String(payload.requestId);
        const result = await runWithLock<Record<string, any>>(async () => (await runRequest({
          workspaceFolder: parsed.workspace,
          collectionId: target.id,
          requestId,
          environment,
          headers: toStringRecord(payload.headers),
          query: toStringRecord(payload.query),
          variables: { ...sessionVariables, ...toUnknownRecord(payload.variables) },
          ...(typeof payload.body === 'string' && payload.body.length > 0 ? { body: payload.body } : {}),
          ...(method ? { method } : {}),
          ...(urlOverride ? { url: urlOverride } : {}),
          ...(scriptsOverride ? { scripts: scriptsOverride } : {}),
          ...(settingsOverride ? { settings: settingsOverride } : {}),
          include: ['headers', 'cookies', 'tests', 'consoleOutput'],
          cookieJar,
          container,
        })) as Record<string, any>);

        if (result.modifiedVariables && typeof result.modifiedVariables === 'object') {
          sessionVariables = { ...sessionVariables, ...result.modifiedVariables };
        }

        // Persist request history (same as VS Code extension) so transactions
        // are saved to .http-forge/.cache/histories/...
        try {
          const sentRequest = result.executedRequest;
          const requestPath = target.id;
          const historyEntry = container.requestHistory.addEntry(
            environment,
            requestPath,
            payload.requestId as string,
            sentRequest.method,
            {
              ticket: null,
              branch: 'unknown',
              environment,
              sentRequest,
              originalConfig: {
                method: sentRequest.method,
                path: sentRequest.url,
                params: sentRequest.params || {},
                query: sentRequest.query || {},
                headers: sentRequest.headers || {},
                body: sentRequest.body || null,
              },
              settings: payload.settings as any,
              scripts: payload.scripts as any,
              response: {
                status: result.status,
                statusText: result.statusText || '',
                time: result.responseTime ?? (result.duration ? parseInt(String(result.duration).replace('ms', ''), 10) : 0),
              },
            },
          );
          container.requestHistory.saveFullResponse(
            environment,
            requestPath,
            payload.requestId as string,
            historyEntry.id,
            {
              timestamp: Date.now(),
              status: result.status,
              statusText: result.statusText || '',
              headers: result.headers || {},
              cookies: result.cookies || [],
              body: result.body,
              time: result.responseTime ?? (result.duration ? parseInt(String(result.duration).replace('ms', ''), 10) : 0),
            },
          );
        } catch (error) {
          // History persistence is best-effort; never fail the run.
          console.warn('[viewer] request history save failed:', error);
        }

        try { await cookieJar.flush(); } catch { /* ignore */ }
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/history' && req.method === 'GET') {
        const collectionId = url.searchParams.get('collectionId');
        const requestId = url.searchParams.get('requestId');
        const environment = url.searchParams.get('environment') || selectedEnvironment || '';
        if (!collectionId || !requestId || !environment) {
          sendJson(res, 400, { error: 'collectionId, requestId, and environment are required' });
          return;
        }
        const requestPath = collectionId as string;
        const history = container.requestHistory.loadHistory(environment, requestPath, String(requestId));
        sendJson(res, 200, history || { environment, requestPath, requestId, method: '', requests: [] });
        return;
      }

      if (pathname === '/api/history/response' && req.method === 'GET') {
        const collectionId = url.searchParams.get('collectionId');
        const requestId = url.searchParams.get('requestId');
        const entryId = url.searchParams.get('entryId') || '';
        const environment = url.searchParams.get('environment') || selectedEnvironment || '';
        if (!collectionId || !requestId || !entryId || !environment) {
          sendJson(res, 400, { error: 'collectionId, requestId, entryId, and environment are required' });
          return;
        }
        const requestPath = collectionId as string;
        const full = container.requestHistory.loadFullResponse(environment, requestPath, String(requestId), String(entryId));
        sendJson(res, 200, full);
        return;
      }

      if (pathname === '/api/runs' && (req.method === 'GET' || req.method === 'DELETE')) {
        const suiteId = url.searchParams.get('suiteId');
        if (!suiteId) {
          sendJson(res, 400, { error: 'suiteId is required' });
          return;
        }
        const storage = new ResultStorageService(container.config);
        if (req.method === 'DELETE') {
          const runId = url.searchParams.get('runId');
          if (!runId) {
            sendJson(res, 400, { error: 'runId is required for delete' });
            return;
          }
          await storage.deleteRun(suiteId, runId);
          sendJson(res, 200, { deleted: true, runId });
          return;
        }
        sendJson(res, 200, await storage.listRuns(suiteId));
        return;
      }

      if (pathname === '/api/runs/detail' && req.method === 'GET') {
        const suiteId = url.searchParams.get('suiteId');
        const runId = url.searchParams.get('runId');
        if (!suiteId || !runId) {
          sendJson(res, 400, { error: 'suiteId and runId are required' });
          return;
        }
        const storage = new ResultStorageService(container.config);
        const manifest = await storage.getManifest(suiteId, runId);
        const summaries: ResultSummary[] = [];
        for (let page = 1; page <= Math.max(1, manifest.totalIndexPages); page++) {
          try {
            const indexPage = await storage.getIndexPage(suiteId, runId, page);
            summaries.push(...indexPage.summaries.map((summary) => ({
              ...summary,
              resultFile: buildResultFileName(summary.i, summary.it, summary.r),
            })));
          } catch {
            // Skip a missing page; return the rest.
          }
        }
        sendJson(res, 200, { manifest, summaries });
        return;
      }

      if (pathname === '/api/runs/result' && req.method === 'GET') {
        const suiteId = url.searchParams.get('suiteId');
        const runId = url.searchParams.get('runId');
        const file = url.searchParams.get('file') ?? '';
        if (!suiteId || !runId || !file) {
          sendJson(res, 400, { error: 'suiteId, runId, and file are required' });
          return;
        }
        if (!/^[A-Za-z0-9._-]+$/.test(file)) {
          sendJson(res, 400, { error: 'Invalid result file name' });
          return;
        }
        const storage = new ResultStorageService(container.config);
        try {
          sendJson(res, 200, await storage.getResultDetails(suiteId, runId, file));
        } catch {
          sendJson(res, 404, { error: 'Result details not found' });
        }
        return;
      }

      if (pathname === '/api/runs/report' && req.method === 'GET') {
        const suiteId = url.searchParams.get('suiteId');
        const runId = url.searchParams.get('runId');
        const format = url.searchParams.get('format') === 'junit' ? 'junit' : 'html';
        if (!suiteId || !runId) {
          sendJson(res, 400, { error: 'suiteId and runId are required' });
          return;
        }
        const storage = new ResultStorageService(container.config);
        const reportPath = format === 'junit'
          ? await storage.generateJunitReport(suiteId, runId)
          : await storage.regenerateHtmlReport(suiteId, runId);
        if (!reportPath || !fs.existsSync(reportPath)) {
          sendJson(res, 404, { error: 'Report could not be generated' });
          return;
        }
        const content = fs.readFileSync(reportPath, 'utf-8');
        const extension = format === 'junit' ? 'xml' : 'html';
        res.writeHead(200, {
          'Content-Type': format === 'junit' ? 'application/xml; charset=utf-8' : 'text/html; charset=utf-8',
          'Content-Disposition': `attachment; filename="http-forge-${runId}.${extension}"`,
        });
        res.end(content);
        return;
      }

      if (pathname === '/api/suites' && req.method === 'GET') {
        const suites = (await container.testSuite.getAllSuites()).filter((suite) => !suite.isTemporary);
        sendJson(res, 200, suites.map((suite) => ({
          id: suite.id,
          name: suite.name,
          folderPath: suite.folderPath ?? '',
          nodeCount: suite.nodes?.length ?? 0,
        })));
        return;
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
        const result = await runSuite({
          workspaceFolder: parsed.workspace,
          suiteId,
          environment,
          include: ['perRequest'],
        });
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/run/collection' && req.method === 'POST') {
        const body = await readJsonObject(req);
        const collectionId = typeof body.collectionId === 'string' ? body.collectionId : collection.id;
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
          include: ['perRequest'],
        });
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/run/folder' && req.method === 'POST') {
        const body = await readJsonObject(req);
        const collectionId = typeof body.collectionId === 'string' ? body.collectionId : collection.id;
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
        const record = createLiveRun(liveRuns, 'suite', `Suite ${suiteId}`);
        const abort = new AbortController();
        liveRunAborts.set(record.id, abort);
        void runSuite({
          workspaceFolder: parsed.workspace,
          suiteId,
          environment,
          include: ['perRequest'],
          abortSignal: abort.signal,
          observer: createLiveObserver(record),
          onConsoleOutput: (messages) => {
            for (const message of messages) pushLiveLog(record, `[console] ${message}`);
          },
        })
          .then((result) => {
            record.status = 'completed';
            record.summary = record.summary ?? (result as { summary?: unknown })?.summary;
            record.finishedAt = new Date().toISOString();
          })
          .catch((error) => {
            record.status = 'error';
            record.error = error instanceof Error ? error.message : String(error);
            pushLiveLog(record, `[error] ${record.error}`);
            record.finishedAt = new Date().toISOString();
          })
          .finally(() => liveRunAborts.delete(record.id));
        sendJson(res, 202, { runId: record.id });
        return;
      }

      if (pathname === '/api/live/run/collection' && req.method === 'POST') {
        const body = await readJsonObject(req);
        const collectionId = typeof body.collectionId === 'string' ? body.collectionId : collection.id;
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
          include: ['perRequest'],
          abortSignal: abort.signal,
          observer: createLiveObserver(record),
          onConsoleOutput: (messages) => {
            for (const message of messages) pushLiveLog(record, `[console] ${message}`);
          },
        })
          .then((result) => {
            record.status = 'completed';
            record.summary = record.summary ?? (result as { summary?: unknown })?.summary;
            record.finishedAt = new Date().toISOString();
          })
          .catch((error) => {
            record.status = 'error';
            record.error = error instanceof Error ? error.message : String(error);
            pushLiveLog(record, `[error] ${record.error}`);
            record.finishedAt = new Date().toISOString();
          })
          .finally(() => liveRunAborts.delete(record.id));
        sendJson(res, 202, { runId: record.id });
        return;
      }

      if (pathname === '/api/live/run/folder' && req.method === 'POST') {
        const body = await readJsonObject(req);
        const collectionId = typeof body.collectionId === 'string' ? body.collectionId : collection.id;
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
          include: ['perRequest'],
          abortSignal: abort.signal,
          observer: createLiveObserver(record),
          onConsoleOutput: (messages) => {
            for (const message of messages) pushLiveLog(record, `[console] ${message}`);
          },
        })
          .then((result) => {
            record.status = 'completed';
            record.summary = record.summary ?? (result as { summary?: unknown })?.summary;
            record.finishedAt = new Date().toISOString();
          })
          .catch((error) => {
            record.status = 'error';
            record.error = error instanceof Error ? error.message : String(error);
            pushLiveLog(record, `[error] ${record.error}`);
            record.finishedAt = new Date().toISOString();
          })
          .finally(() => liveRunAborts.delete(record.id));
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
        if (record) pushLiveLog(record, 'Stop requested.');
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
      const segments = pathname.split('/').filter(Boolean);
      if (segments[0] === 'api' && segments[1] === 'collections') {
        const collectionId = segments[2];

        if (segments.length === 2) {
          if (req.method === 'GET') {
            sendJson(res, 200, collectionList());
            return;
          }
          if (req.method === 'POST') {
            const body = await readJsonObject(req);
            const name = String(body.name ?? '').trim();
            if (!name) {
              sendJson(res, 400, { error: 'name is required' });
              return;
            }
            const created = await container.collection.createCollection(name);
            sendJson(res, 201, { id: created.id, name: created.name });
            return;
          }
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
              const headers = toKeyValueEntries(body.headers);
              if (headers) updates.headers = headers;
              const query = toKeyValueEntries(body.query);
              if (query) updates.query = query;
              const requestBody = toRequestBody(body.body);
              if (requestBody) updates.body = requestBody;
              const scripts = toScripts(body.scripts);
              if (scripts) updates.scripts = scripts;
              const settings = toSettings(body.settings);
              if (settings) updates.settings = settings;
              const params = toStringRecord(body.params);
              if (params) updates.params = params;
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
            const headers = toKeyValueEntries(patch.headers);
            if (headers) updated.headers = headers;
            const query = toKeyValueEntries(patch.query);
            if (query) updated.query = query;
            const requestBody = toRequestBody(patch.body);
            if (requestBody) updated.body = requestBody;
            const scripts = toScripts(patch.scripts);
            if (scripts) updated.scripts = scripts;
            const settings = toSettings(patch.settings);
            if (settings) updated.settings = settings;
            const params = toStringRecord(patch.params);
            if (params) updated.params = params;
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
        if (segments.length === 2 && req.method === 'POST') {
          const body = await readJsonObject(req);
          const name = String(body.name ?? '').trim();
          if (!name) {
            sendJson(res, 400, { error: 'name is required' });
            return;
          }
          const suite = await container.testSuite.createSuite(name);
          const folderPath = typeof body.folderPath === 'string' ? body.folderPath.trim() : '';
          if (folderPath) {
            suite.folderPath = folderPath;
            await container.testSuite.updateSuite(suite);
          }
          sendJson(res, 201, { id: suite.id, name: suite.name });
          return;
        }
        if (segments.length === 4 && segments[3] === 'duplicate' && req.method === 'POST') {
          const source = await container.testSuite.getSuite(segments[2]);
          if (!source) {
            sendJson(res, 404, { error: 'Suite not found' });
            return;
          }
          const duplicate = await container.testSuite.duplicateSuite(source.id, source.name + ' (Copy)');
          sendJson(res, 201, { id: duplicate.id, name: duplicate.name });
          return;
        }
        if (segments.length === 3) {
          const suiteId = segments[2];
          if (req.method === 'GET') {
            const suite = await container.testSuite.getSuite(suiteId);
            if (!suite) {
              sendJson(res, 404, { error: 'Suite not found' });
              return;
            }
            sendJson(res, 200, suite);
            return;
          }
          if (req.method === 'PUT') {
            const body = await readJsonObject(req);
            const incoming = (body.suite && typeof body.suite === 'object' && !Array.isArray(body.suite)
              ? body.suite
              : body) as unknown as TestSuite;
            if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.nodes)) {
              sendJson(res, 400, { error: 'A suite object with a nodes array is required' });
              return;
            }
            incoming.id = suiteId;
            await container.testSuite.updateSuite(incoming);
            sendJson(res, 200, { updated: true, id: suiteId, name: incoming.name });
            return;
          }
          if (req.method === 'PATCH') {
            const suite = await container.testSuite.getSuite(suiteId);
            if (!suite) {
              sendJson(res, 404, { error: 'Suite not found' });
              return;
            }
            const body = await readJsonObject(req);
            if (typeof body.name === 'string' && body.name.trim()) suite.name = body.name.trim();
            if (typeof body.folderPath === 'string') suite.folderPath = body.folderPath;
            await container.testSuite.updateSuite(suite);
            sendJson(res, 200, { updated: true, id: suite.id, name: suite.name });
            return;
          }
          if (req.method === 'DELETE') {
            sendJson(res, 200, { deleted: await container.testSuite.deleteSuite(suiteId) });
            return;
          }
        }
      }

      if (segments[0] === 'api' && segments[1] === 'suite-folders') {
        if (segments.length === 2 && req.method === 'POST') {
          const body = await readJsonObject(req);
          const folderPath = String(body.path ?? '').trim();
          if (!folderPath) { sendJson(res, 400, { error: 'path is required' }); return; }
          await container.testSuite.createFolder(folderPath);
          sendJson(res, 201, { path: folderPath });
          return;
        }
        if (segments.length === 3 && segments[2] === 'rename' && req.method === 'POST') {
          const body = await readJsonObject(req);
          const oldPath = String(body.oldPath ?? '').trim();
          const newPath = String(body.newPath ?? '').trim();
          if (!oldPath || !newPath) { sendJson(res, 400, { error: 'oldPath and newPath are required' }); return; }
          await container.testSuite.renameFolder(oldPath, newPath);
          sendJson(res, 200, { renamed: true, path: newPath });
          return;
        }
        if (segments.length === 3 && segments[2] === 'delete' && req.method === 'POST') {
          const body = await readJsonObject(req);
          const folderPath = String(body.path ?? '').trim();
          const deleteSuites = body.deleteSuites === true;
          if (!folderPath) { sendJson(res, 400, { error: 'path is required' }); return; }
          await container.testSuite.deleteFolder(folderPath, deleteSuites);
          sendJson(res, 200, { deleted: true });
          return;
        }
        // DELETE /api/suite-folders/<path>
        if (segments.length >= 3 && req.method === 'DELETE') {
          const folderPath = segments.slice(2).join('/');
          await container.testSuite.deleteFolder(folderPath, false);
          sendJson(res, 200, { deleted: true });
          return;
        }
      }

      if (segments[0] === 'api' && segments[1] === 'environments') {
        if (segments.length === 2 && req.method === 'POST') {
          const body = await readJsonObject(req);
          const name = String(body.name ?? '').trim();
          if (!name) {
            sendJson(res, 400, { error: 'name is required' });
            return;
          }
          await container.environmentConfig.createEnvironment(name);
          sendJson(res, 201, { name });
          return;
        }
        if (segments.length === 3) {
          const target = container.environmentConfig.getAllEnvironments()
            .find((environment) => environment.name === segments[2]);
          if (!target) {
            sendJson(res, 404, { error: 'Environment not found' });
            return;
          }
          if (req.method === 'GET') {
            sendJson(res, 200, { name: target.name, variables: target.variables ?? {} });
            return;
          }
          if (req.method === 'PUT') {
            const body = await readJsonObject(req);
            if (!body.variables || typeof body.variables !== 'object' || Array.isArray(body.variables)) {
              sendJson(res, 400, { error: 'variables object is required' });
              return;
            }
            const next = Object.fromEntries(
              Object.entries(body.variables as Record<string, unknown>)
                .map(([key, value]) => [key, String(value ?? '')]),
            );
            const shared = container.environmentConfig.getSharedConfig();
            const stored = shared?.environments?.[target.name];
            if (!shared || !stored) {
              sendJson(res, 404, { error: 'Environment file not found' });
              return;
            }
            stored.variables = next;
            container.environmentConfig.saveSharedConfig(shared);
            // Drop session overrides so the edited file values are what runs.
            await container.environmentConfig.resetEnvironmentOverrides(target.name);
            sendJson(res, 200, { updated: true, name: target.name, variables: next });
            return;
          }
          if (req.method === 'DELETE') {
            await container.environmentConfig.deleteEnvironment(target.id);
            sendJson(res, 200, { deleted: true, name: target.name });
            return;
          }
        }
        if (segments.length === 4 && segments[3] === 'select' && req.method === 'POST') {
          await container.environmentConfig.setSelectedEnvironment(segments[2]);
          selectedEnvironment = segments[2];
          sendJson(res, 200, { selected: segments[2] });
          return;
        }
        if (segments.length === 4 && segments[3] === 'duplicate' && req.method === 'POST') {
          const body = await readJsonObject(req);
          const newName = String(body.name ?? '').trim();
          if (!newName) {
            sendJson(res, 400, { error: 'name is required' });
            return;
          }
          await container.environmentConfig.duplicateEnvironment(segments[2], newName);
          sendJson(res, 201, { name: newName });
          return;
        }

        if (segments.length === 4 && segments[3] === 'rename' && req.method === 'POST') {
          const body = await readJsonObject(req);
          const newName = String(body.name ?? '').trim();
          if (!newName) {
            sendJson(res, 400, { error: 'name is required' });
            return;
          }
          await container.environmentConfig.renameEnvironment(segments[2], newName);
          if (selectedEnvironment === segments[2]) selectedEnvironment = newName;
          sendJson(res, 200, { renamed: true, name: newName });
          return;
        }
      }

      if (pathname === '/favicon.ico') {
        res.statusCode = 204;
        res.end();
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
      const payload = isHtml && key === 'index.html' ? withViewerChrome(content) : content;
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
      console.log(`HTTP Forge viewer for "${collection.name}"`);
      console.log(`  Docs:     ${viewerUrl}`);
      console.log(`  Runner:   ${viewerUrl}runner.html`);
      console.log(`  Requests: ${flattenRequests(collection).length}`);
      console.log(`  Envs:     ${environments.length ? environments.join(', ') : '(none)'}`);
      console.log('Press Ctrl+C to stop.');
      if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.host)) {
        console.warn(`Warning: bound to ${parsed.host}; the runner can execute requests for anyone who can reach it.`);
      }
      openBrowserOnListen(viewerUrl, parsed.open);
    });

    const close = () => {
      server.close(() => resolve());
    };
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
    server.once('close', () => {
      container.dispose();
      resolve();
    });
  });
}
