/**
 * suggest-env command — scan a collection for hardcoded values and suggest (or apply)
 * environment variable replacements.
 *
 *   http-forge suggest-env --collection <ref>
 *   http-forge suggest-env --collection <ref> --apply --env dev
 *
 * All detection/apply logic lives in @http-forge/core (infrastructure/analysis/env-suggester).
 * This file is a thin CLI adapter: arg parsing + output formatting only.
 */

import {
    applyEnvSuggestionsToItems,
    createEnvAiProvider,
    createNodeContainer,
    detectEnvSuggestions,
    resolveCollectionRef,
    scanCollectionForEnvVarsWithAi,
} from '@http-forge/core';
import { createHash } from 'node:crypto';
import { outputListResult } from '../output/format';
import { displayValue } from '../output/secret-display';
import { auditCliWrite } from '../output/write-safety';

export async function handleSuggestEnv(args: string[]): Promise<void> {
  if (args[0] === '--help' || args[0] === '-h') {
    printUsage();
    return;
  }

  let collectionRef: string | undefined;
  let applyMode = false;
  let aiMode = false;
  let envName: string | undefined;
  let minOccurrences = 1;
  let workspace = process.env.HTTP_FORGE_WORKSPACE ?? process.cwd();
  let outputFormat: 'json' | 'table' = 'json';
  let expectedPreviewHash: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--collection' || arg === '-c') && i + 1 < args.length) {
      collectionRef = args[++i];
    } else if (arg === '--apply') {
      applyMode = true;
    } else if (arg === '--ai') {
      aiMode = true;
    } else if ((arg === '--env' || arg === '--environment') && i + 1 < args.length) {
      envName = args[++i];
    } else if (arg === '--min-occurrences' && i + 1 < args.length) {
      minOccurrences = parseInt(args[++i], 10) || 1;
    } else if (arg === '--workspace' && i + 1 < args.length) {
      workspace = args[++i];
    } else if (arg === '--json') {
      outputFormat = 'json';
    } else if (arg === '--preview-hash' && i + 1 < args.length) {
      expectedPreviewHash = args[++i];
    } else if (arg === '--output' && i + 1 < args.length) {
      outputFormat = args[++i] === 'table' ? 'table' : 'json';
    }
  }

  if (!collectionRef) {
    console.error('Error: --collection <ref> is required');
    printUsage();
    process.exit(2);
  }

  const container = createNodeContainer(workspace);

  try {
    const collections = container.collection.getAllCollections();
    const { collection } = resolveCollectionRef(collections, collectionRef);

    // -- Detection (delegated to @http-forge/core) -------------------------
    let suggestions;
    if (aiMode) {
      const provider = createEnvAiProvider();
      if (!provider) {
        console.error('Error: --ai requires OPENAI_API_KEY or ANTHROPIC_API_KEY to be set.');
        process.exit(1);
      }
      suggestions = await scanCollectionForEnvVarsWithAi(collection, provider, container.collection);
    } else {
      suggestions = detectEnvSuggestions(collection, minOccurrences);
    }

    const previewHash = createHash('sha256').update(JSON.stringify(suggestions.map((s) => ({
      varName: s.varName,
      value: s.value,
      reason: s.reason,
      locations: s.occurrences.map((o) => `${o.requestName} [${o.field}]`),
    })))).digest('hex');

    if (suggestions.length === 0) {
      if (outputFormat === 'json') {
        process.stdout.write(
          JSON.stringify({ suggestions: [], previewHash, message: 'No hardcoded values detected.' }, null, 2) + '\n'
        );
      } else {
        console.log('No hardcoded values detected in this collection.');
      }
      return;
    }

    // -- Dry-run output ----------------------------------------------------
    if (!applyMode) {
      if (outputFormat === 'json') {
        process.stdout.write(
          JSON.stringify(
            {
              preview: true,
              previewHash,
              suggestions: suggestions.map((s) => ({
                varName: s.varName,
                value: displayValue(s.varName, s.value, 60),
                reason: s.reason,
                occurrences: s.occurrences.length,
                locations: s.occurrences.map((o) => `${o.requestName} [${o.field}]`),
              })),
            },
            null,
            2
          ) + '\n'
        );
      } else {
        console.log(`\nSuggested environment variables for "${collection.name}" (previewHash: ${previewHash}):`);
        console.log('(run with --apply --env <name> --preview-hash <hash> to replace values in the collection)\n');
        outputListResult(
          suggestions.map((s) => ({
            varName: `{{${s.varName}}}`,
            reason: s.reason,
            occurrences: s.occurrences.length,
            value: displayValue(s.varName, s.value, 40),
          })),
          'table',
          ['varName', 'reason', 'occurrences', 'value']
        );
      }
      return;
    }

    const audit = { tool: 'suggest-env apply', target: collection.name, previewHash, expectedPreviewHash };
    if (expectedPreviewHash && expectedPreviewHash !== previewHash) {
      await auditCliWrite(workspace, audit, true);
      console.error('Error: preview hash is stale; suggestions changed since the preview. Request a new preview.');
      process.exit(3);
    }

    // -- Apply mode (delegated to @http-forge/core) ------------------------
    const targetEnv = envName ?? container.environmentConfig.getSelectedEnvironment() ?? 'dev';
    const shared = container.environmentConfig.getSharedConfig();

    if (!shared) {
      console.error('Error: could not load environment configuration');
      process.exit(1);
    }

    if (!shared.environments?.[targetEnv]) {
      const names = Object.keys(shared.environments ?? {}).join(', ');
      console.error(
        `Error: environment "${targetEnv}" not found. Available: ${names || '(none)'}.\n` +
        `Create it first: http-forge env set ${targetEnv} PLACEHOLDER value`
      );
      process.exit(1);
    }

    const counts = applyEnvSuggestionsToItems(collection.items, suggestions);
    await container.collection.saveCollection(collection);

    // Write original values to the target environment
    const envVars = shared.environments[targetEnv]!;
    envVars.variables = envVars.variables ?? {};
    for (const s of suggestions) {
      envVars.variables[s.varName] = s.value;
    }
    container.environmentConfig.saveSharedConfig(shared);
    await auditCliWrite(workspace, { ...audit, summary: `moved ${suggestions.length} value(s) into environment ${targetEnv}` });

    const applied = suggestions.map((s) => ({
      varName: s.varName,
      replacements: counts[s.varName] ?? 0,
      value: displayValue(s.varName, s.value, 60),
    }));

    if (outputFormat === 'json') {
      process.stdout.write(
        JSON.stringify(
          {
            collection: collection.name,
            environment: targetEnv,
            previewHash,
            applied,
            totalReplacements: Object.values(counts).reduce((a, b) => a + b, 0),
          },
          null,
          2
        ) + '\n'
      );
    } else {
      console.log(`\nApplied to collection "${collection.name}", environment "${targetEnv}":\n`);
      outputListResult(
        applied.map((a) => ({
          varName: `{{${a.varName}}}`,
          replacements: a.replacements,
          value: a.value,
        })),
        'table',
        ['varName', 'replacements', 'value']
      );
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      console.log(`\n${total} replacement(s) made in ${suggestions.length} variable(s).`);
    }
  } finally {
    container.dispose();
    process.exit(0);
  }
}

