/** Diagnose a persisted suite run with the shared deterministic core classifiers. */

import {
  buildResultFileName,
  buildRunFailureClusters,
  buildRunFailureEvidencePage,
  classifyRunFailures,
  createNodeContainer,
  ResultStorageService,
  type FullResultDetails,
  type RunDiagnosticResult,
  type RunFailureEvidenceInput,
  type TestSuite,
} from '@http-forge/core';

interface DiagnoseOptions {
  workspace: string;
  runId?: string;
  suite?: string;
  output: 'json' | 'table';
  offset: number;
  limit: number;
  help: boolean;
  invalidOption?: string;
}

const MAX_FAILURES = 50;

function parseOptions(args: string[]): DiagnoseOptions {
  const options: DiagnoseOptions = {
    workspace: process.env.HTTP_FORGE_WORKSPACE ?? process.cwd(),
    output: 'table',
    offset: 0,
    limit: 50,
    help: false,
    invalidOption: undefined,
  };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--run-id' && args[index + 1]) options.runId = args[++index];
    else if (arg === '--suite' && args[index + 1]) options.suite = args[++index];
    else if (arg === '--workspace' && args[index + 1]) options.workspace = args[++index];
    else if (arg === '--offset' && args[index + 1]) options.offset = Math.floor(Math.max(0, Number(args[++index]) || 0));
    else if (arg === '--limit' && args[index + 1]) options.limit = Math.floor(Math.max(1, Math.min(MAX_FAILURES, Number(args[++index]) || MAX_FAILURES)));
    else if (arg === '--output' && (args[index + 1] === 'json' || args[index + 1] === 'table')) {
      options.output = args[++index] as DiagnoseOptions['output'];
    } else if (arg === '--agent' || arg === '--json') options.output = 'json';
  }
  return options;
}

function failedSummary(summary: { p?: boolean; af?: number; e?: string | null }): boolean {
  return summary.p === false || (summary.af ?? 0) > 0 || Boolean(summary.e);
}

function toDiagnosticInput(details: FullResultDetails): RunDiagnosticResult {
  return {
    requestId: details.requestId,
    name: details.name,
    iteration: details.iteration,
    passed: false,
    status: details.status,
    error: details.error,
    request: {
      url: details.request?.url ?? details.url,
      headers: details.request?.headers ?? {},
      body: details.request?.body,
    },
    response: {
      status: details.status,
      body: details.response?.body,
      headers: details.response?.headers,
    },
    duration: details.duration,
    assertions: (details.assertions ?? []).map((assertion) => ({
      name: assertion.name,
      passed: assertion.passed,
      message: assertion.message,
      status: assertion.status,
    })),
  };
}

function toEvidenceInput(details: FullResultDetails): RunFailureEvidenceInput {
  return {
    requestId: details.requestId,
    name: details.name,
    iteration: details.iteration,
    method: details.method,
    url: details.url,
    requestHeaders: details.request?.headers,
    requestBody: details.request?.body,
    status: details.status,
    duration: details.duration,
    headers: details.response?.headers,
    body: details.response?.body,
    failedTests: (details.assertions ?? [])
      .filter((assertion) => !assertion.passed)
      .map((assertion) => ({ name: assertion.name })),
  };
}

async function findRun(
  container: ReturnType<typeof createNodeContainer>,
  suiteLabel: string | undefined,
  runId: string,
) {
  const suites = await container.testSuite.getAllSuites();
  const normalizedLabel = suiteLabel?.toLowerCase();
  const matches = suites.filter((suite) => !normalizedLabel
    || suite.id === suiteLabel
    || suite.name.toLowerCase() === normalizedLabel);
  const storage = new ResultStorageService(container.config);
  for (const suite of matches) {
    const manifest = (await storage.listRuns(suite.id)).find((run) => run.runId === runId);
    if (manifest) return { suite, manifest, storage };
  }
  throw new Error(`No saved run "${runId}" was found${suiteLabel ? ` for suite "${suiteLabel}"` : ''}.`);
}

