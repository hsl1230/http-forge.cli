import type { ServiceContainer } from '@http-forge/core';
import { loadSuiteReferencePreview } from '@http-forge/core';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { URL } from 'node:url';
import { sendJson } from '../../common/http-helpers';

export interface SuiteReferenceRouteContext {
  container: ServiceContainer;
}

/**
 * Read-only preview of a suite referenced by a `"type": "suite"` node.
 * The content is loaded fresh from disk and never written back, so expanding
 * a suite node in the editor cannot modify the referenced suite.
 */
export async function handleSuiteReferenceRoutes(
  ctx: SuiteReferenceRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  segments: string[],
  url: URL,
): Promise<boolean> {
  if (!(segments[0] === 'api' && segments[1] === 'suites' && segments[3] === 'references')) {
    return false;
  }
  if (req.method !== 'GET') return false;

  const suite = await ctx.container.testSuite.getSuite(segments[2]);
  if (!suite) {
    sendJson(res, 404, { error: 'Suite not found' });
    return true;
  }

  const ref = (url.searchParams.get('ref') ?? '').trim();
  if (!ref) {
    sendJson(res, 400, { error: 'ref is required' });
    return true;
  }

  const preview = loadSuiteReferencePreview(ctx.container.config.getSuitesPath(), ref);
  if (!preview) {
    sendJson(res, 404, { error: `Suite reference not found: "${ref}"` });
    return true;
  }

  sendJson(res, 200, {
    ref: preview.ref,
    name: preview.name,
    file: preview.filePath,
    nodes: preview.nodes,
  });
  return true;
}
