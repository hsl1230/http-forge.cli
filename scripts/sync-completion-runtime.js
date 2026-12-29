#!/usr/bin/env node
/**
 * Regenerate `src/view/common/extension-completion.ts` from the extension's
 * completion modules.
 *
 * The CLI ships a self-contained bundle, so this script is a development-time
 * sync helper (not part of `npm run build`). It mechanically imports the same
 * script/template/GraphQL completion implementation the extension uses and
 * writes it as a string constant consumed by the viewer's inline browser
 * scripts. That keeps the catalogues and completion algorithms byte-for-byte
 * aligned without maintaining a second copy by hand.
 *
 * Usage: node scripts/sync-completion-runtime.js
 */

'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '..', '..');
const extensionRoot = path.join(repoRoot, 'http-forge');
const cliRoot = path.join(repoRoot, 'http-forge.cli');
const resources = path.join(extensionRoot, 'resources');
// Use a stable scratch directory so generated module-path comments (emitted by
// esbuild for unminified bundles) do not churn on every regeneration.
const tempDir = path.join(os.tmpdir(), 'http-forge-cli-completion-sync');
fs.rmSync(tempDir, { recursive: true, force: true });
fs.mkdirSync(tempDir, { recursive: true });

function fail(message) {
  throw new Error(message);
}

function resolveEsbuild() {
  const candidates = [
    path.join(extensionRoot, 'node_modules', 'esbuild'),
    path.join(cliRoot, 'node_modules', 'esbuild'),
  ];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch (error) {
      // Try the next location.
    }
  }
  fail('esbuild is required to regenerate the completion runtime (install extension dev dependencies).');
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function writeTemp(name, content) {
  const file = path.join(tempDir, name);
  fs.writeFileSync(file, content);
  return file;
}

const scriptSourcePath = path.join(resources, 'features/request-tester/modules/script-completion-provider.js');
const templateProviderPath = path.join(resources, 'features/request-tester/modules/template-completion-provider.js');
const templateInputPath = path.join(resources, 'shared/template-input-autocomplete.js');
// The checked-in extension sources contain two regex literals and hover/title
// newline strings with an extra layer of backslash escaping. They do not affect
// completion catalogs, but they make hover/title matching inert. Normalize those
// literals in the CLI's generated copy so the same feature is functional.
const BROKEN_TEMPLATE_REGEX = String.raw`/\\{\\{([\\s\\S]*?)\\}\\}/g`;
const FIXED_TEMPLATE_REGEX = String.raw`/\{\{([\s\S]*?)\}\}/g`;
const BROKEN_NEWLINE = String.raw`'\\n'`;
const FIXED_NEWLINE = String.raw`'\n'`;
function normalizeTemplateLiterals(source) {
  return source
    .replaceAll(BROKEN_TEMPLATE_REGEX, FIXED_TEMPLATE_REGEX)
    .replaceAll(BROKEN_NEWLINE, FIXED_NEWLINE);
}
const graphqlManagerPath = path.join(resources, 'features/request-tester/modules/graphql-manager.js');
const graphqlLanguagePath = path.join(resources, 'shared/graphql-language.js');

// ── 1. Script provider: expose the internal catalogs/resolvers for the CLI
// popup fallback (the Monaco provider is registered unchanged).
const scriptSource = read(scriptSourcePath);
const symbolPattern = /^(?:const|let|var)\s+([A-Za-z_$][\w$]*)|^function\s+([A-Za-z_$][\w$]*)/gm;
const exportedNames = [];
for (const match of scriptSource.matchAll(symbolPattern)) {
  exportedNames.push(match[1] || match[2]);
}
const extraExports = [...new Set(exportedNames)].filter((name) => name !== 'registerScriptCompletionProviders');
const scriptCopyWithExports = `${scriptSource}\nexport { ${extraExports.join(', ')} };\n`;
const scriptCopyPath = writeTemp('script-provider-copy.js', scriptCopyWithExports);

