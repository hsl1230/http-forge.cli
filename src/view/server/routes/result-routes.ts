import type { ServiceContainer } from '@http-forge/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson, readJsonObject } from '../../common/http-helpers';
import { ResultStorageService } from '@http-forge/core';
import { buildResultFileName } from '@http-forge/core';

export interface ResultRouteContext {
  container: ServiceContainer;
  parsed: { workspace: string };
  selectedEnvironment: string | undefined;
  sendJson: (res: ServerResponse, status: number, body: unknown) => void;
  readJsonObject: (req: IncomingMessage) => Promise<Record<string, unknown>>;
  setSelectedEnvironment: (name: string) => void;
}

interface HistoryGroupUI {
  ticket: string | null;
  branch: string;
  isCurrent: boolean;
  isShared: boolean;
  entries: any[];
}

/** Mirrors the extension's history grouping/sorting for the CLI sidebar. */
function buildHistoryGroupsUI(grouped: Map<string, any[]>, isShared: boolean): HistoryGroupUI[] {
  const result: HistoryGroupUI[] = [];
  for (const [key, entries] of grouped) {
    const sortedEntries = [...entries].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    const ticket = sortedEntries[0]?.ticket || null;
    const branch = sortedEntries[0]?.branch || key || '';
    if (branch === 'unknown' && !ticket) {
      const byYearMonth = new Map<string, any[]>();
      for (const entry of sortedEntries) {
        const date = new Date(entry.timestamp || Date.now());
        const yearMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        if (!byYearMonth.has(yearMonth)) byYearMonth.set(yearMonth, []);
        byYearMonth.get(yearMonth)!.push(entry);
      }
      for (const [yearMonth, monthEntries] of byYearMonth) {
        const [year, month] = yearMonth.split('-');
        const monthName = new Date(parseInt(year, 10), parseInt(month, 10) - 1)
          .toLocaleString('default', { month: 'short' });
        result.push({
          ticket: null,
          branch: `${monthName} ${year}`,
          isCurrent: false,
          isShared,
          entries: monthEntries,
        });
      }
    } else {
      result.push({ ticket, branch, isCurrent: false, isShared, entries: sortedEntries });
    }
  }
  return result;
}

function getHistoryGroupsUI(
  container: ServiceContainer,
  environment: string,
  requestPath: string,
  requestId: string,
): HistoryGroupUI[] {
  const service = container.requestHistory;
  const localGroups = buildHistoryGroupsUI(
    service.getEntriesGroupedByTicket(environment, requestPath, requestId),
    false,
  );
  const sharedGroups = buildHistoryGroupsUI(
    service.getSharedEntriesGroupedByTicket(environment, requestPath, requestId),
    true,
  );
  const result = [...sharedGroups, ...localGroups];
  result.sort((a, b) => {
    if (a.isShared !== b.isShared) return a.isShared ? -1 : 1;
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    const aTime = a.entries[0]?.timestamp || 0;
    const bTime = b.entries[0]?.timestamp || 0;
    return bTime - aTime;
  });
  return result;
}

function historyRequestIdentity(
  collectionId: unknown,
  requestId: unknown,
  environment: unknown,
  selectedEnvironment: string,
): { collectionId: string; requestId: string; environment: string } {
  return {
    collectionId: String(collectionId ?? ''),
    requestId: String(requestId ?? ''),
    environment: String(environment ?? '') || selectedEnvironment,
  };
}

