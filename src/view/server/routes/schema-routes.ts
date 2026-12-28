import type {
  BodySchemaDefinition,
  CollectionRequest,
  KeyValueEntry,
  ResponseSchemaDefinition,
  ServiceContainer,
} from '@http-forge/core';
import {
  ExampleGenerator,
  SchemaInferenceService,
  SchemaInferrer,
  ServiceIdentifiers,
} from '@http-forge/core';
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface SchemaRouteContext {
  container: ServiceContainer;
  selectedEnvironment: string | undefined;
  sendJson: (res: ServerResponse, status: number, body: unknown) => void;
  readJsonObject: (req: IncomingMessage) => Promise<Record<string, unknown>>;
}

type ValidationError = { message: string; path?: string };

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Locate the request addressed by the editor (collection request only). */
async function loadRequest(
  container: ServiceContainer,
  body: Record<string, unknown>,
): Promise<{ collectionId: string; requestId: string; request: CollectionRequest | undefined } | undefined> {
  const collectionId = text(body.collectionId);
  const requestId = text(body.requestId);
  if (!collectionId || !requestId) return undefined;
  const request = container.collection.findRequest(collectionId, requestId) as CollectionRequest | undefined;
  return { collectionId, requestId, request };
}

/** Resolve the saved request body `{ type, format, content }` shape. */
function bodyFromMessage(body: unknown): {
  type?: string;
  format?: string;
  content?: any;
} {
  if (!isRecord(body) || typeof body.type !== 'string') return {};
  return {
    type: body.type,
    format: typeof body.format === 'string' ? body.format : undefined,
    content: body.content,
  };
}

/** Mirrors the extension's placeholder replacement for JSON inference/validation. */
function resolveVariablePlaceholders(content: string): string {
  return content
    .replace(/:\s*\{\{[^}]*\}\}/g, ': "placeholder"')
    .replace(/\{\{[^}]*\}\}/g, 'placeholder');
}

function validateAgainstSchema(value: any, schema: any): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!schema) return errors;

  if (schema.type) {
    const actualType = Array.isArray(value) ? 'array' : typeof value;
    const expectedType = schema.type;
    if (expectedType === 'integer') {
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        errors.push({ message: `Expected integer, got ${actualType}` });
      }
    } else if (expectedType === 'number') {
      if (typeof value !== 'number') {
        errors.push({ message: `Expected number, got ${actualType}` });
      }
    } else if (actualType !== expectedType) {
      errors.push({ message: `Expected ${expectedType}, got ${actualType}` });
    }
  }

  if (schema.type === 'object' && schema.required && typeof value === 'object' && value !== null) {
    for (const field of schema.required) {
      if (!(field in value)) {
        errors.push({ message: `Missing required field: ${field}`, path: field });
      }
    }
  }

  if (schema.enum && !schema.enum.includes(value)) {
    errors.push({ message: `Value must be one of: ${schema.enum.join(', ')}` });
  }

  if (schema.type === 'object' && schema.properties && typeof value === 'object' && value !== null) {
    for (const [propName, propSchema] of Object.entries(schema.properties)) {
      if (propName in value) {
        for (const err of validateAgainstSchema(value[propName], propSchema)) {
          errors.push({
            message: err.message,
            path: err.path ? `${propName}.${err.path}` : propName,
          });
        }
      }
    }
  }

  if (schema.type === 'array' && schema.items && Array.isArray(value)) {
    value.forEach((item: any, index: number) => {
      for (const err of validateAgainstSchema(item, schema.items)) {
        errors.push({
          message: err.message,
          path: err.path ? `[${index}].${err.path}` : `[${index}]`,
        });
      }
    });
  }

  return errors;
}

/**
 * Schema endpoints backing the CLI request editor's Body Schema and Response
 * Schema tabs. They mirror the extension's `schema-handler` commands.
 */