async function buildDiagnosis(
  suite: TestSuite,
  manifest: Awaited<ReturnType<ResultStorageService['getManifest']>>,
  storage: ResultStorageService,
  offset: number,
  limit: number,
) {
  const selectedSummaries = [];
  let failureIndex = 0;
  for (let page = 1; page <= manifest.totalIndexPages && selectedSummaries.length <= limit; page += 1) {
    const indexPage = await storage.getIndexPage(suite.id, manifest.runId, page);
    for (const summary of indexPage.summaries) {
      if (!failedSummary(summary)) continue;
      const currentFailureIndex = failureIndex;
      failureIndex += 1;
      if (currentFailureIndex < offset) continue;
      selectedSummaries.push(summary);
      if (selectedSummaries.length > limit) break;
    }
  }

  const shownSummaries = selectedSummaries.slice(0, limit);
  const resultDetails = await Promise.all(shownSummaries.map((summary) => storage.getResultDetails(
    suite.id,
    manifest.runId,
    buildResultFileName(summary.i, summary.it, summary.r),
  ).catch(() => undefined)));
  const details = resultDetails.filter((value): value is FullResultDetails => value !== undefined);
  const classifications = classifyRunFailures(details.map(toDiagnosticInput));
  const evidencePage = buildRunFailureEvidencePage(details.map(toEvidenceInput), limit);
  const evidenceIdByRequest = new Map<string, string>();
  details.forEach((detail, index) => {
    const evidence = evidencePage.evidence[index];
    if (evidence) evidenceIdByRequest.set(`${detail.requestId}\u0000${detail.iteration}`, evidence.evidenceId);
  });
  const hasMore = offset + shownSummaries.length < manifest.stats.failed;
  return {
    suite: { id: suite.id, name: suite.name },
    runId: manifest.runId,
    runStatus: manifest.status,
    summary: manifest.stats,
    diagnosed: classifications.length,
    evidence: evidencePage.evidence,
    evidencePage: {
      shown: evidencePage.shown,
      total: manifest.stats.failed,
      truncated: hasMore || evidencePage.truncated,
      offset,
    },
    clusters: buildRunFailureClusters(classifications, evidenceIdByRequest),
    diagnoses: classifications,
    truncated: hasMore || evidencePage.truncated,
    nextActions: hasMore ? [{
      command: `http-forge check diagnose --run-id ${manifest.runId} --suite ${suite.id} --offset ${offset + shownSummaries.length} --limit ${limit} --agent`,
      why: 'Fetch the next bounded page of failures from this saved run.',
    }] : [],
  };
}

function renderTable(result: Awaited<ReturnType<typeof buildDiagnosis>>): string {
  const lines = [
    `Diagnosis: ${result.suite.name} / ${result.runId} (${result.runStatus})`,
    `${result.diagnosed} failure(s) diagnosed; ${result.clusters.length} cluster(s).`,
  ];
  for (const cluster of result.clusters) {
    lines.push('', `${cluster.category} · ${cluster.confidence} confidence · ${cluster.failureCount} failure(s) · ${cluster.reasonCode}`);
    lines.push(`  ${cluster.nextAction}`);
    for (const request of cluster.affectedRequests) {
      lines.push(`  - ${request.requestName} (iteration ${request.iteration}) [${request.evidenceIds.join(', ')}]`);
    }
  }
  if (result.truncated) lines.push('', `Truncated: ${result.evidencePage.shown} of ${result.evidencePage.total} failures shown.`);
  return lines.join('\n');
}

function printUsage(): void {
  process.stdout.write([
    'Usage: http-forge check diagnose --run-id <id> [--suite <id|name>] [options]',
    '',
    'Alias: http-forge diagnose (deprecated).',
    '',
    'Options:',
    '  --workspace <path>  Workspace root (default: HTTP_FORGE_WORKSPACE or cwd)',
    '  --offset <n>         Skip this many failed requests (default: 0)',
    '  --limit <n>          Failures per page, capped at 50 (default: 50)',
    '  --format <format>   table | json (default: table)',
    '  --json              Short for --format json',
    '  --agent             Emit structured JSON for agent/CI consumption',
    '  --help              Show this help',
    '',
    'Exit codes: 0 no failed requests; 2 invalid arguments or missing run; 3 failures diagnosed.',
  ].join('\n') + '\n');
}

export async function handleDiagnose(args: string[]): Promise<void> {
  const options = parseOptions(args);
  if (options.help) {
    printUsage();
    return;
  }
  if (options.invalidOption) {
    console.error(`Error: invalid option or argument "${options.invalidOption}".`);
    process.exitCode = 2;
    return;
  }
  if (!options.runId) {
    console.error('Error: --run-id is required.');
    process.exitCode = 2;
    return;
  }

  const container = createNodeContainer(options.workspace);
  try {
    const { suite, manifest, storage } = await findRun(container, options.suite, options.runId);
    const result = await buildDiagnosis(suite, manifest, storage, options.offset, options.limit);
    process.stdout.write(options.output === 'json'
      ? `${JSON.stringify(result, null, 2)}\n`
      : `${renderTable(result)}\n`);
    process.exitCode = manifest.stats.failed > 0 ? 3 : 0;
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  } finally {
    for (const service of [container.testSuite, container.collection, container.environmentConfig, container.config]) {
      (service as { dispose?: () => void }).dispose?.();
    }
  }
}
