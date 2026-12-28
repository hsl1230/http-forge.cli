import type {
  BodySchemaDefinition,
  CollectionRequest,
  KeyValueEntry,
  PathParamEntry,
  ResponseSchemaDefinition,
  RequestBody,
  RequestScripts,
  RequestSettings,
  SocketIoConfig,
  SocketIoEventListener,
  WebSocketBinaryEncoding,
  WebSocketConnectionSettings,
  WebSocketMessageDraft,
  WebSocketMessageFormat,
  WebSocketRequestConfig,
  WebSocketRunFrame,
} from '@http-forge/core';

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
    requestType: request.requestType === 'websocket' ? 'websocket' : 'http',
    ...(request.websocket ? { websocket: request.websocket } : {}),
    auth: request.auth ?? { type: 'inherit' as const },
    // Keep disabled entries and their OpenAPI metadata: the editor shows every
    // possible parameter/header so users can toggle and edit definitions.
    headers: toKeyValueEntries(request.headers) ?? [],
    query: toKeyValueEntries(request.query) ?? [],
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
          // Preserve structured content (form fields, GraphQL query/variables)
          // so the editor can round-trip it; raw bodies stay strings.
          content: body.content ?? (body.type === 'raw' ? '' : null),
        }
      : null,
    ...(request.bodySchema ? { bodySchema: request.bodySchema } : {}),
    ...(request.responseSchema ? { responseSchema: request.responseSchema } : {}),
  };
}

/**
 * Normalize a body/response schema update for persistence.
 *
 * Returns `null` to clear, `undefined` to leave unchanged, or the schema object.
 */
