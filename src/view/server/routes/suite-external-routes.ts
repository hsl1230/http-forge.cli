import type { ServiceContainer } from '@http-forge/core';
import {
  normalizeBlockRef,
  normalizeScriptRef,
  resolveSuiteDirectory,
} from '@http-forge/core';
import * as fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import * as path from 'node:path';
import type { URL } from 'node:url';
import { readJsonObject, sendJson } from '../../common/http-helpers';

export interface SuiteExternalRouteContext {
  container: ServiceContainer;
}

const BLOCK_FILE_PATTERN = /\.block\.json$/;

/**
 * Handle external block/script files that live beside a suite
 * (`blocks/*.block.json`, `scripts/*.js`). These back the node editor's
 * Storage / Ref controls, mirroring the extension's New/Open actions.
 */
export async function handleSuiteExternalRoutes(
  ctx: SuiteExternalRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  segments: string[],
  url: URL,
): Promise<boolean> {
  if (!(segments[0] === 'api' && segments[1] === 'suites' && segments[3] === 'external')) {
    return false;
  }

  const suiteId = segments[2];
  const suite = await ctx.container.testSuite.getSuite(suiteId);
  if (!suite) {
    sendJson(res, 404, { error: 'Suite not found' });
    return true;
  }
  const suiteDir = resolveSuiteDirectory(ctx.container.config.getSuitesPath(), suite);
  if (!suiteDir) {
    sendJson(res, 404, { error: 'Suite directory not found' });
    return true;
  }

  // GET /api/suites/:id/external — list known block and script references.
  if (segments.length === 4 && req.method === 'GET') {
    sendJson(res, 200, {
      blocks: listFiles(suiteDir, 'blocks', BLOCK_FILE_PATTERN, 'blocks/'),
      scripts: listFiles(suiteDir, 'scripts', /\.js$/, 'scripts/'),
    });
    return true;
  }

  // GET /api/suites/:id/external/file?kind=block|script&ref=...
  if (segments.length === 5 && segments[4] === 'file' && req.method === 'GET') {
    const kind = (url.searchParams.get('kind') ?? '').toLowerCase();
    const ref = url.searchParams.get('ref') ?? '';
    const canonical = resolveExternalRef(kind, ref);
    if (!canonical) {
      sendJson(res, 400, { error: 'kind must be block or script and ref is required' });
      return true;
    }
    const fullPath = resolveWithin(suiteDir, canonical);
    if (!fullPath) {
      sendJson(res, 400, { error: 'Invalid ref' });
      return true;
    }
    if (!fs.existsSync(fullPath)) {
      sendJson(res, 404, { error: 'Not found', ref: canonical });
      return true;
    }
    sendJson(res, 200, { ref: canonical, content: fs.readFileSync(fullPath, 'utf-8') });
    return true;
  }

  // POST /api/suites/:id/external — create a block/script file (New button).
  if (segments.length === 4 && req.method === 'POST') {
    const body = await readJsonObject(req);
    const kind = String(body.kind ?? '').toLowerCase();
    const canonical = resolveExternalRef(kind, String(body.ref ?? ''));
    if (!canonical) {
      sendJson(res, 400, { error: 'kind must be block or script and ref is required' });
      return true;
    }
    const fullPath = resolveWithin(suiteDir, canonical);
    if (!fullPath) {
      sendJson(res, 400, { error: 'Invalid ref' });
      return true;
    }
    const existed = fs.existsSync(fullPath);
    if (!existed) {
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, initialContent(kind, canonical), 'utf-8');
    }
    sendJson(res, existed ? 200 : 201, { ref: canonical, created: !existed });
    return true;
  }

  // PUT /api/suites/:id/external/file — write a block/script file.
  if (segments.length === 5 && segments[4] === 'file' && req.method === 'PUT') {
    const body = await readJsonObject(req);
    const kind = String(body.kind ?? '').toLowerCase();
    const canonical = resolveExternalRef(kind, String(body.ref ?? ''));
    if (!canonical) {
      sendJson(res, 400, { error: 'kind must be block or script and ref is required' });
      return true;
    }
    if (typeof body.content !== 'string') {
      sendJson(res, 400, { error: 'content must be a string' });
      return true;
    }
    const fullPath = resolveWithin(suiteDir, canonical);
    if (!fullPath) {
      sendJson(res, 400, { error: 'Invalid ref' });
      return true;
    }
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, body.content, 'utf-8');
    sendJson(res, 200, { saved: true, ref: canonical });
    return true;
  }

  return false;
}

/** Empty-file payloads, matching the extension's createSuiteBlock/Script. */
function initialContent(kind: string, canonical: string): string {
  if (kind === 'block') {
    const name = path.basename(canonical).replace(/\.block\.json$/, '');
    return JSON.stringify({ id: name, name, nodes: [] }, null, 2);
  }
  return '';
}

function listFiles(dir: string, folder: string, pattern: RegExp, prefix: string): string[] {
  const target = path.join(dir, folder);
  if (!fs.existsSync(target)) return [];
  return fs.readdirSync(target)
    .filter((name) => pattern.test(name))
    .sort()
    .map((name) => prefix + name);
}

function resolveExternalRef(kind: string, ref: string): string | undefined {
  const trimmed = ref.trim();
  if (!trimmed) return undefined;
  if (kind === 'block') return normalizeBlockRef(trimmed);
  if (kind === 'script') return normalizeScriptRef(trimmed);
  return undefined;
}

/**
 * Resolve a canonical ref inside the suite directory, rejecting anything that
 * would escape it (defense in depth; refs are already sanitized).
 */
function resolveWithin(dir: string, ref: string): string | undefined {
  const base = path.resolve(dir);
  const full = path.resolve(base, ref);
  return full === base || full.startsWith(base + path.sep) ? full : undefined;
}
