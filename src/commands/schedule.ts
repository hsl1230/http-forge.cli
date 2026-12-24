/**
 * schedule command — generate a CI/cron schedule for running HTTP Forge suites.
 *
 *   http-forge schedule --suite smoke-tests --env staging --cron "0 * /6 * * *"
 *   http-forge schedule --suite smoke-tests --print-cron
 *
 * Generates a GitHub Actions workflow YAML, a shell cron entry, or both.
 * Does not require a running workspace — purely a file generator.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileStateOf, previewHashOf } from '../output/preview-hash';
import { auditCliWrite, findOverwrites, guardOverwrites } from '../output/write-safety';

/** Audit only inside an existing HTTP Forge workspace; schedule never creates one. */
async function auditSchedule(workspace: string, entry: Parameters<typeof auditCliWrite>[1], rejected = false): Promise<void> {
  if (fs.existsSync(path.join(workspace, '.http-forge'))) await auditCliWrite(workspace, entry, rejected);
}

export async function handleSchedule(args: string[]): Promise<void> {
  if (args[0] === '--help' || args[0] === '-h') {
    printUsage();
    return;
  }

  let suite: string | undefined;
  let environment: string | undefined;
  let cron = '0 */6 * * *'; // default: every 6 hours
  let workspace = process.env.HTTP_FORGE_WORKSPACE ?? '.';
  let output: string | undefined;
  let printCron = false;
  let reporter = 'junit';
  let reporterPath = 'test-results/api-results.xml';
  let exitCode = true;
  let format: string = 'github-actions';
  let mode: 'suite' | 'maintenance' = 'suite';
  let policy: string | undefined;
  let timeoutMinutes = 30;
  let jsonOutput = false;
  let dryRun = false;
  let expectedPreviewHash: string | undefined;
  let force = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--suite' || arg === '-s') && i + 1 < args.length) {
      suite = args[++i];
    } else if ((arg === '--env' || arg === '--environment') && i + 1 < args.length) {
      environment = args[++i];
    } else if (arg === '--cron' && i + 1 < args.length) {
      cron = args[++i];
    } else if (arg === '--workspace' && i + 1 < args.length) {
      workspace = args[++i];
    } else if ((arg === '--output' || arg === '-o') && i + 1 < args.length) {
      output = args[++i];
    } else if (arg === '--reporter' && i + 1 < args.length) {
      const spec = args[++i];
      const colonIdx = spec.indexOf(':');
      if (colonIdx !== -1) {
        reporter = spec.slice(0, colonIdx);
        reporterPath = spec.slice(colonIdx + 1);
      } else {
        reporter = spec;
      }
    } else if (arg === '--no-exit-code') {
      exitCode = false;
    } else if (arg === '--print-cron') {
      printCron = true;
      format = 'cron';
    } else if (arg === '--format' && i + 1 < args.length) {
      const f = args[++i];
      if (f === 'github-actions' || f === 'cron' || f === 'both') format = f;
    } else if (arg === '--mode' && i + 1 < args.length) {
      mode = args[++i] === 'maintenance' ? 'maintenance' : 'suite';
    } else if (arg === '--policy' && i + 1 < args.length) {
      policy = args[++i];
    } else if (arg === '--timeout-minutes' && i + 1 < args.length) {
      timeoutMinutes = Math.max(1, Number(args[++i]) || 30);
    } else if (arg === '--json') {
      jsonOutput = true;
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--preview-hash' && i + 1 < args.length) {
      expectedPreviewHash = args[++i];
    } else if (arg === '--force') {
      force = true;
    }
  }

  if (mode === 'maintenance') {
    if (!policy) {
      console.error('Error: --policy is required for --mode maintenance');
      printUsage();
      process.exit(2);
    }
    const outPath = output ?? `.github/workflows/http-forge-maintenance.yml`;
    const yaml = buildMaintenanceWorkflow(policy, workspace, cron, timeoutMinutes, reporterPath);
    const previewHash = previewHashOf({
      command: 'schedule',
      mode: 'maintenance',
      policy,
      outPath,
      cron,
      timeoutMinutes,
      yaml,
      existing: fileStateOf([outPath]),
    });
    const overwrites = findOverwrites([{ path: outPath, content: yaml }]);
    const audit = { tool: 'schedule', target: outPath, previewHash, expectedPreviewHash };
    if (expectedPreviewHash && expectedPreviewHash !== previewHash) {
      await auditSchedule(workspace, audit, true);
      console.error('Error: preview hash is stale; the generated workflow changed since the preview. Request a new preview.');
      process.exit(3);
    }
    if (dryRun) {
      if (jsonOutput) {
        process.stdout.write(JSON.stringify({
          preview: true,
          dryRun: true,
          mode: 'maintenance',
          workflow: outPath,
          policy,
          cron,
          timeoutMinutes,
          previewHash,
          overwrites,
          content: yaml,
        }, null, 2) + '\n');
      } else {
        console.log(`[dry-run] Would write maintenance workflow to: ${outPath}${overwrites.length ? ' (replaces an existing file; needs --force)' : ''}`);
        console.log(`previewHash: ${previewHash}`);
        console.log(yaml);
      }
      return;
    }
    guardOverwrites('schedule', overwrites, force);
    const dir = path.dirname(outPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(outPath, yaml, 'utf8');
    await auditSchedule(workspace, { ...audit, summary: overwrites.length ? 'replaced maintenance workflow' : 'wrote maintenance workflow' });
    if (jsonOutput) {
      process.stdout.write(JSON.stringify({
        mode: 'maintenance',
        workflow: outPath,
        policy,
        cron,
        timeoutMinutes,
        previewHash,
      }, null, 2) + '\n');
      return;
    }
    console.log(`\nMaintenance workflow written to: ${outPath}`);
    console.log('It runs only when the policy file has enabled:true and never auto-applies suite changes.');
    return;
  }

  if (!suite) {
    console.error('Error: --suite is required');
    printUsage();
    process.exit(2);
  }

  let cronCmd: string | undefined;
  if (printCron || format === 'cron' || format === 'both') {
    cronCmd = buildCronEntry(suite, environment, workspace, reporter, reporterPath, exitCode);
  }

  let workflowPath: string | undefined;
  let workflowYaml: string | undefined;
  if (format === 'github-actions' || format === 'both') {
    workflowYaml = buildGitHubActionsWorkflow(suite, environment, workspace, cron, reporter, reporterPath, exitCode);
    workflowPath = output ?? `.github/workflows/http-forge-${slugify(suite)}.yml`;
  }
  const previewHash = previewHashOf({
    command: 'schedule',
    mode: 'suite',
    suite,
    environment,
    cron,
    format,
    reporter,
    reporterPath,
    exitCode,
    workflowPath,
    workflowYaml,
    cronEntry: cronCmd,
    existing: workflowPath ? fileStateOf([workflowPath]) : {},
  });
  const overwrites = workflowPath && workflowYaml
    ? findOverwrites([{ path: workflowPath, content: workflowYaml }])
    : [];
  if (expectedPreviewHash && expectedPreviewHash !== previewHash) {
    await auditSchedule(workspace, { tool: 'schedule', target: workflowPath ?? suite, previewHash, expectedPreviewHash }, true);
    console.error('Error: preview hash is stale; the generated workflow changed since the preview. Request a new preview.');
    process.exit(3);
  }
  if (dryRun) {
    if (jsonOutput) {
      process.stdout.write(JSON.stringify({
        preview: true,
        dryRun: true,
        mode: 'suite',
        suite,
        environment,
        cron,
        format,
        workflow: workflowPath,
        cronEntry: cronCmd,
        previewHash,
        overwrites,
        content: workflowYaml,
      }, null, 2) + '\n');
    } else {
      if (cronCmd) {
        console.log('\n# Cron entry (add to crontab -e):');
        console.log(cronCmd);
      }
      if (workflowPath) console.log(`\n[dry-run] Would write workflow to: ${workflowPath}${overwrites.length ? ' (replaces an existing file; needs --force)' : ''}`);
      console.log(`previewHash: ${previewHash}`);
      if (workflowYaml) console.log(workflowYaml);
    }
    return;
  }

  guardOverwrites('schedule', overwrites, force);
  if (cronCmd && !jsonOutput) {
    console.log('\n# Cron entry (add to crontab -e):');
    console.log(cronCmd);
  }
  if (workflowPath && workflowYaml) {
    const dir = path.dirname(workflowPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(workflowPath, workflowYaml, 'utf8');
    await auditSchedule(workspace, { tool: 'schedule', target: workflowPath, previewHash, expectedPreviewHash, summary: overwrites.length ? 'replaced suite workflow' : 'wrote suite workflow' });
    if (!jsonOutput) {
      console.log(`\nGitHub Actions workflow written to: ${workflowPath}`);
      console.log(`\nNext steps:`);
      console.log(`  1. Commit ${workflowPath} to your repository`);
      console.log(`  2. Set any required secrets in GitHub → Settings → Secrets and variables → Actions`);
      console.log(`  3. The workflow runs on push and on the schedule: ${cron} (UTC)`);
    }
  }

  if (jsonOutput) {
    process.stdout.write(JSON.stringify({
      mode: 'suite',
      suite,
      environment,
      cron,
      format,
      workflow: workflowPath,
      cronEntry: cronCmd,
      previewHash,
    }, null, 2) + '\n');
  }
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function buildCronEntry(
  suite: string,
  environment: string | undefined,
  workspace: string,
  reporter: string,
  reporterPath: string,
  exitCode: boolean
): string {
  const parts = [
    'http-forge run-suite',
    `--workspace "${workspace}"`,
    `--suite "${suite}"`,
    environment ? `--environment "${environment}"` : '',
    `--reporter ${reporter}:${reporterPath}`,
    exitCode ? '--exit-code' : '',
  ].filter(Boolean);
  return `# HTTP Forge — ${suite}\n0 */6 * * *  cd /path/to/workspace && ${parts.join(' ')} >> /var/log/http-forge.log 2>&1`;
}

function buildGitHubActionsWorkflow(
  suite: string,
  environment: string | undefined,
  workspace: string,
  cron: string,
  reporter: string,
  reporterPath: string,
  exitCode: boolean
): string {
  const suiteSlug = slugify(suite);
  const artifactName = `http-forge-${suiteSlug}-results`;
  const envLine = environment ? `\n          HTTP_FORGE_ENV: ${environment}` : '';
  const envArg = environment ? `\n              --environment ${environment} \\` : '';
  const exitCodeArg = exitCode ? '\n              --exit-code \\' : '';

  return `# Generated by http-forge schedule — edit as needed
name: HTTP Forge — ${suite}

on:
  push:
    branches: [main, master]
  schedule:
    # ${cron} UTC — https://crontab.guru/#${cron.replace(/ /g, '_')}
    - cron: '${cron}'
  workflow_dispatch:

jobs:
  api-tests:
    name: Run API suite \\'${suite}\\'
    runs-on: ubuntu-latest

    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Install HTTP Forge CLI
        run: npm install -g @http-forge/cli

      - name: Run API suite
        run: |
          http-forge run-suite \\
              --workspace ${workspace} \\
              --suite "${suite}" \\${envArg}
              --reporter ${reporter}:${reporterPath} \\${exitCodeArg}
              --format json
        env:
          # Add secrets your collection needs, e.g.:
          # API_KEY: \${{ secrets.API_KEY }}
          HTTP_FORGE_WORKSPACE: ${workspace}${envLine}

      - name: Upload test results
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: ${artifactName}
          path: ${reporterPath}
          retention-days: 30
${reporter === 'junit' ? `
      - name: Publish test results
        if: always()
        uses: EnricoMi/publish-unit-test-result-action@v2
        with:
          files: ${reporterPath}
` : ''}`;
}

function buildMaintenanceWorkflow(policy: string, workspace: string, cron: string, timeoutMinutes: number, reportPath: string): string {
  return `# Generated by http-forge schedule --mode maintenance — review before committing
name: HTTP Forge — scheduled maintenance

on:
  schedule:
    - cron: '${cron}'
  workflow_dispatch:

jobs:
  maintain:
    name: Drift maintenance (report only, no auto-apply)
    runs-on: ubuntu-latest
    timeout-minutes: ${timeoutMinutes}
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
      - name: Install HTTP Forge CLI
        run: npm install -g @http-forge/cli
      - name: Run maintenance policy
        run: http-forge maintain --policy "${policy}" --workspace "${workspace}" --format json --report "${reportPath}"
        env:
          HTTP_FORGE_WORKSPACE: ${workspace}
      - name: Upload maintenance report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: http-forge-maintenance-report
          path: "${reportPath}"
          retention-days: 30
`;
}

function printUsage(): void {
  console.log(`
Usage: http-forge schedule [options]

Generate a CI/cron schedule configuration for running an HTTP Forge suite.

Required:
  -s, --suite <name>         Test suite name (or id/slug)

Options:
  --env, --environment <name> Environment to pass to the suite run
  --cron <expr>              Cron expression for scheduled runs (default: "0 */6 * * *")
  -o, --out <path>           Output file path (default: .github/workflows/http-forge-<suite>.yml)
  --reporter <spec>          Reporter to use, e.g. "junit:results/junit.xml" (default: junit)
  --no-exit-code             Do not fail the job on test assertion failures
  --format <type>            Output format: github-actions | cron | both (default: github-actions)
  --mode <mode>              suite | maintenance (default: suite)
  --policy <file>            Maintenance policy file (required for maintenance mode)
  --json                     Emit a machine-readable summary
  --timeout-minutes <n>      Job timeout for maintenance mode (default: 30)
  --print-cron               Print a cron entry to stdout (alias for --format cron)
  --dry-run                  Preview the workflow and print previewHash without writing
  --preview-hash <hash>      Apply only if the workflow and the file it replaces still match the preview
  --force                    Replace an existing workflow file whose content differs
  --workspace <path>         Workspace folder (default: \$HTTP_FORGE_WORKSPACE or cwd)

Exit codes: 0 written/previewed, 2 usage error, 3 stale preview or existing file (use --force).

Examples:
  # Generate a GitHub Actions workflow
  http-forge schedule --suite smoke-tests --env staging --cron "0 */6 * * *"

  # Generate both GitHub Actions workflow and cron entry
  http-forge schedule --suite regression --env prod --format both

  # Just print a cron entry
  http-forge schedule --suite smoke-tests --print-cron

  # Custom output path and JUnit reporter
  http-forge schedule --suite e2e --out .github/workflows/e2e-monitor.yml \\
    --reporter "junit:test-results/e2e.xml"
`);
}
