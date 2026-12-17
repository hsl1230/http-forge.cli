/**
 * Import a collection from in-memory content.
 *
 * The `import collection` command takes file paths and also handles AI
 * enhancement and environment creation. The runner's upload dialog only has
 * the bytes and a filename, so this module wraps the same core importers for
 * that path. HAR hydration lives here so the command and the viewer share one
 * implementation.
 */

import {
  countRequests,
  importHarCaptures,
  parseCurlCommand,
  parseHar,
  ServiceIdentifiers,
  type Collection,
  type HarCaptureImportResult,
  type HarMatchedRecord,
  type IOpenApiImporter,
  type ServiceContainer,
  type UnifiedFolder,
  type UnifiedRequest,
} from '@http-forge/core';
import * as fsp from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

export type CollectionImportFormat = 'postman' | 'openapi' | 'har' | 'curl';
export type CollectionImportType = CollectionImportFormat | 'auto';

export interface CollectionImportInput {
  content: string;
  filename?: string;
  type?: CollectionImportType;
  name?: string;
}

export interface CollectionImportResult {
  collection: Collection | null;
  requestCount: number;
  source: CollectionImportFormat;
  /** HAR captures matched to existing requests (recorded as history). */
  matchedCount?: number;
  /** HAR capture matches with their target request and environment. */
  matched?: HarMatchedRecord[];
  /** Environments created for captured hosts without a matching environment. */
  environmentsCreated?: string[];
}

export interface HarContentImportOptions {
  name?: string;
  generateAssertions?: boolean;
  groupByHost?: boolean;
  /** Keep only the first entry per method + URL before matching/importing. */
  dedupe?: boolean;
}

/**
 * Import HAR captures: match existing requests into history and create a new
 * collection for only the unmatched requests.
 */
