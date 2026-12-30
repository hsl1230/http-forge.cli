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
  architect: ['--apply', '--base-url', '--docs-out', '--env', '--flow-out', '--force', '--json', '--name', '--openapi-out', '--output', '--preview-hash', '--workspace'],
  capture: ['--all', '--executable-path', '--filter', '--generate', '--headed', '--headless', '--interactive', '--json', '--name', '--out', '--playwright-path', '--run', '--timeout', '--url', '--wait', '--workspace'],
  'copy-as': ['--collection', '--env', '--environment', '--folder', '--lang', '--request', '--workspace'],
  diagnose: ['--agent', '--json', '--limit', '--offset', '--output', '--run-id', '--suite', '--workspace'],
  discover: ['--base-url', '--dry-run', '--framework', '--generate-collection', '--json', '--output', '--path', '--workspace'],
  docs: ['--check', '--collection', '--dry-run', '--generated-at', '--json', '--out', '--preview-hash', '--title', '--workspace'],
  drift: ['--json', '--output', '--path', '--stored-git-hash', '--stored-scanned-at'],
  env: [
    '--dry-run', '--env', '--environment', '--json', '--no-values', '--output', '--overwrite', '--postman', '--preview-hash', '--workspace',
    // env list forwards to `list environments`; env suggest forwards to suggest-env.
    '--collection', '--folder', '--ai', '--apply', '--min-occurrences', '--preview-hash',
  ],
  'generate-ai-agent': ['--apply', '--json', '--output', '--preview-hash', '--refresh', '--workspace'],
  'generate-ai-config': ['--apply', '--json', '--output', '--preview-hash', '--template', '--tool', '--workspace'],
  'generate-collection': ['--ai', '--assertions', '--base-url', '--collection', '--create-envs', '--curl', '--dry-run', '--env', '--environment', '--from-discovery', '--har', '--json', '--name', '--openapi', '--openapi-spec', '--output', '--path', '--postman', '--workspace'],
  'generate-from-har': ['--assertions', '--collection', '--dry-run', '--har', '--name', '--preview-hash', '--workspace'],
  'generate-suite': ['--assert-body-schema', '--base-url', '--collection', '--dry-run', '--flow-out', '--force', '--json', '--output', '--path', '--preview-hash', '--run', '--workspace'],
  'generate-workflow': ['--collection', '--dry-run', '--json', '--output', '--path', '--preview-hash', '--workspace'],
  generate: [
    '--collection', '--input', '--json', '--no-barrel', '--output', '--overwrite',
    '--request', '--types-only',
  ],
  init: ['--dry-run', '--examples', '--json', '--preview-hash', '--template', '--workspace'],
  inventory: ['--collection', '--curl', '--from', '--graphql', '--graphql-endpoint', '--har', '--inventory', '--json', '--name', '--openapi', '--out', '--output', '--path', '--workspace'],
  launch: ['--app', '--both', '--clone-examples', '--collection', '--dev', '--env', '--environment', '--examples', '--help', '--host', '--json', '--no-open', '--open', '--port', '--tab', '--test', '--view', '--vscode', '--with-examples', '--workspace'],
  list: ['--collection', '--folder', '--json', '--output', '--workspace'],
  maintain: ['--json', '--output', '--policy', '--report', '--workspace'],
  mcp: ['--host', '--port', '--workspace'],
  'mock-server': ['--ai', '--collection', '--intent', '--json', '--port', '--spec', '--workspace'],
  mock: ['--ai', '--collection', '--intent', '--json', '--port', '--spec', '--workspace'],
  qa: ['--ai-assertions', '--assert-body-schema', '--base-url', '--collection', '--dry-run', '--env', '--environment', '--fail-on-drift', '--framework', '--json', '--output', '--path', '--report', '--stored-git-hash', '--stored-scanned-at', '--variables', '--workspace'],
  'refresh-agents-md': ['--apply', '--json', '--output', '--preview-hash', '--refresh', '--workspace'],
  'ensure-workspace': ['--apply', '--json', '--output', '--preview-hash', '--refresh', '--workspace'],
  'release-notes': ['--from', '--json', '--output', '--path', '--to'],
  review: ['--exit-code', '--json', '--output', '--run-results', '--severity', '--slow-response-ms', '--suite'],
  run: ['--agent', '--all-suites', '--collection', '--concurrency', '--delay', '--detail', '--env', '--environment', '--exit-code', '--folder', '--include', '--iterations', '--json', '--limit', '--offset', '--out', '--output', '--reporter', '--request', '--request-filter', '--stop-on-error', '--suite', '--suite-folder', '--suites', '--var', '--workspace'],
  schedule: ['--cron', '--dry-run', '--env', '--environment', '--force', '--format', '--json', '--mode', '--no-exit-code', '--output', '--policy', '--preview-hash', '--print-cron', '--reporter', '--suite', '--timeout-minutes', '--workspace'],
  skills: ['--workspace'],
  'suggest-env': ['--ai', '--apply', '--collection', '--env', '--environment', '--json', '--min-occurrences', '--output', '--preview-hash', '--workspace'],
  'validate-response': ['--body', '--body-file', '--json', '--method', '--output', '--path', '--spec', '--status', '--workspace'],
  view: ['--app', '--collection', '--env', '--environment', '--host', '--json', '--open', '--port', '--workspace'],
  completion: [],
  metrics: ['--json', '--workspace'],
  proposals: ['--dry-run', '--json', '--kind', '--output', '--preview-hash', '--reason', '--state', '--workspace'],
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

