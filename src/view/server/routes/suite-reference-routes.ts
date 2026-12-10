import type { ServiceContainer } from '@http-forge/core';
import { isHookSuiteRef, loadSuiteReferencePreview, resolveSuiteRef, suiteRefForSuite } from '@http-forge/core';
import * as fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import * as path from 'node:path';
import type { URL } from 'node:url';
import { readJsonObject, sendJson } from '../../common/http-helpers';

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
  if (req.method !== 'GET' && req.method !== 'POST') return false;

  const suite = await ctx.container.testSuite.getSuite(segments[2]);
  if (!suite) {
    sendJson(res, 404, { error: 'Suite not found' });
    return true;
  }

  // GET/POST /api/suites/:id/references/validate — cheap ref check for editors.
  if (segments.length === 5 && segments[4] === 'validate') {
    const suitesDir = ctx.container.config.getSuitesPath();
    const suites = await ctx.container.testSuite.getAllSuites();
    if (req.method === 'GET') {
      const ref = (url.searchParams.get('ref') ?? '').trim();
      if (!ref) {
        sendJson(res, 400, { error: 'ref is required' });
        return true;
      }
      sendJson(res, 200, validateRef(suitesDir, suites, ref));
      return true;
    }
    if (req.method === 'POST') {
      const body = await readJsonObject(req);
      const refs = Array.isArray(body.refs) ? body.refs.map(String) : [];
      const results: Record<string, unknown> = {};
      for (const ref of refs) {
        const trimmed = ref.trim();
        if (trimmed) results[trimmed] = validateRef(suitesDir, suites, trimmed);
      }
      sendJson(res, 200, { results });
      return true;
    }
    return false;
  }

  // GET /api/suites/:id/references?ref=... — full read-only preview.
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

/** Resolve a ref without materializing content (used by the editors). */
function validateRef(
  suitesDir: string,
  suites: Array<{ id: string; name: string; folderPath?: string }>,
  ref: string
): { ref: string; valid: boolean; suiteId?: string; name?: string; error?: string } {
  const resolved = resolveSuiteRef(suitesDir, ref);
  if (!resolved) {
    return { ref, valid: false, error: `Suite not found: "${ref}"` };
  }
  if (isHookSuiteRef(resolved.ref)) {
    return { ref: resolved.ref, valid: false, error: 'Hook suites cannot be referenced by a suite node' };
  }
  let name = resolved.ref;
  try {
    const data = JSON.parse(fs.readFileSync(resolved.filePath, 'utf-8'));
    if (typeof data?.name === 'string' && data.name) name = data.name;
  } catch {
    // keep the ref as the display name
  }
  const suite = suites.find((entry) => suiteRefForSuite(entry) === resolved.ref);
  return { ref: resolved.ref, valid: true, suiteId: suite?.id, name };
}
