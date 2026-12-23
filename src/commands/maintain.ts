/** F-01/F-02 opt-in maintenance workflow command (no auto-apply). */

import * as fs from 'fs';
import * as path from 'path';
import { loadOpenApiSpecFile, runMaintenanceWorkflow, type MaintenancePolicy } from '@http-forge/core';

interface Options {
  workspace: string;
  policy?: string;
  report?: string;
  output: 'json' | 'table';
  help: boolean;
}

function parse(args: string[]): Options {
  const options: Options = {
    workspace: process.env.HTTP_FORGE_WORKSPACE ?? process.cwd(),
    output: 'json',
    help: false,
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--workspace' && args[i + 1]) options.workspace = args[++i];
    else if (arg === '--policy' && args[i + 1]) options.policy = args[++i];
    else if (arg === '--report' && args[i + 1]) options.report = args[++i];
    else if (arg === '--output' && (args[i + 1] === 'json' || args[i + 1] === 'table')) options.output = args[++i] as Options['output'];
    else if (arg === '--json') options.output = 'json';
  }
  return options;
}

function usage(): void {
  process.stdout.write([
    'Usage: http-forge check maintain --policy <maintenance-policy.json>',
    '',
    'Alias: http-forge maintain (deprecated).',
    '',
    'Opt-in drift-maintenance workflow (F-01/F-02). Never auto-applies suite changes.',
    'Policy fields: enabled, projectPath, storedGitHash, storedScannedAt, staleEndpointIds,',
    '  suites, baseContent, regeneratedContent, reportPath, timeoutMs.',
    '',
    'Options:',
    '  --policy <file>     Policy JSON/YAML file (required for an active run)',
    '  --report <file>     Override report output path',
    '  --workspace <path>  Workspace root (default: env or cwd)',
    '  --format <fmt>      json | table (default: json)',
    '  --json              Short for --format json',
    '  --help              Show this help',
    '',
    'Exit codes: 0 clean/disabled, 2 invalid input/timeout, 3 conflicts or actionable failures.',
  ].join('\n') + '\n');
}

export async function handleMaintain(args: string[]): Promise<void> {
  const options = parse(args);
  if (options.help) {
    usage();
    return;
  }
  if (!options.policy) {
    process.stdout.write(JSON.stringify({ enabled: false, status: 'disabled', reason: 'No maintenance policy supplied (opt-in required).' }, null, 2) + '\n');
    return;
  }
  const policyPath = path.isAbsolute(options.policy) ? options.policy : path.join(options.workspace, options.policy);
  try {
    const policy = await loadOpenApiSpecFile(policyPath) as MaintenancePolicy;
    if (policy.enabled !== true) {
      process.stdout.write(JSON.stringify({ enabled: false, status: 'disabled', reason: 'Policy has enabled !== true.' }, null, 2) + '\n');
      return;
    }
    const timeoutMs = policy.timeoutMs ?? 30000;
    const run = Promise.resolve().then(() => runMaintenanceWorkflow(policy));
    const report = await Promise.race([
      run,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`Maintenance timed out after ${timeoutMs}ms.`)), timeoutMs)),
    ]);
    const reportPath = options.report ?? policy.reportPath;
    if (reportPath) {
      const resolved = path.isAbsolute(reportPath) ? reportPath : path.join(options.workspace, reportPath);
      fs.mkdirSync(path.dirname(resolved), { recursive: true });
      fs.writeFileSync(resolved, JSON.stringify({ ...report, enabled: true, generatedAt: new Date().toISOString() }, null, 2) + '\n', 'utf8');
    }
    if (options.output === 'table') {
      process.stdout.write(
        `Maintenance report (${report.status})\n` +
        `Affected suites: ${report.actionPlan.length} · conflicts: ${report.conflicts}\n` +
        report.actions.map((a) => `- ${a.suiteName}: ${a.hint}`).join('\n') + '\n',
      );
    } else {
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    }
    if (report.conflicts > 0) process.exitCode = 3;
  } catch (error) {
    process.stderr.write(JSON.stringify({
      enabled: true,
      status: 'error',
      error: error instanceof Error ? error.message : String(error),
      hint: 'Check the policy file, workspace path, and timeoutMs; no changes were written.',
    }, null, 2) + '\n');
    process.exitCode = 2;
  }
}