export async function handleResultRoutes(
  ctx: ResultRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  segments: string[],
  url: URL,
): Promise<boolean> {
  const { container, parsed, sendJson, readJsonObject } = ctx;
  const selectedEnvironment = ctx.selectedEnvironment ?? '';

  // GET /api/runs
  if (pathname === '/api/runs' && req.method === 'GET') {
    const suiteId = url.searchParams.get('suiteId');
    if (!suiteId) { sendJson(res, 400, { error: 'suiteId is required' }); return true; }
    const storage = new ResultStorageService(container.config);
    sendJson(res, 200, await storage.listRuns(suiteId));
    return true;
  }
  // DELETE /api/runs
  if (pathname === '/api/runs' && req.method === 'DELETE') {
    const suiteId = url.searchParams.get('suiteId');
    const runId = url.searchParams.get('runId');
    if (!suiteId || !runId) { sendJson(res, 400, { error: 'suiteId and runId are required' }); return true; }
    const storage = new ResultStorageService(container.config);
    await storage.deleteRun(suiteId, runId);
    sendJson(res, 200, { deleted: true });
    return true;
  }

  // GET /api/runs/detail
  if (pathname === '/api/runs/detail' && req.method === 'GET') {
    const suiteId = url.searchParams.get('suiteId');
    const runId = url.searchParams.get('runId');
    if (!suiteId || !runId) { sendJson(res, 400, { error: 'suiteId and runId are required' }); return true; }
    const storage = new ResultStorageService(container.config);
    const manifest = await storage.getManifest(suiteId, runId);
    const summaries: any[] = [];
    for (let page = 1; page <= Math.max(1, manifest.totalIndexPages); page++) {
      try {
        const indexPage = await storage.getIndexPage(suiteId, runId, page);
        summaries.push(...indexPage.summaries.map((summary: any) => ({
          ...summary,
          resultFile: buildResultFileName(summary.i, summary.it, summary.r),
        })));
      } catch {
        // skip missing page
      }
    }
    sendJson(res, 200, { manifest, summaries });
    return true;
  }

  // GET /api/runs/result
  if (pathname === '/api/runs/result' && req.method === 'GET') {
    const suiteId = url.searchParams.get('suiteId');
    const runId = url.searchParams.get('runId');
    const file = url.searchParams.get('file') ?? '';
    if (!suiteId || !runId || !file) {
      sendJson(res, 400, { error: 'suiteId, runId, and file are required' });
      return true;
    }
    if (!/^[A-Za-z0-9._-]+$/.test(file)) {
      sendJson(res, 400, { error: 'Invalid result file name' });
      return true;
    }
    const storage = new ResultStorageService(container.config);
    try {
      sendJson(res, 200, await storage.getResultDetails(suiteId, runId, file));
    } catch {
      sendJson(res, 404, { error: 'Result details not found' });
    }
    return true;
  }

  // GET /api/runs/report
  if (pathname === '/api/runs/report' && req.method === 'GET') {
    const suiteId = url.searchParams.get('suiteId');
    const runId = url.searchParams.get('runId');
    const format = url.searchParams.get('format') === 'junit' ? 'junit' : 'html';
    if (!suiteId || !runId) {
      sendJson(res, 400, { error: 'suiteId and runId are required' });
      return true;
    }
    const storage = new ResultStorageService(container.config);
    const result = format === 'junit'
      ? await storage.generateJunitReport(suiteId, runId)
      : await storage.regenerateHtmlReport(suiteId, runId);
    sendJson(res, 200, result ?? { error: 'Report generation failed' });
    return true;
  }

  // GET /api/history
  if (pathname === '/api/history' && req.method === 'GET') {
    const collectionId = url.searchParams.get('collectionId');
    const requestId = url.searchParams.get('requestId');
    const environment = url.searchParams.get('environment') || selectedEnvironment;
    if (!collectionId || !requestId || !environment) {
      sendJson(res, 400, { error: 'collectionId, requestId, and environment are required' });
      return true;
    }
    const requestPath = collectionId;
    const history = container.requestHistory.loadHistory(environment, requestPath, requestId);
    sendJson(res, 200, history || { environment, requestPath, requestId, method: '', requests: [] });
    return true;
  }

  // GET /api/history/groups
  if (pathname === '/api/history/groups' && req.method === 'GET') {
    const identity = historyRequestIdentity(
      url.searchParams.get('collectionId'),
      url.searchParams.get('requestId'),
      url.searchParams.get('environment'),
      selectedEnvironment,
    );
    if (!identity.collectionId || !identity.requestId || !identity.environment) {
      sendJson(res, 400, { error: 'collectionId, requestId, and environment are required' });
      return true;
    }
    const history = getHistoryGroupsUI(
      container,
      identity.environment,
      identity.collectionId,
      identity.requestId,
    );
    sendJson(res, 200, { history });
    return true;
  }

  // GET /api/history/response
  if (pathname === '/api/history/response' && req.method === 'GET') {
    const collectionId = url.searchParams.get('collectionId');
    const requestId = url.searchParams.get('requestId');
    const entryId = url.searchParams.get('entryId') || '';
    const environment = url.searchParams.get('environment') || selectedEnvironment;
    if (!collectionId || !requestId || !entryId || !environment) {
      sendJson(res, 400, { error: 'collectionId, requestId, entryId, and environment are required' });
      return true;
    }
    const shared = url.searchParams.get('shared') === '1' || url.searchParams.get('shared') === 'true';
    const requestPath = collectionId;
    const full = shared
      ? container.requestHistory.loadSharedFullResponse(environment, requestPath, requestId, entryId)
      : container.requestHistory.loadFullResponse(environment, requestPath, requestId, entryId);
    sendJson(res, 200, full);
    return true;
  }

  // POST /api/history/{delete,share,move,rename-group}
  if (
    req.method === 'POST' &&
    (pathname === '/api/history/delete' || pathname === '/api/history/share' ||
      pathname === '/api/history/move' || pathname === '/api/history/rename-group')
  ) {
    const body = await readJsonObject(req);
    const identity = historyRequestIdentity(
      body.collectionId,
      body.requestId,
      body.environment,
      selectedEnvironment,
    );
    if (!identity.collectionId || !identity.requestId || !identity.environment) {
      sendJson(res, 400, { error: 'collectionId, requestId, and environment are required' });
      return true;
    }
    const requestPath = identity.collectionId;
    const entryId = String(body.entryId ?? '');
    const tag = String(body.tag ?? '').trim();
    let updated = false;
    if (pathname === '/api/history/delete') {
      if (!entryId) {
        sendJson(res, 400, { error: 'entryId is required' });
        return true;
      }
      updated = body.shared === true
        ? container.requestHistory.deleteSharedEntry(identity.environment, requestPath, identity.requestId, entryId)
        : container.requestHistory.deleteEntry(identity.environment, requestPath, identity.requestId, entryId);
    } else if (pathname === '/api/history/share') {
      if (!entryId || !tag) {
        sendJson(res, 400, { error: 'entryId and tag are required' });
        return true;
      }
      updated = container.requestHistory.shareEntry(identity.environment, requestPath, identity.requestId, entryId, tag);
    } else if (pathname === '/api/history/move') {
      if (!entryId || !tag) {
        sendJson(res, 400, { error: 'entryId and tag are required' });
        return true;
      }
      updated = container.requestHistory.moveSharedEntry(identity.environment, requestPath, identity.requestId, entryId, tag);
    } else {
      const oldTag = String(body.oldTag ?? '').trim();
      const newTag = String(body.newTag ?? '').trim();
      if (!oldTag || !newTag) {
        sendJson(res, 400, { error: 'oldTag and newTag are required' });
        return true;
      }
      updated = container.requestHistory.renameSharedGroup(identity.environment, requestPath, identity.requestId, oldTag, newTag);
    }
    const history = getHistoryGroupsUI(container, identity.environment, requestPath, identity.requestId);
    sendJson(res, 200, { updated, history });
    return true;
  }

  return false;
}
