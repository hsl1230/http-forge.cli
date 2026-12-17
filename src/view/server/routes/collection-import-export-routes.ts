/**
 * Collection import/export routes for the runner UI.
 *
 * The browser uploads file contents as JSON and downloads a single artifact
 * per format. Core owns parsing/formatting; this module only handles HTTP
 * concerns (limits, status codes, download headers).
 */

import {
  renderCollectionAsRestClient,
  ServiceIdentifiers,
  type IOpenApiExporter,
  type ServiceContainer,
} from '@http-forge/core';
import * as fsp from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import type { URL } from 'node:url';
import {
  importCollectionFromContent,
  type CollectionImportType,
} from '../../../services/collection-import-service';
import { readBody, sendDownload, sendJson } from '../../common/http-helpers';

const MAX_IMPORT_BYTES = 25 * 1024 * 1024;
const IMPORT_TYPES = new Set<CollectionImportType>(['auto', 'postman', 'openapi', 'har', 'curl']);

export interface CollectionImportExportRouteContext {
  container: ServiceContainer;
}

export async function handleCollectionImportExportRoutes(
  ctx: CollectionImportExportRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  segments: string[],
  url: URL,
): Promise<boolean> {
  if (!(segments[0] === 'api' && segments[1] === 'collections')) return false;

  // POST /api/collections/import
  if (segments.length === 3 && segments[2] === 'import' && req.method === 'POST') {
    await handleImport(ctx, req, res);
    return true;
  }

  // GET /api/collections/:id/export?format=json|openapi|rest-client
  if (segments.length === 4 && segments[3] === 'export') {
    if (req.method !== 'GET') {
      sendJson(res, 405, { error: `Method ${req.method} not allowed` });
      return true;
    }
    await handleExport(ctx, res, segments[2], url);
    return true;
  }

  return false;
}

async function handleImport(
  ctx: CollectionImportExportRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  let body: Record<string, unknown>;
  try {
    body = JSON.parse((await readBody(req, MAX_IMPORT_BYTES)) || '{}');
  } catch (error) {
    sendJson(res, 400, { error: `Invalid import payload: ${(error as Error).message}` });
    return;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    sendJson(res, 400, { error: 'Request body must be a JSON object' });
    return;
  }

  const type = String(body.type ?? 'auto') as CollectionImportType;
  if (!IMPORT_TYPES.has(type)) {
    sendJson(res, 400, { error: `Unsupported import type: ${type}` });
    return;
  }

  try {
    const result = await importCollectionFromContent(ctx.container, {
      content: typeof body.content === 'string' ? body.content : '',
      filename: typeof body.filename === 'string' ? body.filename : undefined,
      name: typeof body.name === 'string' ? body.name : undefined,
      type,
    });
    sendJson(res, 201, {
      id: result.collection?.id ?? null,
      name: result.collection?.name ?? null,
      requestCount: result.requestCount,
      source: result.source,
      ...(result.matchedCount !== undefined ? { matchedCount: result.matchedCount } : {}),
      ...(result.environmentsCreated?.length
        ? { environmentsCreated: result.environmentsCreated }
        : {}),
    });
  } catch (error) {
    sendJson(res, 400, { error: error instanceof Error ? error.message : String(error) });
  }
}

async function handleExport(
  ctx: CollectionImportExportRouteContext,
  res: ServerResponse,
  collectionId: string,
  url: URL,
): Promise<void> {
  const collection = ctx.container.collection.getCollectionById(collectionId);
  if (!collection) {
    sendJson(res, 404, { error: 'Collection not found' });
    return;
  }

  const format = url.searchParams.get('format') ?? 'json';
  const baseName = slugify(collection.name);

  if (format === 'json') {
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'http-forge-export-'));
    try {
      const file = path.join(dir, 'collection.json');
      await ctx.container.collection.exportCollection(collection.id, file);
      sendDownload(
        res,
        `${baseName}.postman_collection.json`,
        'application/json',
        await fsp.readFile(file, 'utf-8'),
      );
    } finally {
      await fsp.rm(dir, { recursive: true, force: true });
    }
    return;
  }

  if (format === 'openapi') {
    const as = url.searchParams.get('as') === 'yaml' ? 'yaml' : 'json';
    const exporter = ctx.container.resolve<IOpenApiExporter>(ServiceIdentifiers.OpenApiExporter);
    const spec = await exporter.export(collection.id, { format: as });
    sendDownload(
      res,
      `${baseName}.openapi.${as === 'yaml' ? 'yaml' : 'json'}`,
      as === 'yaml' ? 'application/yaml' : 'application/json',
      spec,
    );
    return;
  }

  if (format === 'rest-client') {
    sendDownload(
      res,
      `${baseName}.http`,
      'text/plain',
      renderCollectionAsRestClient(collection),
    );
    return;
  }

  sendJson(res, 400, { error: `Unsupported export format: ${format}` });
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'collection';
}