function printUsage(): void {
  process.stdout.write(`
Usage: http-forge env suggest --collection <ref> [options]

Alias: http-forge suggest-env (deprecated).

Scan a collection for hardcoded values and suggest environment variable replacements.
By default runs in dry-run mode (no files are modified).

Required:
  -c, --collection <ref>    Collection name, slug, or id

Options:
  --apply                   Replace hardcoded values in the collection and write
                            original values to the target environment
  --preview-hash <hash>     Apply only if suggestions still match the preview
  --env, --environment <name> Target environment for --apply (default: active env)
  --ai                      Use AI for detection instead of heuristic rules
                            Requires OPENAI_API_KEY or ANTHROPIC_API_KEY in env
                            Override model: OPENAI_MODEL or ANTHROPIC_MODEL
  --min-occurrences <n>     Only suggest values in at least N request locations (default: 1)
                            (ignored when --ai is set; AI determines relevance)
  --workspace <path>        Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  --format json|table       Output format (default: json)
  --json                    Short for --format json
  -h, --help                Show this help

Examples:
  # Dry-run: see what would be replaced (heuristic rules)
  http-forge env suggest --collection my-api --format table

  # Dry-run: AI-powered detection
  OPENAI_API_KEY=sk-... http-forge env suggest --collection my-api --ai --format table

  # Apply: replace in collection, write originals to "staging" env
  http-forge env suggest --collection my-api --apply --env staging

  # Apply with AI detection
  http-forge env suggest --collection my-api --ai --apply --env staging

  # Only suggest values appearing in 3+ request locations
  http-forge env suggest --collection my-api --min-occurrences 3 --format table

`);
}
