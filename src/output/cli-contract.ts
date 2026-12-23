/**
 * CLI-wide contract helpers: canonical command flags, global option aliases,
 * and unknown-flag rejection. Keeps per-command parsers focused on behavior.
 */

export const CLI_EXIT_CODES = {
  SUCCESS: 0,
  ERROR: 1,
  USAGE: 2,
  GATE_FAILED: 3,
} as const;

const GLOBAL_FLAGS = ['--help', '--version'];

/**
 * Long flags accepted by each command. Kept as a broad union for group
 * commands (generate/check/import/env) so subcommand dispatch stays simple.
 */
const COMMAND_FLAGS: Record<string, readonly string[]> = {
  architect: ['--apply', '--base-url', '--docs-out', '--env', '--flow-out', '--json', '--name', '--openapi-out', '--output', '--workspace'],
  capture: ['--all', '--assertions', '--executable-path', '--filter', '--generate', '--har', '--headed', '--headless', '--interactive', '--json', '--name', '--out', '--playwright-path', '--run', '--timeout', '--url', '--wait', '--workspace'],
  'copy-as': ['--collection', '--env', '--environment', '--folder', '--lang', '--request', '--workspace'],
  diagnose: ['--agent', '--json', '--limit', '--offset', '--output', '--run-id', '--suite', '--workspace'],
  discover: ['--base-url', '--collection', '--dry-run', '--framework', '--generate-collection', '--json', '--output', '--path', '--workspace'],
  docs: ['--check', '--collection', '--generated-at', '--json', '--out', '--title', '--workspace'],
  drift: ['--collection', '--json', '--output', '--path', '--stored-git-hash', '--stored-scanned-at', '--workspace'],
  env: [
    '--dry-run', '--env', '--environment', '--json', '--no-values', '--output', '--overwrite', '--postman', '--preview-hash', '--workspace',
    // env list forwards to `list environments`; env suggest forwards to suggest-env.
    '--collection', '--folder', '--ai', '--apply', '--min-occurrences', '--preview-hash',
  ],
  'generate-ai-agent': ['--apply', '--json', '--output', '--refresh', '--workspace'],
  'generate-ai-config': ['--apply', '--base-url', '--collection', '--env', '--json', '--output', '--path', '--preview-hash', '--template', '--tool', '--workspace'],
  'generate-collection': ['--ai', '--assertions', '--base-url', '--collection', '--create-envs', '--curl', '--dry-run', '--env', '--environment', '--from-discovery', '--har', '--json', '--name', '--openapi', '--openapi-spec', '--output', '--path', '--postman', '--workspace'],
  'generate-from-har': ['--assertions', '--collection', '--har', '--workspace'],
  'generate-suite': ['--assert-body-schema', '--base-url', '--collection', '--dry-run', '--flow-out', '--json', '--output', '--path', '--run', '--workspace'],
  'generate-workflow': ['--collection', '--dry-run', '--json', '--output', '--path', '--workspace'],
  generate: [
    '--apply', '--base-url', '--collection', '--dry-run', '--flow-out', '--global', '--har', '--help', '--input', '--json',
    '--no-barrel', '--openapi', '--openapi-spec', '--out', '--output', '--overwrite', '--path', '--request',
    '--template', '--tool', '--types-only', '--workspace',
  ],
  init: ['--examples', '--json', '--template', '--workspace'],
  inventory: ['--collection', '--curl', '--from', '--graphql', '--graphql-endpoint', '--har', '--inventory', '--json', '--name', '--openapi', '--out', '--output', '--path', '--workspace'],
  launch: ['--both', '--clone-examples', '--collection', '--dev', '--env', '--environment', '--examples', '--help', '--host', '--json', '--no-open', '--open', '--port', '--test', '--view', '--vscode', '--with-examples', '--workspace'],
  list: ['--collection', '--folder', '--json', '--output', '--workspace'],
  maintain: ['--output', '--policy', '--report', '--workspace'],
  mcp: ['--host', '--port', '--workspace'],
  'mock-server': ['--ai', '--collection', '--intent', '--json', '--port', '--spec', '--workspace'],
  mock: ['--ai', '--collection', '--intent', '--json', '--port', '--spec', '--workspace'],
  qa: ['--ai-assertions', '--assert-body-schema', '--base-url', '--collection', '--dry-run', '--env', '--environment', '--fail-on-drift', '--framework', '--json', '--output', '--path', '--report', '--stored-git-hash', '--stored-scanned-at', '--variables', '--workspace'],
  'refresh-agents-md': ['--apply', '--json', '--output', '--preview-hash', '--workspace'],
  'ensure-workspace': ['--apply', '--json', '--output', '--preview-hash', '--workspace'],
  'release-notes': ['--from', '--json', '--output', '--path', '--to'],
  review: ['--exit-code', '--json', '--output', '--run-results', '--severity', '--slow-response-ms', '--suite'],
  run: ['--agent', '--all-suites', '--collection', '--concurrency', '--delay', '--detail', '--env', '--environment', '--exit-code', '--folder', '--include', '--iterations', '--json', '--limit', '--offset', '--out', '--output', '--reporter', '--request', '--request-filter', '--stop-on-error', '--suite', '--suite-folder', '--suites', '--var', '--workspace'],
  schedule: ['--cron', '--env', '--environment', '--exit-code', '--format', '--json', '--mode', '--no-exit-code', '--output', '--policy', '--print-cron', '--report', '--reporter', '--suite', '--timeout-minutes', '--workspace'],
  skills: ['--json', '--output', '--workspace'],
  'suggest-env': ['--ai', '--apply', '--collection', '--env', '--environment', '--json', '--min-occurrences', '--output', '--preview-hash', '--workspace'],
  'validate-response': ['--body', '--body-file', '--method', '--output', '--path', '--spec', '--status', '--workspace'],
  view: ['--collection', '--env', '--environment', '--host', '--json', '--open', '--port', '--workspace'],
  completion: [],
};

