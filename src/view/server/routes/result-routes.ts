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
    const requestPath = collectionId;
    const full = container.requestHistory.loadFullResponse(environment, requestPath, requestId, entryId);
    sendJson(res, 200, full);
    return true;
  }

  return false;
}
