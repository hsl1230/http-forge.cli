import type { ServiceContainer } from '@http-forge/core';

/**
 * Live completion scope data for the viewer's template editors.
 *
 * Mirrors the state the extension passes to its template-completion providers:
 * resolved environment, collection, global and session values. The variables
 * array stays additive for existing consumers that only read variable names.
 */
export interface CompletionContextState {
  variables: string[];
  resolvedEnvironment: { name: string; variables: Record<string, string> } | null;
  collectionVariables: Record<string, string>;
  globalVariables: Record<string, string>;
  sessionVariables: Record<string, string>;
}

export function buildCompletionContextState(
  container: ServiceContainer,
  collection: { id: string; variables?: Record<string, string> } | undefined,
  selectedEnvironment: string | undefined,
  sessionVariables: Record<string, string>,
  existingKeys: Iterable<string>,
): CompletionContextState {
  const resolved = selectedEnvironment
    ? container.environmentConfig.getResolvedEnvironment(selectedEnvironment)
    : null;
  const resolvedEnvironment = resolved
    ? {
        name: resolved.name || selectedEnvironment || '',
        variables: resolved.variables || {},
      }
    : null;
  const collectionVariables = collection
    ? (container.collection.getCollectionVariables(collection.id) || collection.variables || {})
    : {};
  const globalVariables = container.environmentConfig.getGlobalVariables()
    || container.environmentConfig.getSharedConfig?.()?.globalVariables
    || {};
  const session = sessionVariables || {};

  const keys = new Set<string>(existingKeys);
  for (const scope of [resolvedEnvironment?.variables, collectionVariables, globalVariables, session]) {
    if (!scope) continue;
    for (const key of Object.keys(scope)) keys.add(key);
  }

  return {
    variables: Array.from(keys),
    resolvedEnvironment,
    collectionVariables,
    globalVariables,
    sessionVariables: { ...session },
  };
}