// `check` is a group over the quality commands; accept their flags at the group level.
COMMAND_FLAGS.check = Array.from(new Set([
  ...COMMAND_FLAGS.qa,
  ...COMMAND_FLAGS.review,
  ...COMMAND_FLAGS.diagnose,
  ...COMMAND_FLAGS.drift,
  ...COMMAND_FLAGS.maintain,
  ...COMMAND_FLAGS['validate-response'],
]));

COMMAND_FLAGS.import = Array.from(new Set([
  ...COMMAND_FLAGS['generate-collection'],
  ...COMMAND_FLAGS.env,
]));

const FORMAT_OUTPUT_COMMANDS = new Set([
  'list', 'env', 'discover', 'drift', 'qa', 'review', 'diagnose', 'maintain',
  'validate-response', 'architect', 'release-notes', 'suggest-env',
  'refresh-agents-md', 'ensure-workspace', 'generate-ai-config',
  'generate-ai-agent', 'generate-suite', 'generate-workflow',
  'generate-collection', 'import', 'run', 'check', 'skills', 'inventory',
]);

const FORMAT_OUTPUT_GENERATE_SUBCOMMANDS = new Set([
  'collection', 'suite', 'workflow', 'ai-agent', 'ai-config',
]);

function usesFormatOutput(command: string, args: string[]): boolean {
  if (FORMAT_OUTPUT_COMMANDS.has(command)) return true;
  return command === 'generate' && FORMAT_OUTPUT_GENERATE_SUBCOMMANDS.has(args[0] ?? '');
}

/**
 * Normalize global option aliases before validation:
 * - `--format <fmt>` becomes the command's format flag (`--output <fmt>`).
 * - `--out <path>` becomes `--output <path>` for commands whose path flag is
 *   `--output`; commands with a native `--out` keep it.
 * - `--agent` acts as `--json` on commands without a dedicated agent renderer.
 */
