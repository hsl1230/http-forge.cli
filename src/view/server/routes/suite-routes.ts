import { buildCompositeSuite, type ServiceContainer, type TestSuite } from '@http-forge/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson, readJsonObject } from '../../common/http-helpers';

export interface SuiteRouteContext {
  container: ServiceContainer;
  sendJson: (res: ServerResponse, status: number, body: unknown) => void;
  readJsonObject: (req: IncomingMessage) => Promise<Record<string, unknown>>;
}

/**
 * Handle suite-level routes. Returns true if handled.
 * Nested suite-request routes (/api/suites/:id/requests/...) stay in viewer-server.
 */
export async function handleSuiteRoutes(
  ctx: SuiteRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  segments: string[],
): Promise<boolean> {
  const { container, sendJson, readJsonObject } = ctx;

  // GET /api/suites
  if (pathname === '/api/suites' && req.method === 'GET') {
    const suites = (await container.testSuite.getAllSuites()).filter((s: any) => !s.isTemporary);
    sendJson(res, 200, suites.map((suite: any) => ({
      id: suite.id,
      name: suite.name,
      folderPath: suite.folderPath ?? '',
      nodeCount: suite.nodes?.length ?? 0,
    })));
    return true;
  }

  if (!(segments[0] === 'api' && segments[1] === 'suites')) return false;

  // POST /api/suites (create)
  if (segments.length === 2 && req.method === 'POST') {
    const body = await readJsonObject(req);
    const name = String(body.name ?? '').trim();
    if (!name) {
      sendJson(res, 400, { error: 'name is required' });
      return true;
    }
    const suite = await container.testSuite.createSuite(name);
    const folderPath = typeof body.folderPath === 'string' ? body.folderPath.trim() : '';
    if (folderPath) {
      suite.folderPath = folderPath;
      await container.testSuite.updateSuite(suite);
    }
    sendJson(res, 201, { id: suite.id, name: suite.name });
    return true;
  }

  // POST /api/suites/temp
  if (segments.length === 2 && segments[2] === 'temp' && req.method === 'POST') {
    // handled elsewhere (kept in viewer-server for now)
    return false;
  }

  // POST /api/suites/composite — build a temporary multi-suite plan.
  if (segments.length === 3 && segments[2] === 'composite' && req.method === 'POST') {
    const body = await readJsonObject(req);
    const folderPath = typeof body.folderPath === 'string'
      ? body.folderPath.trim().replace(/^\/+|\/+$/g, '')
      : '';
    const requestedSuiteIds = Array.isArray(body.suiteIds)
      ? body.suiteIds.map((id) => String(id ?? '').trim()).filter(Boolean)
      : [];
    if (!folderPath && requestedSuiteIds.length === 0) {
      sendJson(res, 400, { error: 'folderPath or suiteIds is required' });
      return true;
    }
    const suiteIds = folderPath
      ? await container.testSuite.getSuiteIdsInFolder(folderPath)
      : [...new Set(requestedSuiteIds)];
    const loaded = await Promise.all(suiteIds.map((id) => container.testSuite.getSuite(id)));
    const suites = loaded.filter((suite): suite is TestSuite => suite !== undefined && !suite.isTemporary);
    if (suites.length === 0) {
      sendJson(res, 404, { error: folderPath ? 'No test suites in this folder.' : 'No suites found.' });
      return true;
    }
    const folderName = folderPath.split('/').filter(Boolean).pop() || folderPath;
    const name = folderPath ? `Folder: ${folderName}` : `Selected Suites (${suites.length})`;
    const composite = buildCompositeSuite(suites, name, container.config.getSuitesPath());
    await container.testSuite.updateSuite(composite);
    sendJson(res, 201, { id: composite.id, name: composite.name });
    return true;
  }

  // POST /api/suites/:id/duplicate
  if (segments.length === 4 && segments[3] === 'duplicate' && req.method === 'POST') {
    const source = await container.testSuite.getSuite(segments[2]);
    if (!source) {
      sendJson(res, 404, { error: 'Suite not found' });
      return true;
    }
    const duplicate = await container.testSuite.duplicateSuite(source.id, source.name + ' (Copy)');
    sendJson(res, 201, { id: duplicate.id, name: duplicate.name });
    return true;
  }

  // GET/PUT/PATCH/DELETE /api/suites/:id
  if (segments.length === 3) {
    const suiteId = segments[2];
    if (req.method === 'GET') {
      const suite = await container.testSuite.getSuite(suiteId);
      if (!suite) {
        sendJson(res, 404, { error: 'Suite not found' });
        return true;
      }
      sendJson(res, 200, suite);
      return true;
    }
    if (req.method === 'PUT') {
      const body = await readJsonObject(req);
      const incoming = (body.suite && typeof body.suite === 'object' && !Array.isArray(body.suite)
        ? body.suite
        : body) as any;
      if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.nodes)) {
        sendJson(res, 400, { error: 'A suite object with a nodes array is required' });
        return true;
      }
      incoming.id = suiteId;
      await container.testSuite.updateSuite(incoming);
      sendJson(res, 200, { updated: true, id: suiteId, name: incoming.name });
      return true;
    }
    if (req.method === 'PATCH') {
      const suite = await container.testSuite.getSuite(suiteId);
      if (!suite) {
        sendJson(res, 404, { error: 'Suite not found' });
        return true;
      }
      const body = await readJsonObject(req);
      if (typeof body.name === 'string' && body.name.trim()) suite.name = body.name.trim();
      if (typeof body.folderPath === 'string') suite.folderPath = body.folderPath;
      await container.testSuite.updateSuite(suite);
      sendJson(res, 200, { updated: true, id: suite.id, name: suite.name });
      return true;
    }
    if (req.method === 'DELETE') {
      sendJson(res, 200, { deleted: await container.testSuite.deleteSuite(suiteId) });
      return true;
    }
  }

  return false;
}
