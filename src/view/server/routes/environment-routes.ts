import type { ServiceContainer } from '@http-forge/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson, readJsonObject } from '../../common/http-helpers';

export interface EnvironmentRouteContext {
  container: ServiceContainer;
  selectedEnvironment: string | undefined;
  sendJson: (res: ServerResponse, status: number, body: unknown) => void;
  readJsonObject: (req: IncomingMessage) => Promise<Record<string, unknown>>;
  setSelectedEnvironment: (name: string) => void;
}

export async function handleEnvironmentRoutes(
  ctx: EnvironmentRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  segments: string[],
): Promise<boolean> {
  const { container, sendJson, readJsonObject, setSelectedEnvironment } = ctx;

  // GET/POST /api/environments
  if (pathname === '/api/environments' && req.method === 'GET') {
    const envs = container.environmentConfig.getAllEnvironments().map((e: any) => ({
      name: e.name, active: e.name === ctx.selectedEnvironment,
    }));
    sendJson(res, 200, envs);
    return true;
  }
  if (pathname === '/api/environments' && req.method === 'POST') {
    const body = await readJsonObject(req);
    const name = String(body.name ?? '').trim();
    if (!name) { sendJson(res, 400, { error: 'name is required' }); return true; }
    await container.environmentConfig.createEnvironment(name);
    sendJson(res, 201, { name });
    return true;
  }

  if (!(segments[0] === 'api' && segments[1] === 'environments')) return false;

  const target = container.environmentConfig.getAllEnvironments()
    .find((e: any) => e.name === segments[2]);
  if (!target) {
    if (segments.length >= 3) {
      sendJson(res, 404, { error: 'Environment not found' });
      return true;
    }
    return false;
  }

  // GET /api/environments/:name
  if (segments.length === 3 && req.method === 'GET') {
    sendJson(res, 200, { name: target.name, variables: target.variables ?? {} });
    return true;
  }
  // PUT /api/environments/:name
  if (segments.length === 3 && req.method === 'PUT') {
    const body = await readJsonObject(req);
    if (!body.variables || typeof body.variables !== 'object' || Array.isArray(body.variables)) {
      sendJson(res, 400, { error: 'variables object is required' });
      return true;
    }
    const next = Object.fromEntries(
      Object.entries(body.variables as Record<string, unknown>)
        .map(([k, v]) => [k, String(v ?? '')]),
    );
    const shared = container.environmentConfig.getSharedConfig();
    const stored = shared?.environments?.[target.name];
    if (!shared || !stored) { sendJson(res, 404, { error: 'Environment file not found' }); return true; }
    stored.variables = next;
    container.environmentConfig.saveSharedConfig(shared);
    await container.environmentConfig.resetEnvironmentOverrides(target.name);
    sendJson(res, 200, { updated: true, name: target.name, variables: next });
    return true;
  }
  // DELETE /api/environments/:name
  if (segments.length === 3 && req.method === 'DELETE') {
    await container.environmentConfig.deleteEnvironment(target.id);
    sendJson(res, 200, { deleted: true, name: target.name });
    return true;
  }
  // POST /api/environments/:name/select
  if (segments.length === 4 && segments[3] === 'select' && req.method === 'POST') {
    await container.environmentConfig.setSelectedEnvironment(segments[2]);
    setSelectedEnvironment(segments[2]);
    sendJson(res, 200, { selected: segments[2] });
    return true;
  }
  // POST /api/environments/:name/rename
  if (segments.length === 4 && segments[3] === 'rename' && req.method === 'POST') {
    const body = await readJsonObject(req);
    const newName = String(body.name ?? '').trim();
    if (!newName) { sendJson(res, 400, { error: 'name is required' }); return true; }
    await container.environmentConfig.renameEnvironment(segments[2], newName);
    if (ctx.selectedEnvironment === segments[2]) setSelectedEnvironment(newName);
    sendJson(res, 200, { renamed: true, name: newName });
    return true;
  }
  // POST /api/environments/:name/duplicate
  if (segments.length === 4 && segments[3] === 'duplicate' && req.method === 'POST') {
    const body = await readJsonObject(req);
    const newName = String(body.name ?? '').trim();
    if (!newName) { sendJson(res, 400, { error: 'name is required' }); return true; }
    await container.environmentConfig.duplicateEnvironment(segments[2], newName);
    sendJson(res, 201, { name: newName });
    return true;
  }

  return false;
}
