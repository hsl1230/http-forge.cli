import type { ServiceContainer } from '@http-forge/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson, readJsonObject } from '../../common/http-helpers';
import { buildSuiteTree, mapCollectionItems } from '../../common/workspace-tree';
import { flattenRequests } from '@http-forge/core';
import type { ViewerConsoleLog } from '../viewer-console';
import { buildCompletionContextState } from '../completion-context';

export interface MetaRouteContext {
  container: ServiceContainer;
  collection: any;
  environments: string[];
  selectedEnvironment: string | undefined;
  variableKeys: Set<string>;
  getSessionVariables?: () => Record<string, string>;
  collectionList: () => unknown[];
  /** Bounded host console buffer polled by the runner page. */
  consoleLog?: ViewerConsoleLog;
  sendJson: (res: ServerResponse, status: number, body: unknown) => void;
  readJsonObject: (req: IncomingMessage) => Promise<Record<string, unknown>>;
}

export async function handleMetaRoutes(
  ctx: MetaRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  _segments: string[],
  url: URL,
): Promise<boolean> {
  const { container, collection, environments, selectedEnvironment, variableKeys, collectionList, sendJson } = ctx;

  if (pathname === '/health') {
    sendJson(res, 200, { status: 'ok', collection: collection.name, requests: flattenRequests(collection).length, environments: environments.length });
    return true;
  }

  if (pathname === '/api/console/logs' && req.method === 'GET') {
    const since = Number(url.searchParams.get('since') ?? '0');
    sendJson(res, 200, ctx.consoleLog?.snapshot(Number.isFinite(since) ? since : 0) ?? { entries: [], total: 0 });
    return true;
  }

  if (pathname === '/api/workspace') {
    sendJson(res, 200, {
      collectionId: collection.id,
      collectionName: collection.name,
      collections: collectionList(),
      environments,
      selectedEnvironment,
    });
    return true;
  }

  if (pathname === '/api/tree') {
    const tree = {
      collections: container.collection.getAllCollections().map((candidate: any) => ({
        id: candidate.id,
        name: candidate.name,
        type: 'collection',
        children: mapCollectionItems(candidate.items),
      })),
      suites: buildSuiteTree(await container.testSuite.getAllSuites()),
      environments: container.environmentConfig.getAllEnvironments()
        .map((e: any) => ({ name: e.name, active: e.name === selectedEnvironment }))
        .sort((a: any, b: any) => a.name.localeCompare(b.name)),
      selectedEnvironment,
    };
    sendJson(res, 200, tree);
    return true;
  }

  if (pathname === '/api/variables') {
    const requestedCollectionId = url.searchParams.get('collectionId');
    const targetCollection = requestedCollectionId
      ? (container.collection.getCollectionById(requestedCollectionId) || collection)
      : collection;
    const completionState = buildCompletionContextState(
      container,
      targetCollection,
      selectedEnvironment,
      ctx.getSessionVariables?.() || {},
      variableKeys,
    );
    // `variables` is the legacy name-only list; the scope maps power template
    // completion and hover in the CLI just as they do in the extension.
    sendJson(res, 200, completionState);
    return true;
  }

  if (pathname === '/api/globals' && req.method === 'GET') {
    const shared = container.environmentConfig.getSharedConfig();
    sendJson(res, 200, { variables: shared?.globalVariables ?? {} });
    return true;
  }

  if (pathname === '/api/globals' && req.method === 'PUT') {
    const body = await ctx.readJsonObject(req);
    if (!body.variables || typeof body.variables !== 'object' || Array.isArray(body.variables)) {
      sendJson(res, 400, { error: 'variables object is required' });
      return true;
    }
    const shared = container.environmentConfig.getSharedConfig();
    if (!shared) {
      sendJson(res, 404, { error: 'Shared environment config not found' });
      return true;
    }
    shared.globalVariables = Object.fromEntries(
      Object.entries(body.variables as Record<string, unknown>)
        .map(([key, value]) => [key, String(value ?? '')]),
    );
    container.environmentConfig.saveSharedConfig(shared);
    container.environmentConfig.clearGlobalVariables();
    sendJson(res, 200, { updated: true, variables: shared.globalVariables });
    return true;
  }

  return false;
}
