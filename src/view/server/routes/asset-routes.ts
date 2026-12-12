import type { IncomingMessage, ServerResponse } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { createGzip } from 'node:zlib';

/**
 * Serves the vendored Monaco build.
 *
 * The viewer previously pulled Monaco from jsdelivr. Serving it locally removes
 * the network dependency, so the workbench works offline and page load no longer
 * waits on a CDN. Assets are copied at build time by `scripts/copy-monaco.js`
 * into `dist/view/monaco/vs`, which keeps the published package self-contained
 * without resolving anything from a runtime dependency tree.
 */

const MONACO_ROUTE_PREFIX = '/monaco/vs/';

/** Extensions the Monaco build ships, mapped to their content types. */
const CONTENT_TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.map': 'application/json; charset=utf-8',
  '.nls.js': 'text/javascript; charset=utf-8',
};

/** Below this size gzip costs more CPU than it saves on the wire. */
const COMPRESS_MIN_BYTES = 1024;

function contentTypeFor(filePath: string): string {
  const lower = filePath.toLowerCase();
  // `.nls.js` must be checked before `.js` so localized bundles keep their type.
  if (lower.endsWith('.nls.js')) return CONTENT_TYPES['.js'];
  const declared = CONTENT_TYPES[path.extname(lower)];
  return declared ?? 'application/octet-stream';
}

/**
 * Resolve a request path to a file inside the Monaco asset root.
 *
 * Returns null when the path escapes the root or is not a file. `distinct`
 * resolution via `path.relative` blocks `..` traversal and absolute paths, so a
 * crafted URL cannot read outside the vendored build.
 */
function resolveAsset(root: string, relativePath: string): string | null {
  const decoded = decodeURIComponent(relativePath);
  if (!decoded || decoded.includes('\0')) return null;
  const absolute = path.resolve(root, decoded);
  const relative = path.relative(root, absolute);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return absolute;
}

export interface AssetRouteContext {
  /** Directory holding the copied `vs/` tree, resolved by the server. */
  monacoRoot: string | null;
}

/**
 * Handle `GET /monaco/vs/*`. Returns true when the request was handled.
 *
 * A null `monacoRoot` means the build ran without `monaco-editor` installed; the
 * route then reports 404 so the client falls back to the CDN loader instead of
 * failing outright.
 */
export async function handleAssetRoutes(
  ctx: AssetRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
): Promise<boolean> {
  if (!pathname.startsWith(MONACO_ROUTE_PREFIX)) return false;

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: `Method ${req.method} not allowed` }));
    return true;
  }

  if (!ctx.monacoRoot) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Monaco assets were not bundled with this build' }));
    return true;
  }

  const relative = pathname.slice(MONACO_ROUTE_PREFIX.length);
  const filePath = resolveAsset(ctx.monacoRoot, relative);
  if (!filePath) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Invalid asset path' }));
    return true;
  }

  let info;
  try {
    info = await stat(filePath);
  } catch {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: `Not found: ${pathname}` }));
    return true;
  }
  if (!info.isFile()) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: `Not found: ${pathname}` }));
    return true;
  }

  // Build-time assets never change between releases, so the browser may cache
  // them indefinitely. The version suffix in the loader URL is the cache key.
  const headers: Record<string, string | number> = {
    'Content-Type': contentTypeFor(filePath),
    'Last-Modified': info.mtime.toUTCString(),
    'Cache-Control': 'public, max-age=31536000, immutable',
  };

  const acceptsGzip = String(req.headers['accept-encoding'] ?? '').includes('gzip');
  const compress = acceptsGzip && info.size >= COMPRESS_MIN_BYTES;
  if (compress) {
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
  } else {
    headers['Content-Length'] = info.size;
  }

  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }

  const stream = createReadStream(filePath);
  if (compress) {
    const gzip = createGzip();
    stream.on('error', () => { res.destroy(); });
    gzip.on('error', () => { res.destroy(); });
    stream.pipe(gzip).pipe(res);
  } else {
    stream.on('error', () => { res.destroy(); });
    stream.pipe(res);
  }
  return true;
}