const GENERATE_COLLECTION_DISCOVERY_FLAGS = [
  '--base-url', '--collection', '--dry-run', '--from-discovery', '--json',
  '--output', '--path', '--preview-hash', '--workspace',
];
COMMAND_FLAGS['generate collection'] = GENERATE_COLLECTION_DISCOVERY_FLAGS;
COMMAND_FLAGS['generate-collection'] = GENERATE_COLLECTION_DISCOVERY_FLAGS;
COMMAND_FLAGS['generate suite'] = COMMAND_FLAGS['generate-suite'];
COMMAND_FLAGS['generate workflow'] = COMMAND_FLAGS['generate-workflow'];
COMMAND_FLAGS['generate client'] = [
  '--collection', '--input', '--json', '--no-barrel', '--output',
  '--overwrite', '--request', '--types-only',
];
COMMAND_FLAGS.generate = COMMAND_FLAGS['generate client'].filter((flag) => flag !== '--out');
COMMAND_FLAGS['generate docs'] = COMMAND_FLAGS.docs;
COMMAND_FLAGS['generate ai-agent'] = COMMAND_FLAGS['refresh-agents-md'];
COMMAND_FLAGS['generate ai-config'] = COMMAND_FLAGS['generate-ai-config'];

COMMAND_FLAGS['check qa'] = COMMAND_FLAGS.qa;
COMMAND_FLAGS['check review'] = COMMAND_FLAGS.review;
COMMAND_FLAGS['check diagnose'] = COMMAND_FLAGS.diagnose;
COMMAND_FLAGS['check drift'] = COMMAND_FLAGS.drift;
COMMAND_FLAGS['check maintain'] = COMMAND_FLAGS.maintain;
COMMAND_FLAGS['check response'] = COMMAND_FLAGS['validate-response'];
COMMAND_FLAGS['check validate-response'] = COMMAND_FLAGS['validate-response'];

COMMAND_FLAGS['import collection'] = [
  '--ai', '--assertions', '--create-envs', '--curl', '--dry-run', '--env',
  '--environment', '--har', '--json', '--name', '--openapi', '--openapi-spec',
  '--output', '--postman', '--preview-hash', '--workspace',
];
COMMAND_FLAGS['import env'] = [
  '--dry-run', '--env', '--environment', '--json', '--output', '--overwrite',
  '--postman', '--preview-hash', '--workspace',
];

COMMAND_FLAGS['env list'] = ['--json', '--output', '--workspace'];
COMMAND_FLAGS['env get'] = ['--json', '--no-values', '--output', '--workspace'];
COMMAND_FLAGS['env set'] = ['--dry-run', '--json', '--preview-hash', '--workspace'];
COMMAND_FLAGS['env unset'] = ['--dry-run', '--json', '--preview-hash', '--workspace'];
COMMAND_FLAGS['env import'] = [
  '--dry-run', '--env', '--environment', '--json', '--output', '--overwrite',
  '--postman', '--preview-hash', '--workspace',
];
COMMAND_FLAGS['env suggest'] = [
  '--ai', '--apply', '--collection', '--env', '--environment', '--json',
  '--min-occurrences', '--output', '--preview-hash', '--workspace',
];

COMMAND_FLAGS['list collections'] = ['--json', '--output', '--workspace'];
COMMAND_FLAGS['list suites'] = ['--json', '--output', '--workspace'];
COMMAND_FLAGS['list environments'] = ['--json', '--output', '--workspace'];
COMMAND_FLAGS['list requests'] = ['--collection', '--folder', '--json', '--output', '--workspace'];
COMMAND_FLAGS['list folders'] = ['--collection', '--folder', '--json', '--output', '--workspace'];
COMMAND_FLAGS['list skills'] = ['--json', '--output', '--workspace'];

