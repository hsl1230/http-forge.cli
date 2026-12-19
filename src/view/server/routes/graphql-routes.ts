import { GraphQLSchemaService, type ServiceContainer } from '@http-forge/core';
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface GraphQLRouteContext {
  container: ServiceContainer;
  selectedEnvironment: string | undefined;
  sendJson: (res: ServerResponse, status: number, body: unknown) => void;
  readJsonObject: (req: IncomingMessage) => Promise<Record<string, unknown>>;
}

/**
 * Lazily created so the GraphQL schema service (and its per-process schema
 * cache) is shared by every introspection request from the viewer.
 */
let schemaService: GraphQLSchemaService | undefined;

/**
 * Resolve `{{variable}}` placeholders the same way the extension's GraphQL
 * handler does: try the selected environment, then fall back to any other
 * environment that contains the variable (stale selection guard).
 */
function resolveWithFallback(
  container: ServiceContainer,
  input: string,
  environment: string | undefined,
): string {
  const resolver = container.environmentConfig;
  if (!resolver?.resolveVariables) return input;
  const resolved = resolver.resolveVariables(input, environment);
  if (resolved !== input) return resolved;
  for (const name of resolver.getEnvironmentNames?.() || []) {
    const candidate = resolver.resolveVariables(input, name);
    if (candidate !== input) return candidate;
  }
  return resolved;
}

export async function handleGraphQLRoutes(
  ctx: GraphQLRouteContext,
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
): Promise<boolean> {
  if (pathname !== '/api/graphql/schema' || req.method !== 'POST') return false;

  const body = await ctx.readJsonObject(req);
  const endpointUrl = typeof body.url === 'string' ? body.url.trim() : '';
  if (!endpointUrl) {
    ctx.sendJson(res, 400, { error: 'No endpoint URL provided. Enter a GraphQL endpoint URL first.' });
    return true;
  }

  const environment = typeof body.environment === 'string' && body.environment
    ? body.environment
    : ctx.selectedEnvironment;
  const resolvedUrl = resolveWithFallback(ctx.container, endpointUrl, environment);
  const rawHeaders = body.headers && typeof body.headers === 'object' && !Array.isArray(body.headers)
    ? body.headers as Record<string, unknown>
    : {};
  const resolvedHeaders: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawHeaders)) {
    resolvedHeaders[key] = resolveWithFallback(ctx.container, String(value ?? ''), environment);
  }

  try {
    const service = schemaService ?? (schemaService = new GraphQLSchemaService(ctx.container.httpClient));
    const schema = await service.fetchSchema(resolvedUrl, resolvedHeaders);
    ctx.sendJson(res, 200, {
      schema: service.schemaToSerializable(schema),
      endpointUrl,
      resolvedEndpointUrl: resolvedUrl,
      typeCount: schema.types.size,
      hasQuery: Boolean(schema.queryType),
      hasMutation: Boolean(schema.mutationType),
      hasSubscription: Boolean(schema.subscriptionType),
    });
  } catch (error) {
    ctx.sendJson(res, 502, {
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return true;
}
