import type { ConsoleOutputSource, RequestType, ServiceContainer } from '@http-forge/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { runRequest } from '@http-forge/core';
import { sendJson, readJsonObject, readBody } from '../../common/http-helpers';
import {
  toRequestBody,
  toScripts,
  toSettings,
  toStringRecord,
  toUnknownRecord,
  toWebSocketConfig,
  HTTP_METHODS,
} from '../../common/request-mappers';
import { formatScriptConsoleEntry, type LiveLogEntry } from '../live-console';

export interface RunRouteContext {
  container: ServiceContainer;
  parsed: { workspace: string };
  selectedEnvironment: string | undefined;
  environments: string[];
  cookieJar: any;
  sessionVariables: Record<string, string>;
  setSessionVariables: (v: Record<string, string>) => void;
  runWithLock: <T>(fn: () => Promise<T>) => Promise<T>;
  resolveCollection: (id: string | undefined) => any;
  requestSummaries: (target: any) => Array<{ id: string }>;
  sendJson: (res: ServerResponse, status: number, body: unknown) => void;
  readJsonObject: (req: IncomingMessage) => Promise<Record<string, unknown>>;
  readBody: (req: IncomingMessage) => Promise<string>;
}

export async function handleRunRoutes(
  ctx: RunRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  url: URL,
): Promise<boolean> {
  const { container, parsed, sendJson, readJsonObject, readBody } = ctx;
  if (!(pathname === '/api/run' && req.method === 'POST')) return false;

  const raw = await readBody(req);
  const payload = JSON.parse(raw || '{}') as Record<string, unknown>;
  const target = ctx.resolveCollection(typeof payload.collectionId === 'string' ? payload.collectionId : undefined);
  if (!target) {
    sendJson(res, 404, { error: 'Collection not found' });
    return true;
  }
  const requestSummaries = ctx.requestSummaries(target);
  if (
    typeof payload.requestId !== 'string'
    || !requestSummaries.some((request) => request.id === payload.requestId)
  ) {
    sendJson(res, 400, { error: 'Unknown requestId' });
    return true;
  }
  const requestType: RequestType | undefined = payload.requestType === 'websocket'
    ? 'websocket'
    : (payload.requestType === 'http' ? 'http' : undefined);
  const method = requestType === 'websocket'
    ? 'GET'
    : (typeof payload.method === 'string' ? payload.method.toUpperCase() : undefined);
  if (method !== undefined && !(HTTP_METHODS as readonly string[]).includes(method)) {
    sendJson(res, 400, { error: `Unsupported method "${method}"` });
    return true;
  }
  const websocket = requestType === 'websocket' ? toWebSocketConfig(payload.websocket) : undefined;
  const urlOverride = typeof payload.url === 'string' && payload.url.trim() ? payload.url.trim() : undefined;
  if (ctx.environments.length === 0) {
    sendJson(res, 400, { error: 'No environments are configured.' });
    return true;
  }
  const environment = typeof payload.environment === 'string' && payload.environment
    ? payload.environment
    : ctx.selectedEnvironment;
  if (!environment || !ctx.environments.includes(environment)) {
    sendJson(res, 400, { error: `Unknown environment "${String(payload.environment)}"` });
    return true;
  }
  const scriptsOverride = toScripts(payload.scripts);
  const settingsOverride = toSettings(payload.settings);
  const bodyOverride = typeof payload.body === 'string'
    ? (payload.body.length > 0 ? payload.body : undefined)
    : toRequestBody(payload.body);
  const consoleEntries: LiveLogEntry[] = [];
  const runOptions = {
    workspaceFolder: parsed.workspace,
    collectionId: target.id,
    requestId: payload.requestId as string,
    environment,
    headers: toStringRecord(payload.headers),
    query: toStringRecord(payload.query),
    variables: { ...ctx.sessionVariables, ...toUnknownRecord(payload.variables) },
    ...(requestType === 'websocket' ? {} : (bodyOverride !== undefined ? { body: bodyOverride } : {})),
    ...(method ? { method } : {}),
    ...(requestType ? { requestType } : {}),
    ...(websocket ? { websocket } : {}),
    ...(urlOverride ? { url: urlOverride } : {}),
    ...(scriptsOverride ? { scripts: scriptsOverride as any } : {}),
    ...(settingsOverride ? { settings: settingsOverride as any } : {}),
    include: ['headers', 'cookies', 'tests', 'consoleOutput'],
    cookieJar: ctx.cookieJar,
    container: ctx.container,
    onConsoleOutput: liveConsoleOutputHandler(consoleEntries),
  };
  const result = ctx.runWithLock
    ? await ctx.runWithLock(() => runRequest(runOptions))
    : await runRequest(runOptions);

  if (result && typeof result === 'object' && (result as any).modifiedVariables && typeof (result as any).modifiedVariables === 'object') {
    ctx.setSessionVariables({ ...ctx.sessionVariables, ...(result as any).modifiedVariables });
  }

  // Persist request history
  try {
    const sentRequest = (result as any).executedRequest;
    const requestPath = target.id;
    const historyEntry = ctx.container.requestHistory.addEntry(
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
          status: (result as any).status,
          statusText: (result as any).statusText || '',
          time: (result as any).responseTime ?? 0,
        },
      },
    );
    ctx.container.requestHistory.saveFullResponse(
      environment,
      requestPath,
      payload.requestId as string,
      historyEntry.id,
      {
        timestamp: Date.now(),
        status: (result as any).status,
        statusText: (result as any).statusText || '',
        headers: (result as any).headers || {},
        cookies: (result as any).cookies || [],
        body: (result as any).body,
        time: (result as any).responseTime ?? 0,
      },
    );
  } catch (error) {
    console.warn('[viewer] request history save failed:', error);
  }

  try { await ctx.cookieJar.flush(); } catch { /* ignore */ }

  // `consoleLog` mirrors the extension's channel: each script line carries the
  // severity parsed from its `[level]` marker and the `[request [phase]]`
  // source prefix, so the Runner console renders the same entries.
  const body = result && typeof result === 'object'
    ? { ...(result as Record<string, unknown>), consoleLog: consoleEntries }
    : { consoleLog: consoleEntries };
  sendJson(res, 200, body);
  return true;
}

/**
 * Collect script console output as channel entries.
 *
 * Mirrors `ConsoleService.logRawLines(output, '<requestName> [<phase>]')` in the
 * extension: each raw `[level] message` line is unwrapped to its own severity
 * and prefixed with the request/phase source.
 */
function liveConsoleOutputHandler(entries: LiveLogEntry[]): (messages: string[], source: ConsoleOutputSource) => void {
  return (messages, source) => {
    const sourceLabel = `${source.requestName} [${source.phase}]`;
    for (const message of messages) {
      entries.push(formatScriptConsoleEntry(message, sourceLabel));
    }
  };
}