COMMAND_FLAGS['mcp start'] = ['--host', '--port', '--workspace'];
COMMAND_FLAGS['mcp stop'] = ['--host', '--port', '--workspace'];
COMMAND_FLAGS['mcp status'] = ['--host', '--port', '--workspace'];

COMMAND_FLAGS['skills list'] = ['--json', '--output', '--workspace'];
COMMAND_FLAGS['skills run'] = ['--workspace'];

COMMAND_FLAGS['run request'] = [
  '--agent', '--collection', '--detail', '--env', '--environment', '--folder',
  '--include', '--json', '--limit', '--offset', '--output', '--reporter',
  '--request', '--var', '--workspace',
];
COMMAND_FLAGS['run collection'] = [
  '--agent', '--collection', '--concurrency', '--delay', '--detail', '--env',
  '--environment', '--exit-code', '--include', '--iterations', '--json',
  '--limit', '--offset', '--output', '--reporter', '--stop-on-error', '--var',
  '--workspace',
];
COMMAND_FLAGS['run suite'] = [
  '--agent', '--all-suites', '--concurrency', '--delay', '--detail', '--env',
  '--environment', '--exit-code', '--include', '--iterations', '--json',
  '--limit', '--offset', '--output', '--reporter', '--stop-on-error',
  '--suite', '--suite-folder', '--suites', '--var', '--workspace',
];
COMMAND_FLAGS['run folder'] = [
  '--agent', '--collection', '--concurrency', '--delay', '--detail', '--env',
  '--environment', '--exit-code', '--folder', '--include', '--iterations',
  '--json', '--limit', '--no-recursive', '--offset', '--output', '--reporter',
  '--stop-on-error', '--var', '--workspace',
];