export async function handleSchemaRoutes(
  ctx: SchemaRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  _segments: string[],
): Promise<boolean> {
  const { container, sendJson: reply, readJsonObject: readJson, selectedEnvironment } = ctx;

  if (pathname === '/api/schema/infer-body' && req.method === 'POST') {
    try {
      const body = await readJson(req);
      const loaded = await loadRequest(container, body);
      if (!loaded) {
        reply(res, 400, { error: 'collectionId and requestId are required' });
        return true;
      }
      const request = loaded.request;
      const live = bodyFromMessage(body.body);
      const source = live.type ? live : bodyFromMessage(request?.body);
      let bodyContent = source.content;
      const bodyType = source.type;
      const bodyFormat = source.format;
      const formDataEntries: KeyValueEntry[] | undefined =
        bodyType === 'form-data' || bodyType === 'x-www-form-urlencoded'
          ? (Array.isArray(bodyContent) ? bodyContent as KeyValueEntry[] : [])
          : undefined;

      if (!bodyContent && bodyType !== 'form-data' && bodyType !== 'x-www-form-urlencoded') {
        reply(res, 200, { command: 'bodySchemaInferred', schema: null });
        return true;
      }
      if (bodyType === 'raw' && bodyFormat === 'json' && typeof bodyContent === 'string') {
        bodyContent = resolveVariablePlaceholders(bodyContent);
      }
      const service = container.resolve<SchemaInferenceService>(ServiceIdentifiers.SchemaInferenceService);
      const schema = await service.inferBodySchema(
        bodyContent,
        bodyType,
        bodyFormat,
        formDataEntries,
        request?.bodySchema,
      );
      reply(res, 200, { command: 'bodySchemaInferred', schema: schema ?? null });
      return true;
    } catch (error: any) {
      reply(res, 200, { command: 'bodySchemaInferred', schema: null, error: error?.message });
      return true;
    }
  }

  if (pathname === '/api/schema/infer-response' && req.method === 'POST') {
    try {
      const body = await readJson(req);
      const loaded = await loadRequest(container, body);
      if (!loaded) {
        reply(res, 400, { error: 'collectionId and requestId are required' });
        return true;
      }
      const service = container.resolve<SchemaInferenceService>(ServiceIdentifiers.SchemaInferenceService);
      const schema = await service.infer(
        loaded.collectionId,
        loaded.requestId,
        loaded.request?.responseSchema,
        {
          environment: selectedEnvironment,
          postResponseScript: loaded.request?.scripts?.postResponse,
        },
      );
      reply(res, 200, { command: 'responseSchemaInferred', schema });
      return true;
    } catch (error: any) {
      reply(res, 200, { command: 'responseSchemaInferred', schema: null, error: error?.message });
      return true;
    }
  }

  if (pathname === '/api/schema/validate-body' && req.method === 'POST') {
    try {
      const body = await readJson(req);
      const loaded = await loadRequest(container, body);
      if (!loaded) {
        reply(res, 400, { error: 'collectionId and requestId are required' });
        return true;
      }
      const request = loaded.request;
      if (!request?.bodySchema?.schema) {
        reply(res, 200, {
          command: 'bodyValidationResult',
          valid: false,
          errors: [{ message: 'No body schema defined' }],
        });
        return true;
      }
      const source = bodyFromMessage(isRecord(body.body) && typeof body.body.type === 'string' ? body.body : request.body);
      if (!(source.type === 'raw' && source.format === 'json')) {
        reply(res, 200, {
          command: 'bodyValidationResult',
          valid: false,
          errors: [{ message: 'Cannot validate non-JSON body' }],
        });
        return true;
      }
      let parsedBody: any;
      try {
        const content = typeof source.content === 'string'
          ? resolveVariablePlaceholders(source.content)
          : source.content;
        parsedBody = typeof content === 'string' ? JSON.parse(content) : content;
      } catch {
        reply(res, 200, {
          command: 'bodyValidationResult',
          valid: false,
          errors: [{ message: 'Body is not valid JSON (even after resolving variables)' }],
        });
        return true;
      }
      const errors = validateAgainstSchema(parsedBody, request.bodySchema.schema);
      reply(res, 200, { command: 'bodyValidationResult', valid: errors.length === 0, errors });
      return true;
    } catch (error: any) {
      reply(res, 200, {
        command: 'bodyValidationResult',
        valid: false,
        errors: [{ message: error?.message }],
      });
      return true;
    }
  }

  if (pathname === '/api/schema/capture-response' && req.method === 'POST') {
    try {
      const body = await readJson(req);
      const loaded = await loadRequest(container, body);
      if (!loaded) {
        reply(res, 400, { error: 'collectionId and requestId are required' });
        return true;
      }
      const response = isRecord(body.response) ? body.response : undefined;
      const statusCode = response && response.statusCode !== undefined && response.statusCode !== null
        ? String(response.statusCode)
        : '';
      if (!response || !statusCode) {
        reply(res, 200, { command: 'responseSchemaInferred', schema: null });
        return true;
      }
      const existing = loaded.request?.responseSchema || { responses: {} };
      let bodyParsed: any;
      if (response.body) {
        try {
          bodyParsed = typeof response.body === 'string' ? JSON.parse(response.body) : response.body;
        } catch {
          bodyParsed = undefined;
        }
      }
      const inferrer = container.resolve<SchemaInferrer>(ServiceIdentifiers.SchemaInferrer);
      const inferredSchema = bodyParsed ? inferrer.inferFromValue(bodyParsed) : { type: 'string' as const };
      let contentType = 'application/json';
      if (isRecord(response.headers)) {
        const entry = Object.entries(response.headers)
          .find(([key]) => key.toLowerCase() === 'content-type');
        if (entry) contentType = String(entry[1]).split(';')[0].trim();
      }
      const updatedSchema: ResponseSchemaDefinition = {
        ...existing,
        responses: {
          ...existing.responses,
          [statusCode]: {
            ...(existing.responses[statusCode] || {}),
            contentType,
            schema: inferredSchema,
          },
        },
      };
      reply(res, 200, { command: 'responseSchemaInferred', schema: updatedSchema });
      return true;
    } catch (error: any) {
      reply(res, 200, { command: 'responseSchemaInferred', schema: null, error: error?.message });
      return true;
    }
  }

  if (pathname === '/api/schema/generate-example' && req.method === 'POST') {
    try {
      const body = await readJson(req);
      const loaded = await loadRequest(container, body);
      const kind = body.kind === 'response' ? 'response' : 'body';
      const exampleGenerator = new ExampleGenerator();
      let example: unknown;
      if (kind === 'body') {
        const bodySchema = (isRecord(body.bodySchema) ? body.bodySchema : loaded?.request?.bodySchema) as
          | BodySchemaDefinition
          | undefined;
        if (!bodySchema?.schema) {
          reply(res, 200, { command: 'exampleBodyGenerated', example: null });
          return true;
        }
        example = exampleGenerator.generate(bodySchema.schema, { components: bodySchema.components });
      } else {
        const responseSchema = (isRecord(body.responseSchema) ? body.responseSchema : loaded?.request?.responseSchema) as
          | ResponseSchemaDefinition
          | undefined;
        if (!responseSchema?.responses) {
          reply(res, 200, { command: 'exampleBodyGenerated', example: null });
          return true;
        }
        const statusCodes = Object.keys(responseSchema.responses);
        let targetCode = typeof body.statusCode === 'string' ? body.statusCode : '';
        if (!targetCode || !statusCodes.includes(targetCode)) {
          targetCode = statusCodes.includes('200') ? '200' : statusCodes[0];
        }
        const responseDef = targetCode ? responseSchema.responses[targetCode] : undefined;
        if (!responseDef?.schema) {
          reply(res, 200, { command: 'exampleBodyGenerated', example: null });
          return true;
        }
        example = exampleGenerator.generate(responseDef.schema, { components: responseSchema.components });
      }
      reply(res, 200, {
        command: 'exampleBodyGenerated',
        example: example !== undefined ? JSON.stringify(example, null, 2) : null,
      });
      return true;
    } catch (error: any) {
      reply(res, 200, { command: 'exampleBodyGenerated', example: null, error: error?.message });
      return true;
    }
  }

  return false;
}
