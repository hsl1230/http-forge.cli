import type { CollectionRequest, KeyValueEntry, RequestBody, RequestScripts, RequestSettings } from '@http-forge/core';

export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;

/** Minimal request summary shape shared by the collection and suite editors. */
export interface RequestDetailSummary {
  id: string;
  name: string;
  method: string;
  url: string;
  folderPath?: string;
}

/**
 * Project a collection/suite request into the detail shape consumed by the
 * runner request editor. Shared so `/api/request` and the suite-request routes
 * cannot drift apart.
 */
export function toRequestDetail(summary: RequestDetailSummary, request: CollectionRequest) {
  const body = request.body;
  return {
    ...summary,
    auth: request.auth ?? { type: 'inherit' as const },
    headers: (request.headers ?? [])
      .filter((header) => header.enabled !== false)
      .map(({ key, value }) => ({ key, value })),
    query: (request.query ?? [])
      .filter((entry) => entry.enabled !== false)
      .map(({ key, value }) => ({ key, value })),
    params: toParamRecord(request.params),
    scripts: {
      preRequest: request.scripts?.preRequest ?? '',
      postResponse: request.scripts?.postResponse ?? '',
    },
    settings: request.settings ?? {},
    body: body
      ? {
          type: body.type,
          format: body.format,
          // A null/undefined content means "no content", not the JSON string `""`.
          content: typeof body.content === 'string'
            ? body.content
            : (body.content == null ? '' : JSON.stringify(body.content, null, 2)),
        }
      : null,
  };
}

export function toScripts(value: unknown): RequestScripts | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const scripts: RequestScripts = {};
  if (typeof record.preRequest === 'string') scripts.preRequest = record.preRequest;
  if (typeof record.postResponse === 'string') scripts.postResponse = record.postResponse;
  return Object.keys(scripts).length > 0 ? scripts : undefined;
}

export function toSettings(value: unknown): RequestSettings | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const input = value as Record<string, unknown>;
  const settings: RequestSettings = {};
  for (const key of ['followRedirects', 'followOriginalMethod', 'followAuthHeader', 'strictSSL', 'decompress', 'includeCookies'] as const) {
    if (typeof input[key] === 'boolean') settings[key] = input[key];
  }
  for (const key of ['timeout', 'maxRedirects'] as const) {
    if (typeof input[key] === 'number' && Number.isFinite(input[key]) && input[key] > 0) settings[key] = input[key];
  }
  return Object.keys(settings).length > 0 ? settings : undefined;
}

export function toKeyValueEntries(value: unknown): KeyValueEntry[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
    const record = entry as Record<string, unknown>;
    if (typeof record.key !== 'string' || !record.key.trim()) return [];
    return [{
      key: record.key,
      value: String(record.value ?? ''),
      enabled: record.enabled !== false,
    }];
  });
}

export function toRequestBody(value: unknown): RequestBody | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  if (typeof record.type !== 'string') return undefined;
  return {
    type: record.type as RequestBody['type'],
    ...(typeof record.format === 'string' ? { format: record.format as RequestBody['format'] } : {}),
    content: record.content ?? null,
  };
}

/**
 * Normalize a body update for persistence.
 *
 * Returns `null` to clear a stored body, `undefined` to keep it unchanged, or
 * the body to save. A GET request never keeps an empty body: the extension
 * saves `body: null` in that case, whereas a runner save would otherwise leave
 * a `{ "type": "raw", "format": "json" }` body and an empty `body.json` behind.
 */
export function normalizeBodyForSave(
  value: unknown,
  effectiveMethod: string | undefined
): RequestBody | null | undefined {
  if (value === null) return null;
  const body = toRequestBody(value);
  if (!body) return undefined;
  if (String(effectiveMethod || '').toUpperCase() === 'GET' && isEmptyBody(body)) {
    return null;
  }
  return body;
}

/** True when a body carries no content worth persisting. */
function isEmptyBody(body: RequestBody): boolean {
  switch (body.type) {
    case 'none':
      return true;
    case 'raw':
      return body.content === null
        || body.content === undefined
        || (typeof body.content === 'string' && body.content.trim() === '');
    case 'form-data':
    case 'x-www-form-urlencoded':
      return !Array.isArray(body.content) || body.content.length === 0;
    case 'binary':
      return !body.content;
    case 'graphql': {
      const content = body.content as { query?: unknown; variables?: unknown } | null | undefined;
      if (!content || typeof content !== 'object') return true;
      return String(content.query ?? '').trim() === ''
        && String(content.variables ?? '').trim() === '';
    }
    default:
      return false;
  }
}

export function toStringRecord(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (key.trim()) out[key] = String(entry ?? '');
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function toUnknownRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return Object.keys(value as Record<string, unknown>).length > 0
    ? value as Record<string, unknown>
    : undefined;
}

/**
 * Path params are stored as either a plain string or a rich
 * `PathParamEntry` ({ value, type, description, ... }). The viewer edits the
 * value, so normalize both shapes to a string instead of leaking objects into
 * the UI as "[object Object]".
 */

export function toParamRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (entry && typeof entry === 'object' && !Array.isArray(entry) && 'value' in entry) {
      out[key] = String((entry as Record<string, unknown>).value ?? '');
    } else {
      out[key] = String(entry ?? '');
    }
  }
  return out;
}
