import { flattenRequests } from '@http-forge/core';
import type { ServiceContainer } from '@http-forge/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson, readJsonObject } from '../../common/http-helpers';

/**
 * Narrow context required by collection route handlers.
 * Dependency Inversion: handlers depend on this abstraction, not on the
 * full viewer-server closure.
 */
export interface CollectionRouteContext {
  container: ServiceContainer;
  sendJson: (res: ServerResponse, status: number, body: unknown) => void;
  readJsonObject: (req: IncomingMessage) => Promise<Record<string, unknown>>;
}

/**
 * Handle collection collection-level routes (list + create).
 * Returns true if the request was handled.
 *
 * Open/Closed: new collection sub-routes can be added here without touching
 * the dispatcher in viewer-server.ts.
 */
export async function handleCollectionCollectionRoutes(
  ctx: CollectionRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  segments: string[],
): Promise<boolean> {
  if (!(segments[0] === 'api' && segments[1] === 'collections')) return false;
  if (segments.length !== 2) return false;

  if (req.method === 'GET') {
    const collections = ctx.container.collection.getAllCollections().map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      requestCount: flattenRequests(candidate).length,
    }));
    ctx.sendJson(res, 200, collections);
    return true;
  }

  if (req.method === 'POST') {
    const body = await ctx.readJsonObject(req);
    const name = String(body.name ?? '').trim();
    if (!name) {
      ctx.sendJson(res, 400, { error: 'name is required' });
      return true;
    }
    const created = await ctx.container.collection.createCollection(name);
    ctx.sendJson(res, 201, { id: created.id, name: created.name });
    return true;
  }

  return false;
}