// ── 2. Template provider + input autocomplete: reuse the extension
// implementations. The provider copy normalizes the over-escaped hover regex
// and newline; the input copy additionally widens the selector so CLI-authored
// inputs (auth/settings/suite/body values) receive the same template
// suggestions as extension-authored `.value` inputs.
const templateProviderCopyPath = writeTemp(
  'template-completion-provider-copy.js',
  normalizeTemplateLiterals(read(templateProviderPath)),
);
let templateInputSource = normalizeTemplateLiterals(read(templateInputPath));
const importPattern = /^import\s+\{[^}]*\}\s+from\s+['"][^'"]*template-completion-provider\.js['"];\s*$/m;
if (!importPattern.test(templateInputSource)) {
  fail('Could not find the template completion provider import in template-input-autocomplete.js');
}
templateInputSource = templateInputSource.replace(
  importPattern,
  `import { getTemplateSuggestions, displayVariableValue, DYNAMIC_VARIABLE_COMPLETIONS, FILTER_COMPLETIONS } from ${JSON.stringify(templateProviderCopyPath)};`,
);
const templateSelector = 'input.value, input.text-value, #request-path-input, #url-editor, input[type="text"], input[type="password"], input:not([type])';
templateInputSource = templateInputSource.replaceAll("'input.value, #request-path-input'", JSON.stringify(templateSelector));
templateInputSource = templateInputSource.replace(
  /function isTemplateInput\(input\) \{[\s\S]*?\n\}/,
  `function isTemplateInput(input) {\n    return !!input && input.matches && input.matches(${JSON.stringify(templateSelector)});\n}`,
);
const templateInputCopyPath = writeTemp('template-input-autocomplete-copy.js', templateInputSource);

// ── 3. GraphQL completion: copy the pure completion functions out of the
// extension manager (the manager's DOM/explorer concerns are not needed).
const graphqlManagerSource = read(graphqlManagerPath);
const graphqlStart = graphqlManagerSource.indexOf('    function computeCompletionsLocally(document, offset) {');
const graphqlEndMarker = '    // ─── Operation Selector ──────────────────────────';
const graphqlEnd = graphqlManagerSource.indexOf(graphqlEndMarker);
if (graphqlStart === -1 || graphqlEnd === -1 || graphqlEnd <= graphqlStart) {
  fail('Could not extract GraphQL completion functions from graphql-manager.js');
}
const graphqlFunctions = graphqlManagerSource
  .slice(graphqlStart, graphqlEnd)
  .replace(/^    /gm, '');
const graphqlAdapter = `// Generated from the extension's graphql-manager.js completion section.
let schemaData = null;

export function setHttpForgeGraphQLSchema(schema) {
    schemaData = schema || null;
}

export function getHttpForgeGraphQLSchema() {
    return schemaData;
}

${graphqlFunctions}

export function getHttpForgeGraphQLCompletions(document, offset) {
    return computeCompletionsLocally(document, offset);
}

let graphQLCompletionRegistered = false;

export function registerHttpForgeGraphQLCompletionProvider() {
    if (graphQLCompletionRegistered || typeof monaco === 'undefined' || !monaco.languages) return;
    graphQLCompletionRegistered = true;
    monaco.languages.registerCompletionItemProvider('graphql', {
        triggerCharacters: ['{', '(', ' ', '\\n', '@', '.', ':'],
        provideCompletionItems(model, position) {
            const textUntilPosition = model.getValueInRange({
                startLineNumber: 1,
                startColumn: 1,
                endLineNumber: position.lineNumber,
                endColumn: position.column
            });

            const offset = textUntilPosition.length;
            const fullDocument = model.getValue();
            const items = computeCompletionsLocally(fullDocument, offset);

            const word = model.getWordUntilPosition(position);
            const range = {
                startLineNumber: position.lineNumber,
                startColumn: word.startColumn,
                endLineNumber: position.lineNumber,
                endColumn: word.endColumn
            };

            return {
                suggestions: items.map((item, index) => ({
                    label: item.label,
                    kind: mapCompletionKind(item.kind),
                    detail: item.detail || '',
                    documentation: item.description || '',
                    insertText: item.insertText || item.label,
                    insertTextRules: (item.insertText && item.insertText.includes('$'))
                        ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
                        : undefined,
                    range,
                    sortText: String(item.sortOrder ?? index).padStart(4, '0'),
                    deprecated: item.deprecated || false
                }))
            };
        }
    });
}
`;
const graphqlAdapterPath = writeTemp('graphql-adapter.js', graphqlAdapter);

