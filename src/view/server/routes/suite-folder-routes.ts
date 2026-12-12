import type { ServiceContainer } from '@http-forge/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson, readJsonObject } from '../../common/http-helpers';

export interface SuiteFolderRouteContext {
  container: ServiceContainer;
  sendJson: (res: ServerResponse, status: number, body: unknown) => void;
  readJsonObject: (req: IncomingMessage) => Promise<Record<string, unknown>>;
}

export async function handleSuiteFolderRoutes(
  ctx: SuiteFolderRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  segments: string[],
): Promise<boolean> {
  const { container, sendJson, readJsonObject } = ctx;
  if (!(segments[0] === 'api' && segments[1] === 'suite-folders')) return false;

  if (segments.length === 2 && req.method === 'POST') {
    const body = await readJsonObject(req);
    const folderPath = String(body.path ?? '').trim();
    if (!folderPath) { sendJson(res, 400, { error: 'path is required' }); return true; }
    await container.testSuite.createFolder(folderPath);
    sendJson(res, 201, { path: folderPath });
    return true;
  }
  if (segments.length === 3 && segments[2] === 'rename' && req.method === 'POST') {
    const body = await readJsonObject(req);
    const oldPath = String(body.oldPath ?? '').trim();
    const newPath = String(body.newPath ?? '').trim();
    if (!oldPath || !newPath) { sendJson(res, 400, { error: 'oldPath and newPath are required' }); return true; }
    await container.testSuite.renameFolder(oldPath, newPath);
    sendJson(res, 200, { renamed: true, path: newPath });
    return true;
  }
  if (segments.length === 3 && segments[2] === 'delete' && req.method === 'POST') {
    const body = await readJsonObject(req);
    const folderPath = String(body.path ?? '').trim();
    const deleteSuites = body.deleteSuites === true;
    if (!folderPath) { sendJson(res, 400, { error: 'path is required' }); return true; }
    await container.testSuite.deleteFolder(folderPath, deleteSuites);
    sendJson(res, 200, { deleted: true });
    return true;
  }
  if (segments.length >= 3 && req.method === 'DELETE') {
    const folderPath = segments.slice(2).join('/');
    await container.testSuite.deleteFolder(folderPath, false);
    sendJson(res, 200, { deleted: true });
    return true;
  }
  return false;
}