export async function importHarContent(
  container: ServiceContainer,
  content: string,
  options: HarContentImportOptions = {},
): Promise<HarCaptureImportResult> {
  let parsed;
  try {
    parsed = parseHar(content, {
      skipFailed: false,
      generateAssertions: options.generateAssertions === true,
    });
  } catch (error) {
    throw new Error(`Invalid HAR file: ${(error as Error).message}`);
  }

  let requests = parsed.requests;
  if (options.dedupe) {
    const seen = new Set<string>();
    requests = requests.filter((request) => {
      const key = `${request.method.toUpperCase()}:${request.url}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  return importHarCaptures(
    {
      collection: container.collection,
      environmentConfig: container.environmentConfig,
      requestHistory: container.requestHistory,
    },
    requests,
    {
      collectionName: options.name,
      generateAssertions: options.generateAssertions,
      groupByHost: options.groupByHost,
    },
  );
}

/** Infer the source format from the filename, then the payload shape. */
export function detectCollectionImportFormat(
  content: string,
  filename?: string,
): CollectionImportFormat {
  const lower = (filename ?? '').toLowerCase();
  if (lower.endsWith('.har')) return 'har';
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'openapi';
  if (lower.endsWith('.postman_collection.json')) return 'postman';
  if (/^\s*curl\s/i.test(content)) return 'curl';

  try {
    const data = JSON.parse(content) as Record<string, unknown> | null;
    if (data && typeof data === 'object') {
      const log = data.log as { entries?: unknown } | undefined;
      if (log && Array.isArray(log.entries)) return 'har';
      if (typeof data.openapi === 'string' || typeof data.swagger === 'string') return 'openapi';
      if (data.info || Array.isArray(data.item)) return 'postman';
      if (Array.isArray(data.items)) return 'postman';
    }
  } catch {
    // Not JSON; fall through to the YAML and error checks.
  }

  if (/^\s*(openapi|swagger)\s*:/m.test(content)) return 'openapi';

  throw new Error('Could not detect the import format. Choose Postman, OpenAPI, HAR, or cURL.');
}

/** Create a collection from uploaded content and return the persisted copy. */
export async function importCollectionFromContent(
  container: ServiceContainer,
  input: CollectionImportInput,
): Promise<CollectionImportResult> {
  const content = input.content ?? '';
  if (!content.trim()) throw new Error('Import content is empty');

  const source = input.type && input.type !== 'auto'
    ? input.type
    : detectCollectionImportFormat(content, input.filename);
  const name = input.name?.trim();

  if (source === 'postman') {
    return importPostman(container, content, name);
  }
  if (source === 'openapi') {
    return importOpenApi(container, content, name);
  }
  if (source === 'har') {
    return importHar(container, content, name);
  }
  return importCurl(container, content, name);
}

async function importPostman(
  container: ServiceContainer,
  content: string,
  name: string | undefined,
): Promise<CollectionImportResult> {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'http-forge-import-'));
  try {
    const file = path.join(dir, 'import.json');
    await fsp.writeFile(file, content, 'utf-8');
    const collection = await container.collection.importCollection(file);
    if (name && name !== collection.name) {
      await container.collection.renameCollection(collection.id, name);
      collection.name = name;
    }
    return { collection, source: 'postman', requestCount: countRequests(collection.items) };

  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
}

async function importOpenApi(
  container: ServiceContainer,
  content: string,
  name: string | undefined,
): Promise<CollectionImportResult> {
  const importer = container.resolve<IOpenApiImporter>(ServiceIdentifiers.OpenApiImporter);
  const result = await importer.importFromString(content, {
    collectionName: name || undefined,
  });
  return {
    collection: result.collection,
    source: 'openapi',
    requestCount: countRequests(result.collection.items),
  };
}

async function importHar(
  container: ServiceContainer,
  content: string,
  name: string | undefined,
): Promise<CollectionImportResult> {
  const result = await importHarContent(container, content, { name });
  return {
    collection: result.collection,
    source: 'har',
    requestCount: result.createdRequestCount,
    matchedCount: result.matchedCount,
    matched: result.matched,
    environmentsCreated: result.environmentsCreated,
  };
}

async function importCurl(
  container: ServiceContainer,
  content: string,
  name: string | undefined,
): Promise<CollectionImportResult> {
  const parsed = parseCurlCommand(content);
  if (!parsed.url) throw new Error('Could not extract a URL from the cURL command');

  const collection = await container.collection.createCollection(
    name || `${parsed.name} Collection`,
  );
  await container.collection.createRequest({
    collectionId: collection.id,
    name: parsed.name || 'Request',
    method: parsed.method,
    url: parsed.url,
    ...(parsed.headers.length > 0 ? { headers: parsed.headers } : {}),
    ...(parsed.queryParams.length > 0 ? { query: parsed.queryParams } : {}),
    ...(parsed.body ? { body: parsed.body } : {}),
  });
  const saved = container.collection.getCollectionById(collection.id) ?? collection;
  return { collection: saved, source: 'curl', requestCount: countRequests(saved.items) };
}

/**
 * Recreate parsed (HAR/unified) items in a persisted collection, preserving
 * folders and request order.
 */
export async function hydrateParsedCollection(
  container: ServiceContainer,
  collection: Collection,
  items: Array<UnifiedFolder | UnifiedRequest>,
): Promise<void> {
  for (const item of items) {
    if (item.type === 'folder') {
      const folder = await container.collection.createFolder({
        collectionId: collection.id,
        name: item.name,
      });
      for (const child of item.items ?? []) {
        if (child.type === 'request') {
          await createHydratedRequest(container, collection.id, folder.id, child);
        }
      }
    } else if (item.type === 'request') {
      await createHydratedRequest(container, collection.id, undefined, item);
    }
  }
}

async function createHydratedRequest(
  container: ServiceContainer,
  collectionId: string,
  parentId: string | undefined,
  request: UnifiedRequest,
): Promise<void> {
  await container.collection.createRequest({
    collectionId,
    parentId,
    name: request.name,
    method: request.method,
    url: request.url,
    ...(request.headers?.length ? { headers: request.headers } : {}),
    ...(request.query?.length ? { query: request.query } : {}),
    ...(request.body ? { body: request.body } : {}),
    ...(request.scripts?.postResponse ? { scripts: request.scripts } : {}),
  });
}