// ── 4. Entry point: expose a small, stable API for the CLI popup and Monaco
// registration glue.
const entrySource = `
import * as ScriptCompletion from ${JSON.stringify(scriptCopyPath)};
import { registerTemplateCompletionProviders, registerTemplateHoverProviders, getTemplateSuggestions, displayVariableValue, DYNAMIC_VARIABLE_COMPLETIONS, FILTER_COMPLETIONS } from ${JSON.stringify(templateProviderCopyPath)};
import { initTemplateInputAutocomplete, refreshTemplateInputTitles } from ${JSON.stringify(templateInputCopyPath)};
import { registerGraphQLLanguage } from ${JSON.stringify(graphqlLanguagePath)};
import {
  setHttpForgeGraphQLSchema,
  getHttpForgeGraphQLSchema,
  getHttpForgeGraphQLCompletions,
  registerHttpForgeGraphQLCompletionProvider
} from ${JSON.stringify(graphqlAdapterPath)};

function toScriptRawItem(member, index) {
  return {
    label: member.label,
    kind: member.kind || 'Method',
    detail: member.detail || '',
    documentation: member.doc ? { value: member.doc } : undefined,
    insertText: member.insertText || member.label,
    snippet: !!member.snippet,
    sortText: String(index).padStart(3, '0')
  };
}

function toScriptRawItems(members) {
  return (members || []).map(toScriptRawItem);
}

function getScriptRawSuggestions(textUntilPosition) {
  const expectPath = ScriptCompletion.parseExpectChain(textUntilPosition);
  if (expectPath) {
    return {
      replaceLength: expectPath.partial.length,
      suggestions: toScriptRawItems(ScriptCompletion.EXPECT_CHAIN_MEMBERS)
    };
  }

  const apiPath = ScriptCompletion.parseApiPath(textUntilPosition);
  if (apiPath) {
    const members = ScriptCompletion.resolveMemberList(apiPath.root, apiPath.segments);
    if (!members.length) return { replaceLength: 0, suggestions: [] };
    return { replaceLength: apiPath.partial.length, suggestions: toScriptRawItems(members) };
  }

  const globalMatch = textUntilPosition.match(/(?:^|[^\\w$])([A-Za-z_$][\\w$]*)$/);
  if (globalMatch) {
    return {
      replaceLength: globalMatch[1].length,
      suggestions: toScriptRawItems(ScriptCompletion.GLOBAL_MEMBERS)
    };
  }

  return { replaceLength: 0, suggestions: [] };
}

window.HttpForgeCompletion = {
  registerScriptCompletionProviders: ScriptCompletion.registerScriptCompletionProviders,
  createScriptCompletionProvider: ScriptCompletion.createScriptCompletionProvider,
  getScriptRawSuggestions,
  parseApiPath: ScriptCompletion.parseApiPath,
  resolveMemberList: ScriptCompletion.resolveMemberList,
  resolveGlobalMemberList: ScriptCompletion.resolveGlobalMemberList,
  parseExpectChain: ScriptCompletion.parseExpectChain,
  catalogs: {
    ROOT_MEMBERS: ScriptCompletion.ROOT_MEMBERS,
    GLOBAL_MEMBERS: ScriptCompletion.GLOBAL_MEMBERS,
    EXPECT_CHAIN_MEMBERS: ScriptCompletion.EXPECT_CHAIN_MEMBERS,
    API_ROOTS: ScriptCompletion.API_ROOTS,
    GLOBAL_ROOTS: ScriptCompletion.GLOBAL_ROOTS
  },
  registerTemplateCompletionProviders,
  registerTemplateHoverProviders,
  getTemplateSuggestions,
  displayVariableValue,
  DYNAMIC_VARIABLE_COMPLETIONS,
  FILTER_COMPLETIONS,
  initTemplateInputAutocomplete,
  refreshTemplateInputTitles,
  registerGraphQLLanguage,
  setHttpForgeGraphQLSchema,
  getHttpForgeGraphQLSchema,
  getHttpForgeGraphQLCompletions,
  registerHttpForgeGraphQLCompletionProvider
};
`;
const entryPath = writeTemp('entry.js', entrySource);

(async () => {
  const esbuild = resolveEsbuild();
  const result = await esbuild.build({
    entryPoints: [entryPath],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2018'],
    write: false,
    minify: false,
    legalComments: 'none',
  });
  const bundle = result.outputFiles[0].text.replace(/^  \/\/ .*\.js\n/gm, '');
  const importPath = path.join(cliRoot, 'src', 'view', 'common', 'extension-completion.ts');
  const banner = `/**\n * Generated by scripts/sync-completion-runtime.js. Do not edit by hand.\n *\n * Bundled from the extension's script/template/GraphQL completion modules so\n * the CLI and extension share one behaviour. Only CLI-specific input selectors\n * and over-escaped title/hover literals are normalized at generation time.\n * Regenerate after changing those modules.\n */\n\nexport const EXTENSION_COMPLETION_SCRIPT = ${JSON.stringify(bundle)};\n`;
  fs.writeFileSync(importPath, banner);
  console.log(`Wrote ${importPath} (${bundle.length} bytes)`);
  fs.rmSync(tempDir, { recursive: true, force: true });
})().catch((error) => {
  fs.rmSync(tempDir, { recursive: true, force: true });
  console.error(error);
  process.exit(1);
});