export function normalizeSchemaForSave<T extends BodySchemaDefinition | ResponseSchemaDefinition>(
  value: unknown,
): T | null | undefined {
  if (value === null) return null;
  if (!isPlainObject(value)) return undefined;
  return value as T;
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

/** OpenAPI parameter metadata shared by query/header/path definitions. */
type ParamMetadata = {
  type?: KeyValueEntry['type'];
  required?: boolean;
  description?: string;
  format?: string;
  enum?: string[];
  deprecated?: boolean;
  pattern?: string;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: boolean;
  exclusiveMaximum?: boolean;
  multipleOf?: number;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  nullable?: boolean;
  oneOf?: Array<Record<string, any>>;
};

/** Copy only the supported OpenAPI parameter metadata fields from a record. */
function readParamMetadata(record: Record<string, unknown>): ParamMetadata {
  const meta: ParamMetadata = {};
  // Preserve legacy/non-OpenAPI type labels (e.g. "text") so a save does not
  // silently drop them; the editor lets the user replace them with a known type.
  if (typeof record.type === 'string' && record.type.trim()) {
    meta.type = record.type.trim() as KeyValueEntry['type'];
  }
  if (record.required === true) meta.required = true;
  if (typeof record.description === 'string' && record.description.trim()) meta.description = record.description;
  if (typeof record.format === 'string' && record.format.trim()) meta.format = record.format.trim();
  if (record.deprecated === true) meta.deprecated = true;
  if (typeof record.pattern === 'string' && record.pattern.trim()) meta.pattern = record.pattern.trim();
  for (const field of ['minLength', 'maxLength', 'minimum', 'maximum', 'multipleOf', 'minItems', 'maxItems'] as const) {
    const value = record[field];
    if (typeof value === 'number' && Number.isFinite(value)) meta[field] = value;
  }
  if (record.exclusiveMinimum === true) meta.exclusiveMinimum = true;
  if (record.exclusiveMaximum === true) meta.exclusiveMaximum = true;
  if (Array.isArray(record.enum)) {
    const values = [...new Set(record.enum.map((entry) => String(entry).trim()).filter(Boolean))];
    if (values.length > 0) meta.enum = values;
  }
  if (record.uniqueItems === true) meta.uniqueItems = true;
  if (record.nullable === true) meta.nullable = true;
  if (Array.isArray(record.oneOf)) {
    const variants = record.oneOf.filter(isPlainObject);
    if (variants.length > 0) meta.oneOf = variants;
  }
  return meta;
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
      ...readParamMetadata(record),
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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const WEBSOCKET_FORMATS: readonly WebSocketMessageFormat[] = ['text', 'json', 'xml', 'html', 'binary'];

function toWebSocketMessage(value: unknown, index: number): WebSocketMessageDraft[] {
  if (!isPlainObject(value)) return [];
  const type = value.type === 'binary' ? 'binary' : 'text';
  const format = WEBSOCKET_FORMATS.includes(value.format as WebSocketMessageFormat)
    ? value.format as WebSocketMessageFormat
    : (type === 'binary' ? 'binary' : 'text');
  const message: WebSocketMessageDraft = {
    id: typeof value.id === 'string' && value.id.trim() ? value.id : `draft-${index + 1}`,
    type,
    format,
    data: typeof value.data === 'string' ? value.data : '',
    enabled: value.enabled !== false,
  };
  if (typeof value.name === 'string' && value.name.trim()) message.name = value.name;
  if (type === 'binary') {
    message.encoding = value.encoding === 'hex' ? 'hex' : 'base64';
  }
  if (typeof value.event === 'string' && value.event.trim()) message.event = value.event.trim();
  if (Array.isArray(value.args)) message.args = value.args.map((entry) => String(entry ?? ''));
  if (value.ack === true) message.ack = true;
  return [message];
}

function toWebSocketSettings(value: unknown): WebSocketConnectionSettings | undefined {
  if (!isPlainObject(value)) return undefined;
  const settings: WebSocketConnectionSettings = {};
  for (const key of ['handshakeTimeout', 'responseTimeout', 'reconnectionAttempts', 'reconnectionInterval', 'maxMessageSizeMb'] as const) {
    const entry = value[key];
    if (typeof entry === 'number' && Number.isFinite(entry) && entry >= 0) settings[key] = entry;
  }
  return Object.keys(settings).length > 0 ? settings : undefined;
}

function toSocketIoListener(value: unknown, index: number): SocketIoEventListener[] {
  if (!isPlainObject(value)) return [];
  const name = typeof value.name === 'string' ? value.name.trim() : '';
  if (!name) return [];
  return [{
    id: typeof value.id === 'string' && value.id.trim() ? value.id : `listener-${index + 1}`,
    name,
    ...(typeof value.description === 'string' && value.description ? { description: value.description } : {}),
    enabled: value.enabled !== false,
  }];
}

function toSocketIoConfig(value: unknown): SocketIoConfig | undefined {
  if (!isPlainObject(value)) return undefined;
  const config: SocketIoConfig = {};
  for (const key of ['clientVersion', 'handshakePath', 'namespace', 'auth'] as const) {
    if (typeof value[key] === 'string') config[key] = value[key] as string;
  }
  if (Array.isArray(value.transports)) {
    const transports = value.transports.filter(
      (entry): entry is 'websocket' | 'polling' => entry === 'websocket' || entry === 'polling',
    );
    if (transports.length > 0) config.transports = transports;
  }
  if (Array.isArray(value.listeners)) {
    config.listeners = value.listeners.flatMap(toSocketIoListener);
  }
  return Object.keys(config).length > 0 ? config : undefined;
}

/**
 * Normalize a persisted WebSocket transcript frame.
 *
 * Frames are read-only history (`frameHistory`), so invalid entries are dropped
 * instead of failing the save; every retained field matches the core type.
 */
function toWebSocketFrame(value: unknown): WebSocketRunFrame[] {
  if (!isPlainObject(value)) return [];
  const type = value.type === 'binary' ? 'binary' : 'text';
  const frame: WebSocketRunFrame = {
    direction: value.direction === 'in' ? 'in' : (value.direction === 'out' ? 'out' : 'system'),
    type,
    data: typeof value.data === 'string' ? value.data : '',
    size: typeof value.size === 'number' && Number.isFinite(value.size) ? value.size : 0,
    time: typeof value.time === 'number' && Number.isFinite(value.time) ? value.time : 0,
  };
  if (type === 'binary' && (value.encoding === 'base64' || value.encoding === 'hex')) {
    frame.encoding = value.encoding;
  }
  if (typeof value.event === 'string') frame.event = value.event;
  if (Array.isArray(value.args)) frame.args = value.args.map((entry) => String(entry ?? ''));
  if (value.ack === true) frame.ack = true;
  return [frame];
}

/**
 * Normalize a WebSocket request configuration sent by the runner editor.
 *
 * Mirrors the extension's `normalizeConfig`: unknown protocols fall back to a
 * raw WebSocket, message drafts are validated, and only finite numeric
 * connection settings are kept. `frameHistory` is passed through unchanged so
 * saving the editor never discards frames persisted by earlier runs.
 */
export function toWebSocketConfig(value: unknown): WebSocketRequestConfig | undefined {
  if (!isPlainObject(value)) return undefined;
  const config: WebSocketRequestConfig = {
    protocol: value.protocol === 'socketio' ? 'socketio' : 'websocket',
  };
  if (Array.isArray(value.subprotocols)) {
    const subprotocols = value.subprotocols
      .filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '')
      .map((entry) => entry.trim());
    if (subprotocols.length > 0) config.subprotocols = subprotocols;
  }
  if (Array.isArray(value.messages)) {
    config.messages = value.messages.flatMap(toWebSocketMessage);
  }
  const settings = toWebSocketSettings(value.settings);
  if (settings) config.settings = settings;
  const socketio = toSocketIoConfig(value.socketio);
  if (socketio) config.socketio = socketio;
  if (Array.isArray(value.frameHistory)) {
    config.frameHistory = value.frameHistory.flatMap(toWebSocketFrame);
  }
  return config;
}

/**
 * Path params are stored as either a plain string or a rich
 * `PathParamEntry` ({ value, type, description, ... }). Preserve the rich
 * shape so the editor can show and edit OpenAPI metadata.
 */
export function toParamRecord(value: unknown): Record<string, string | PathParamEntry> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, string | PathParamEntry> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (entry && typeof entry === 'object' && !Array.isArray(entry) && 'value' in entry) {
      const record = entry as Record<string, unknown>;
      out[key] = {
        value: String(record.value ?? ''),
        ...readParamMetadata(record),
      } as PathParamEntry;
    } else {
      out[key] = String(entry ?? '');
    }
  }
  return out;
}