function warnFlag(flag: string, replacement: string): void {
  if (process.env.HTTP_FORGE_CLI_NO_DEPRECATION_WARNINGS === '1') return;
  console.error(`Deprecated: "${flag}" is deprecated; use "${replacement}" instead.`);
}

function shouldAutoOutput(command: string, args: string[], formatOutput: boolean): boolean {
  if (!formatOutput) return false;
  if (command === 'release-notes') return false;
  const sub = args[0];
  if (command === 'env' && (sub === 'set' || sub === 'unset')) return false;
  if (command === 'skills' && sub !== 'list') return false;
  return true;
}

export function normalizeCliArgs(command: string, args: string[]): string[] {
  const out: string[] = [];
  const formatOutput = usesFormatOutput(command, args);
  const hasExplicitFormat = args.some((arg) => (
    arg === '--json' || arg === '--agent' || arg === '--format' || arg === '--output'
  ));

  if (args.includes('--refresh')) warnFlag('--refresh', '--apply');
  if (args.includes('--openapi-spec')) warnFlag('--openapi-spec', '--openapi');
  if (args.includes('--flow-out')) {
    if (process.env.HTTP_FORGE_CLI_NO_DEPRECATION_WARNINGS !== '1') {
      console.error('Deprecated: "--flow-out" writes a legacy .flow.js artifact; prefer .suite.json.');
    }
  }
  if (args.includes('--output')) {
    if (formatOutput) warnFlag('--output', '--format');
    else if (command === 'generate' || command === 'schedule') warnFlag('--output', '--out');
  }

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--format' && i + 1 < args.length) {
      const value = args[++i];
      if (formatOutput) {
        out.push('--output', value);
      } else if (command === 'mock' || command === 'mock-server') {
        if (value === 'json') out.push('--json');
      } else {
        out.push('--format', value);
      }
    } else if (arg === '--out' && i + 1 < args.length) {
      const value = args[++i];
      if (command === 'generate' || command === 'schedule') {
        out.push('--output', value);
      } else {
        out.push('--out', value);
      }
    } else if (
      arg === '--agent'
      && formatOutput
      && command !== 'run'
      && command !== 'diagnose'
      && !(command === 'check' && args[0] === 'diagnose')
    ) {
      out.push('--json');
    } else {
      out.push(arg);
    }
  }

  if (!hasExplicitFormat && shouldAutoOutput(command, args, formatOutput)) {
    out.push('--output', process.stdout.isTTY ? 'table' : 'json');
  }
  return out;
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let previous = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return dp[b.length];
}

function suggestFlag(unknown: string, allowed: readonly string[]): string | undefined {
  let best: { flag: string; distance: number } | undefined;
  for (const flag of allowed) {
    const distance = editDistance(unknown, flag);
    if (distance <= 3 && (!best || distance < best.distance)) best = { flag, distance };
  }
  return best?.flag;
}

/**
 * Return an error message for the first unknown long flag, or undefined.
 * Runs after aliases/subcommands have been normalized.
 */
export function validateCliArgs(command: string, args: string[]): string | undefined {
  if (command === 'help') return undefined;
  const allowed = new Set([
    ...(COMMAND_FLAGS[command] ?? []),
    ...GLOBAL_FLAGS,
  ]);
  for (const arg of args) {
    if (!arg.startsWith('--') || arg === '--') continue;
    if (allowed.has(arg)) continue;
    const suggestion = suggestFlag(arg, [...allowed]);
    return `Unknown option "${arg}" for "${command}"${suggestion ? `; did you mean "${suggestion}"?` : '.'}`;
  }
  return undefined;
}

export function warnDeprecated(oldName: string, newName: string): void {
  if (process.env.HTTP_FORGE_CLI_NO_DEPRECATION_WARNINGS === '1') return;
  console.error(`Deprecated: "${oldName}" is deprecated; use "${newName}" instead.`);
}
