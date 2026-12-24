#!/usr/bin/env node
/**
 * Contract tests for the CLI consistency layer. Run after `npm run build`.
 * Uses only Node built-ins so it works without adding a test framework.
 */

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const cli = path.join(__dirname, 'dist', 'cli.js');
let failed = 0;

function run(args, options = {}) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd: options.cwd ?? __dirname,
    encoding: 'utf-8',
    env: { ...process.env, HTTP_FORGE_CLI_NO_DEPRECATION_WARNINGS: '1', ...(options.env ?? {}) },
  });
}

function check(name, condition, detail) {
  if (condition) {
    console.log(`✅ ${name}`);
    return;
  }
  failed++;
  console.log(`❌ ${name}${detail ? `\n   ${detail}` : ''}`);
}

function json(result) {
  try {
    return JSON.parse(result.stdout);
  } catch {
    return undefined;
  }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'http-forge-cli-contract-'));

try {
  let result = run(['-h']);
  check('main help marks legacy commands as deprecated',
    result.status === 0
    && result.stdout.includes('DEPRECATED ALIASES')
    && result.stdout.includes('(deprecated) use "check qa"')
    && result.stdout.includes('(deprecated) use "import collection --har"')
    && result.stdout.includes('(deprecated) use "generate ai-config"'));

  result = run(['help', 'generate']);
  check('help group works', result.status === 0 && result.stdout.includes('generate <type>'));

  result = run(['check', '--help']);
  check('check group help works', result.status === 0 && result.stdout.includes('check <type>'));

  result = run(['help', 'generate', 'collection']);
  check('help generate collection uses the discovery usage',
    result.status === 0
    && result.stdout.includes('Usage: http-forge generate collection')
    && !result.stdout.includes('Usage: http-forge import collection'));

  result = run(['help', 'generate', 'suite']);
  check('help generate suite uses the canonical name',
    result.status === 0 && result.stdout.includes('Usage: http-forge generate suite'));

  result = run(['help', 'generate', 'workflow']);
  check('help generate workflow uses the canonical name',
    result.status === 0 && result.stdout.includes('Usage: http-forge generate workflow'));

  result = run(['help', 'generate', 'client']);
  check('help generate client uses the canonical name and --out',
    result.status === 0
    && result.stdout.includes('http-forge generate client')
    && result.stdout.includes('--out <path>'));

  result = run(['help', 'generate', 'ai-config']);
  check('help generate ai-config uses the canonical name and --format',
    result.status === 0
    && result.stdout.includes('Usage: http-forge generate ai-config')
    && result.stdout.includes('--format json|table'));

  result = run(['help', 'check', 'review']);
  check('help check review uses canonical usage and exit 3',
    result.status === 0
    && result.stdout.includes('Usage: http-forge check review')
    && result.stdout.includes('Exit 3'));

  result = run(['help', 'check', 'diagnose']);
  check('help check diagnose uses canonical usage and exit 3',
    result.status === 0
    && result.stdout.includes('Usage: http-forge check diagnose')
    && result.stdout.includes('3 failures diagnosed'));

  result = run(['help', 'inventory']);
  check('inventory help uses --format',
    result.status === 0 && result.stdout.includes('--format json|table'));

  result = run(['help', 'schedule']);
  check('schedule help uses --out for the workflow path',
    result.status === 0
    && result.stdout.includes('--out <path>')
    && !result.stdout.includes('--output <path>'));

  result = run(['help', 'check', 'qa']);
  check('help check qa uses the canonical name and exit codes',
    result.status === 0
    && result.stdout.includes('Usage: http-forge check qa')
    && result.stdout.includes('Exit codes: 0 pass/dry-run, 2 infra/usage error, 3 gate failure'));

  result = run(['help', 'list', 'collections']);
  check('list collections help omits collection-scoped flags',
    result.status === 0
    && !result.stdout.includes('--collection')
    && !result.stdout.includes('--folder'));

  result = run(['help', 'run', 'suite']);
  check('run suite help omits collection-scoped flags and lists suite flags',
    result.status === 0
    && !result.stdout.includes('--collection')
    && result.stdout.includes('--suites'));

  result = run(['help', 'env', 'suggest']);
  check('help env suggest uses the canonical name',
    result.status === 0 && result.stdout.includes('Usage: http-forge env suggest'));

  result = run(['help', 'help']);
  check('help help works', result.status === 0 && result.stdout.includes('help [command]'));

  result = run(['help', 'import']);
  check('help import prints the import group',
    result.status === 0 && result.stdout.includes('import <collection|env>') && result.stdout.includes('import collection --curl'));

  result = run(['import', 'collection', '--help']);
  check('import collection help works',
    result.status === 0 && result.stdout.includes('import collection'));

  result = run(['import', 'env', '--help']);
  check('import env help works', result.status === 0 && result.stdout.includes('import env'));

  result = run(['help', 'env', 'list']);
  check('help env list shows the list environments usage with deprecation',
    result.status === 0
    && result.stderr.includes('Deprecated: "env list"')
    && result.stdout.includes('Usage: http-forge list environments'));

  result = run(['help', 'list', 'environments']);
  check('help list environments shows subcommand usage',
    result.status === 0 && result.stdout.includes('Usage: http-forge list environments'));

  result = run(['help', 'env', 'get']);
  check('help env get shows only get options and explains its argument',
    result.status === 0
    && result.stdout.includes('Usage: http-forge env get <name>')
    && result.stdout.includes('<name>') && result.stdout.includes('Environment name')
    && result.stdout.includes('--no-values')
    && !result.stdout.includes('--dry-run'));

  result = run(['help', 'env', 'set']);
  check('help env set shows write-safety options',
    result.status === 0
    && result.stdout.includes('Usage: http-forge env set <env> <key> <value>')
    && result.stdout.includes('--dry-run')
    && result.stdout.includes('--preview-hash')
    && !result.stdout.includes('--no-values'));

  result = run(['help', 'env', 'unset']);
  check('help env unset shows write-safety options',
    result.status === 0
    && result.stdout.includes('Usage: http-forge env unset <env> <key>')
    && result.stdout.includes('--dry-run')
    && !result.stdout.includes('--no-values'));

  result = run(['help', 'run', 'collection']);
  check('help run collection shows subcommand usage',
    result.status === 0 && result.stdout.includes('Usage: http-forge run collection'));

  result = run(['help', 'mcp', 'start']);
  check('help mcp start shows subcommand usage',
    result.status === 0 && result.stdout.includes('Usage: http-forge mcp start'));

  result = run(['help', 'skills', 'run']);
  check('help skills run shows subcommand usage',
    result.status === 0 && result.stdout.includes('Usage: http-forge skills run'));

  result = run(['list', 'collections', '--bogus']);
  check('unknown flag rejected with usage exit 2',
    result.status === 2 && result.stderr.includes('Unknown option "--bogus"'),
    `status=${result.status} stderr=${result.stderr}`);

  result = run(['qa', '--collection', 'nope', '--dry-run', '--workspace', tmp], {
    env: { HTTP_FORGE_CLI_NO_DEPRECATION_WARNINGS: '' },
  });
  check('deprecated top-level command warns', result.stderr.includes('Deprecated: "qa"'), result.stderr);

  result = run(['list', 'skills', '--json'], { cwd: __dirname });
  check('list skills emits JSON', result.status === 0 && Array.isArray(json(result)), result.stderr);

  result = run(['completion', 'bash']);
  check('completion prints a bash script', result.status === 0 && result.stdout.includes('complete -F _http_forge_complete'));

  result = run(['init', '--workspace', tmp, '--json']);
  check('init --json emits a summary', result.status === 0 && json(result)?.initialized === true, result.stderr);

  result = run(['list', 'environments', '--format', 'json', '--workspace', tmp]);
  check('--format alias maps to command output format', result.status === 0 && Array.isArray(json(result)), result.stdout + result.stderr);

  const preview = run(['env', 'set', 'dev', 'CONTRACT_TEST', 'one', '--dry-run', '--workspace', tmp]);
  const previewBody = json(preview);
  check('env set --dry-run returns previewHash',
    preview.status === 0 && previewBody?.preview === true && /^[a-f0-9]{64}$/.test(previewBody?.previewHash ?? ''),
    preview.stdout + preview.stderr);

  const applied = run([
    'env', 'set', 'dev', 'CONTRACT_TEST', 'one',
    '--preview-hash', previewBody.previewHash, '--workspace', tmp,
  ]);
  check('env set applies with matching previewHash', applied.status === 0 && json(applied)?.set === true, applied.stderr);

  const stalePreview = run(['env', 'set', 'dev', 'CONTRACT_TEST', 'two', '--dry-run', '--workspace', tmp]);
  const stale = run([
    'env', 'set', 'dev', 'CONTRACT_TEST', 'two',
    '--preview-hash', previewBody.previewHash, '--workspace', tmp,
  ]);
  check('env set rejects a stale previewHash with exit 3',
    stalePreview.status === 0 && stale.status === 3 && stale.stderr.includes('preview hash is stale'),
    `status=${stale.status} stderr=${stale.stderr}`);

  result = run(['env', 'list', '--format', 'json', '--workspace', tmp]);
  check('env list alias forwards to list environments', result.status === 0 && Array.isArray(json(result)), result.stderr);

  result = run(['generate', 'ai-agent', '--help']);
  check('generate ai-agent help works', result.status === 0 && result.stdout.includes('refresh-agents-md'));

  result = run(['list', 'environments', '--agent', '--workspace', tmp]);
  const agentEnvelope = json(result);
  check('--agent wraps machine-readable command output in the shared envelope',
    result.status === 0
    && agentEnvelope?.status === 'success'
    && Array.isArray(agentEnvelope?.data)
    && Array.isArray(agentEnvelope?.warnings)
    && agentEnvelope?.truncated === false,
    result.stdout + result.stderr);

  run(['env', 'set', 'dev', 'API_KEY', 'supersecret', '--workspace', tmp]);
  result = run(['env', 'get', 'dev', '--agent', '--workspace', tmp]);
  const redactedEnvelope = json(result);
  check('--agent redacts sensitive values',
    result.status === 0 && redactedEnvelope?.data?.variables?.API_KEY === '***',
    result.stdout + result.stderr);
  result = run(['env', 'get', 'dev', '--agent', '--detail', 'full', '--workspace', tmp]);
  check('--agent accepts --detail full', result.status === 0 && json(result)?.status === 'success', result.stderr);

  result = run(['env', 'set', 'dev', 'READONLY_TEST', 'value', '--workspace', tmp], {
    env: { HTTP_FORGE_CLI_PROFILE: 'read-only' },
  });
  check('read-only profile blocks writes',
    result.status === 2 && result.stderr.includes('disabled by CLI profile "read-only"'),
    `status=${result.status} stderr=${result.stderr}`);
  result = run(['env', 'set', 'dev', 'READONLY_TEST', 'value', '--dry-run', '--workspace', tmp], {
    env: { HTTP_FORGE_CLI_PROFILE: 'read-only' },
  });
  check('read-only profile allows write previews', result.status === 0, result.stderr);
  result = run(['list', 'environments', '--workspace', tmp], {
    env: { HTTP_FORGE_CLI_PROFILE: 'read-only' },
  });
  check('read-only profile allows reads', result.status === 0, result.stderr);
  result = run(['init', '--workspace', path.join(tmp, 'blocked')], {
    env: { HTTP_FORGE_CLI_PROFILE: 'read-only' },
  });
  check('read-only profile blocks init', result.status === 2, result.stderr);

  const resultsFile = path.join(tmp, 'review-results.json');
  fs.writeFileSync(resultsFile, '[]', 'utf-8');
  result = run(['check', 'review', '--run-results', resultsFile, '--agent']);
  const reviewEnvelope = json(result);
  check('check commands use the agent envelope',
    result.status === 0
    && reviewEnvelope?.status === 'success'
    && Array.isArray(reviewEnvelope?.data?.findings),
    result.stdout + result.stderr);

  result = run(['import', 'collection', '--curl', 'curl https://example.com/users', '--name', 'Demo', '--workspace', tmp]);
  const fixture = path.resolve(__dirname, '..', 'http-forge.core', 'test-fixtures', 'express-app');
  if (result.status === 0 && fs.existsSync(fixture)) {
    const dry = run(['generate', 'collection', '--path', fixture, '--collection', 'Demo', '--dry-run', '--workspace', tmp]);
    const dryBody = json(dry);
    check('generate collection preview returns a previewHash',
      dry.status === 0 && /^[a-f0-9]{64}$/.test(dryBody?.previewHash ?? ''),
      dry.stdout + dry.stderr);
    const applied = run([
      'generate', 'collection', '--path', fixture, '--collection', 'Demo',
      '--preview-hash', dryBody.previewHash, '--workspace', tmp,
    ]);
    check('generate collection applies with a matching previewHash',
      applied.status === 0 && json(applied)?.previewHash === dryBody.previewHash,
      applied.stderr);
    const stale = run([
      'generate', 'collection', '--path', fixture, '--collection', 'Demo',
      '--preview-hash', 'deadbeef', '--workspace', tmp,
    ]);
    check('generate collection rejects a stale previewHash',
      stale.status === 3 && stale.stderr.includes('preview hash is stale'),
      stale.stderr);
  }

  result = run(['architect', 'a todo app', '--preview-hash', 'deadbeef']);
  check('architect --preview-hash requires --apply before calling the AI provider',
    result.status === 2 && result.stderr.includes('--preview-hash requires --apply'),
    result.stderr);

  result = run(['metrics', '--workspace', tmp, '--json']);
  check('metrics command reads local AI-loop counts', result.status === 0 && json(result)?.version === 1, result.stderr);

  result = run(['env', 'set', 'dev', 'PREVIEW_REQUIRED_TEST', 'value', '--workspace', tmp], {
    env: { HTTP_FORGE_CLI_PROFILE: 'preview-required' },
  });
  check('preview-required profile exempts deterministic commands (env set)',
    result.status === 0 && json(result)?.set === true, result.stderr);
  result = run(['architect', 'a todo app', '--apply'], {
    env: { HTTP_FORGE_CLI_PROFILE: 'preview-required' },
  });
  check('preview-required profile requires preview-hash for non-deterministic architect apply',
    result.status === 3 && result.stderr.includes('requires --preview-hash'), result.stderr);
  result = run(['suggest-env', '--collection', 'Demo', '--ai', '--apply'], {
    env: { HTTP_FORGE_CLI_PROFILE: 'preview-required' },
  });
  check('preview-required profile requires preview-hash for AI suggest apply',
    result.status === 3 && result.stderr.includes('requires --preview-hash'), result.stderr);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

// Documented option flags must match the validation contract in both directions.
{
  const { normalizeCliArgs, validateCliArgs, getAcceptedCliFlags } = require('./dist/output/cli-contract.js');
  const cases = [
    ['run', ['collection']], ['run', ['suite']], ['run', ['request']], ['run', ['folder']],
    ['mcp', ['start']], ['mcp', ['stop']], ['mcp', ['status']],
    ['list', ['collections']], ['list', ['suites']], ['list', ['environments']], ['list', ['requests']], ['list', ['folders']], ['list', ['skills']],
    ['env', ['list']], ['env', ['get']], ['env', ['set']], ['env', ['unset']], ['env', ['import']], ['env', ['suggest']],
    ['generate', ['collection']], ['generate', ['suite']], ['generate', ['workflow']], ['generate', ['client']], ['generate', ['docs']], ['generate', ['ai-agent']], ['generate', ['ai-config']],
    ['check', ['qa']], ['check', ['review']], ['check', ['diagnose']], ['check', ['drift']], ['check', ['maintain']], ['check', ['response']],
    ['import', ['collection']], ['import', ['env']], ['skills', ['list']], ['skills', ['run']],
    ['generate-suite', []], ['generate-workflow', []], ['generate-collection', []], ['generate-ai-config', []],
    ['generate-ai-agent', []], ['refresh-agents-md', []], ['ensure-workspace', []], ['qa', []], ['review', []],
    ['diagnose', []], ['drift', []], ['maintain', []], ['validate-response', []], ['suggest-env', []], ['generate-from-har', []],
    ['architect', []], ['discover', []], ['inventory', []], ['capture', []], ['docs', []], ['view', []],
    ['release-notes', []], ['schedule', []], ['init', []], ['mock', []], ['launch', []], ['copy-as', []], ['completion', []], ['metrics', []],
  ];
  for (const [cmd, base] of cases) {
    const label = [cmd, ...base].join(' ');
    const result = run(['help', cmd, ...base]);
    const optionText = result.stdout.split(/Examples:|After capturing:/i)[0];
    const flags = [...new Set(optionText.match(/--[a-z][a-z0-9-]*/g) || [])];
    const normalized = normalizeCliArgs(cmd, [...base, ...flags]);
    const validationError = validateCliArgs(cmd, normalized);
    check(`help documents valid flags for ${label}`, result.status === 0 && !validationError, validationError);

    const documented = new Set(normalized.filter((flag) => flag.startsWith('--')));
    const undocumented = getAcceptedCliFlags(cmd, base[0]).filter((flag) => (
      flag !== '--help' && flag !== '--version' && !documented.has(flag)
    ));
    check(`help documents every accepted flag for ${label}`, undocumented.length === 0,
      undocumented.length ? `undocumented: ${undocumented.join(', ')}` : '');
  }
}

if (failed > 0) {
  console.error(`\n${failed} CLI contract test(s) failed.`);
  process.exit(1);
}
console.log('\nAll CLI contract tests passed.');