const FORMAT_OUTPUT_COMMANDS = new Set([
  'list', 'env', 'discover', 'drift', 'qa', 'review', 'diagnose', 'maintain',
  'validate-response', 'architect', 'release-notes', 'suggest-env',
  'refresh-agents-md', 'ensure-workspace', 'generate-ai-config',
  'generate-ai-agent', 'generate-suite', 'generate-workflow',
  'generate-collection', 'import', 'run', 'check', 'skills', 'inventory',
  'proposals',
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
    if (arg === '--detail' && i + 1 < args.length) {
      if (command === 'run') {
        out.push(arg, args[++i]);
      } else {
        // Consumed by the CLI agent envelope, not by command-specific parsers.
        i++;
      }
    } else if (arg === '--profile' && i + 1 < args.length) {
      // Consumed by the global CLI profile check before normalization.
      i++;
    } else if (arg === '--format' && i + 1 < args.length) {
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
      if ((command === 'generate' && args[0] !== 'docs') || command === 'schedule') {
        out.push('--output', value);
      } else {
        out.push('--out', value);
      }
    } else if (
      arg === '--agent'
      && command !== 'run'
      && command !== 'diagnose'
      && !(command === 'check' && args[0] === 'diagnose')
    ) {
      // Handlers receive --json; the entry point wraps the JSON output in the
      // shared agent envelope before it reaches stdout.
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
export type CliProfileName = 'full' | 'read-only' | 'preview-required';

/** Narrowest first: a later entry never overrides an earlier one. */
const PROFILE_NARROWNESS: readonly CliProfileName[] = ['read-only', 'preview-required', 'full'];

function parseCliProfile(value: string | undefined): CliProfileName | undefined {
  if (value === 'read-only' || value === 'readonly') return 'read-only';
  if (value === 'preview-required' || value === 'preview' || value === 'strict') return 'preview-required';
  if (value === 'full') return 'full';
  return undefined;
}

/**
 * Resolve the CLI capability profile. The operator's environment
 * (HTTP_FORGE_CLI_PROFILE, HTTP_FORGE_CLI_REQUIRE_PREVIEW_HASH) sets the
 * ceiling; `--profile` can only narrow it, so a caller cannot widen its own
 * profile with `--profile full`. Profiles guard against mistakes; they are not
 * a security boundary, since anything with a shell can edit the files directly.
 */
export function getCliProfile(rawArgs: string[]): CliProfileName {
  const fromEnv = process.env.HTTP_FORGE_CLI_REQUIRE_PREVIEW_HASH === '1'
    ? 'preview-required'
    : parseCliProfile(process.env.HTTP_FORGE_CLI_PROFILE) ?? 'full';
  const fromFlag = parseCliProfile(optionValue(rawArgs, '--profile'));
  if (!fromFlag) return fromEnv;
  return PROFILE_NARROWNESS.indexOf(fromFlag) < PROFILE_NARROWNESS.indexOf(fromEnv) ? fromFlag : fromEnv;
}

/**
 * Deterministic commands (imports, env edits, deterministic generators) may
 * write directly even in preview-required mode. Only non-deterministic apply
 * flows require an explicit preview hash.
 */
export function requiresPreviewHash(command: string, rawArgs: string[]): boolean {
  if (command === 'architect' && rawArgs.includes('--apply')) return true;
  const aiApply = rawArgs.includes('--ai') && rawArgs.includes('--apply');
  if (command === 'suggest-env' && aiApply) return true;
  if (command === 'env' && rawArgs[0] === 'suggest' && aiApply) return true;
  return false;
}

export function enforcePreviewRequirement(command: string, rawArgs: string[]): void {
  if (getCliProfile(rawArgs) !== 'preview-required') return;
  if (!requiresPreviewHash(command, rawArgs)) return;
  if (rawArgs.includes('--preview-hash')) return;
  console.error(
    `Error: "${command}" is non-deterministic and requires --preview-hash in preview-required profile. ` +
    'Run the preview first and pass its previewHash.'
  );
  process.exit(3);
}

function optionValue(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

/**
 * Enforce the read-only CLI profile. Explicit `--dry-run`/`--check`/preview
 * modes are allowed because they never write; all other mutations are blocked.
 */
export function enforceCliProfile(command: string, rawArgs: string[]): void {
  if (getCliProfile(rawArgs) !== 'read-only') return;
  if (rawArgs.includes('--help') || rawArgs.includes('-h') || command === 'help') return;

  const dry = rawArgs.includes('--dry-run');
  const hasApply = rawArgs.includes('--apply');
  const hasRefresh = rawArgs.includes('--refresh');
  const sub = rawArgs[0];

  const block = (): never => {
    console.error(
      `Error: "${command}${sub ? ` ${sub}` : ''}" is disabled by CLI profile "read-only". ` +
      'Use a preview/dry-run mode or switch profile.'
    );
    process.exit(2);
  };

  if (command === 'run' || command === 'capture' || command === 'architect') block();
  if (command === 'proposals' && (sub === 'reject' || (sub === 'apply' && !dry))) block();
  if (command === 'qa' && !dry) block();
  if (command === 'env') {
    if ((sub === 'set' || sub === 'unset' || sub === 'import') && !dry) block();
    if (sub === 'suggest' && hasApply) block();
  }
  if (command === 'generate-from-har' && !dry) block();
  if (command === 'generate-collection' || command === 'generate-suite' || command === 'generate-workflow') {
    if (!dry) block();
  }
  if (command === 'generate-ai-agent' || command === 'refresh-agents-md' || command === 'ensure-workspace' || command === 'generate-ai-config') {
    if (hasApply || hasRefresh) block();
  }
  if (command === 'suggest-env' && hasApply) block();
  if (command === 'import' && !dry) block();
  if (command === 'init' && !dry) block();
  if (command === 'docs' && !dry && !rawArgs.includes('--check')) block();
  if (command === 'schedule' && !dry) block();
  if (command === 'inventory' && rawArgs.includes('--out') && sub !== 'list') block();
  if (command === 'discover' && rawArgs.includes('--generate-collection') && !dry) block();
  if (command === 'generate') {
    if (sub === 'client' || sub === 'collection' || sub === 'suite' || sub === 'workflow') {
      if (!dry) block();
    } else if (sub === 'docs') {
      if (!dry && !rawArgs.includes('--check')) block();
    } else if (sub === 'ai-agent' || sub === 'ai-config') {
      if (hasApply || hasRefresh) block();
    } else if (!dry) {
      block();
    }
  }
}

export function getAcceptedCliFlags(command: string, subcommand?: string): string[] {
  const key = subcommand ? `${command} ${subcommand}` : command;
  return Array.from(new Set([
    ...(COMMAND_FLAGS[key] ?? COMMAND_FLAGS[command] ?? []),
    ...GLOBAL_FLAGS,
  ]));
}

export function validateCliArgs(command: string, args: string[]): string | undefined {
  if (command === 'help') return undefined;
  const subcommand = args[0] && !args[0].startsWith('--') ? `${command} ${args[0]}` : command;
  const allowed = new Set(getAcceptedCliFlags(command, subcommand === command ? undefined : args[0]));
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
