/**
 * `http-forge proposals` — review AI proposals that MCP tools registered in
 * `.http-forge/proposals`, reject them, or apply a structural-improvement
 * proposal after reviewing its exact preview.
 *
 * Applying always requires the preview hash (a human or agent must have seen
 * the exact change), re-checks that the proposal file was not edited since it
 * was created, and binds the preview to the collection's current state.
 * Assertion-repair proposals are applied only from an MCP host with an
 * approval prompt; the CLI can list, show and reject them.
 */

import {
  applyStructuralSuggestions,
  createNodeContainer,
  diffLines,
  proposalHashOf,
  proposalRegistryDirectory,
  SharedProposalRegistry,
  type Collection,
  type SharedProposalRecord,
  type StructuralSuggestion,
} from '@http-forge/core';
import { CLI_EXIT_CODES } from '../output/cli-contract';
import { previewHashOf } from '../output/preview-hash';
import { auditCliWrite } from '../output/write-safety';

const KINDS = ['assertion_repair', 'structural_improvement'] as const;
const STATES = ['pending', 'applying', 'applied', 'rejected'] as const;
const MAX_DIFF_LINES = 200;

interface ProposalOptions {
  workspace: string;
  output: 'json' | 'table';
  kind?: string;
  state?: string;
  reason?: string;
  dryRun: boolean;
  previewHash?: string;
  positional: string[];
}

function parseOptions(args: string[]): ProposalOptions {
  const options: ProposalOptions = {
    workspace: process.env.HTTP_FORGE_WORKSPACE ?? process.cwd(),
    output: 'table',
    dryRun: false,
    positional: [],
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--workspace' && i + 1 < args.length) options.workspace = args[++i];
    else if (arg === '--output' && i + 1 < args.length) options.output = args[++i] === 'json' ? 'json' : 'table';
    else if (arg === '--json') options.output = 'json';
    else if (arg === '--kind' && i + 1 < args.length) options.kind = args[++i];
    else if (arg === '--state' && i + 1 < args.length) options.state = args[++i];
    else if (arg === '--reason' && i + 1 < args.length) options.reason = args[++i].slice(0, 300);
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--preview-hash' && i + 1 < args.length) options.previewHash = args[++i];
    else if (!arg.startsWith('--')) options.positional.push(arg);
  }
  return options;
}

function fail(message: string, code: number): never {
  console.error(`Error: ${message}`);
  process.exit(code);
}

function emit(options: ProposalOptions, data: unknown, table: () => string): void {
  if (options.output === 'json') process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
  else console.log(table());
}

/** The CLI reads proposals without the MCP runtime's crash recovery or pruning. */
function openRegistry(workspace: string): SharedProposalRegistry {
  return new SharedProposalRegistry({ directory: proposalRegistryDirectory(workspace), recover: false });
}

function summary(p: SharedProposalRecord) {
  return {
    id: p.id,
    kind: p.kind,
    state: p.state,
    target: p.target,
    preview: p.preview,
    proposalHash: p.proposalHash,
    createdAt: new Date(p.createdAt).toISOString(),
    updatedAt: new Date(p.updatedAt).toISOString(),
    ...(p.rejectionReason ? { rejectionReason: p.rejectionReason } : {}),
  };
}

function targetLabel(target: Record<string, unknown>): string {
  return String(target.collection ?? target.request ?? target.collectionId ?? target.requestId ?? JSON.stringify(target));
}

function nextActions(p: SharedProposalRecord): Array<{ command: string; why: string }> {
  if (p.state !== 'pending') return [];
  const actions = [{ command: `http-forge proposals reject ${p.id} --reason "<why>"`, why: 'Reject this proposal if it should not be applied.' }];
  if (p.kind === 'structural_improvement') {
    actions.unshift({ command: `http-forge proposals apply ${p.id} --dry-run`, why: 'Preview the exact change and get its previewHash.' });
  }
  return actions;
}

function getProposal(registry: SharedProposalRegistry, id: string | undefined): SharedProposalRecord {
  if (!id) fail('a proposal id is required.', CLI_EXIT_CODES.USAGE);
  const proposal = registry.get(id);
  if (!proposal) fail(`proposal "${id}" was not found. List them with "http-forge proposals list".`, CLI_EXIT_CODES.ERROR);
  return proposal;
}

function handleList(options: ProposalOptions): void {
  if (options.kind && !(KINDS as readonly string[]).includes(options.kind)) {
    fail(`--kind must be one of ${KINDS.join(', ')}.`, CLI_EXIT_CODES.USAGE);
  }
  if (options.state && !(STATES as readonly string[]).includes(options.state)) {
    fail(`--state must be one of ${STATES.join(', ')}.`, CLI_EXIT_CODES.USAGE);
  }
  const proposals = openRegistry(options.workspace).list({
    ...(options.kind ? { kind: options.kind as SharedProposalRecord['kind'] } : {}),
    ...(options.state ? { state: options.state as SharedProposalRecord['state'] } : {}),
  });
  emit(options, { proposals: proposals.map(summary), count: proposals.length }, () => {
    if (proposals.length === 0) return 'No proposals.';
    return proposals.map((p) => `${p.id}  ${p.kind}  ${p.state}  ${targetLabel(p.target)}\n    ${p.preview}`).join('\n');
  });
}

function handleGet(options: ProposalOptions): void {
  const proposal = getProposal(openRegistry(options.workspace), options.positional[0]);
  const actions = nextActions(proposal);
  emit(options, { ...proposal, ...summary(proposal), nextActions: actions }, () => [
    `${proposal.id} (${proposal.kind}) is ${proposal.state}`,
    `Target: ${targetLabel(proposal.target)}`,
    `Preview: ${proposal.preview}`,
    ...(proposal.rejectionReason ? [`Rejected: ${proposal.rejectionReason}`] : []),
    ...(proposal.diff?.length ? ['', ...proposal.diff.slice(0, MAX_DIFF_LINES)] : []),
    ...(actions.length ? ['', 'Next:', ...actions.map((a) => `  ${a.command}`)] : []),
  ].join('\n'));
}

async function handleReject(options: ProposalOptions): Promise<void> {
  const registry = openRegistry(options.workspace);
  const proposal = getProposal(registry, options.positional[0]);
  const rejected = registry.reject(proposal.id, options.reason);
  if (!rejected) fail(`proposal "${proposal.id}" is ${proposal.state}; only pending proposals can be rejected.`, CLI_EXIT_CODES.ERROR);
  await auditCliWrite(options.workspace, {
    tool: 'proposals reject',
    target: proposal.id,
    ...(options.reason ? { summary: options.reason } : {}),
  }, 'proposal-rejected');
  emit(options, { rejected: true, proposalId: proposal.id, state: rejected.state, ...(options.reason ? { reason: options.reason } : {}) },
    () => `Rejected ${proposal.id}.`);
}

function changedLines(before: Collection, after: Collection): string[] {
  return diffLines(JSON.stringify(before.items, null, 2), JSON.stringify(after.items, null, 2))
    .filter((hunk) => hunk.type !== 'same')
    .map((hunk) => `${hunk.type === 'added' ? '+' : '-'}${hunk.text}`);
}

/** Release the watchers a node container starts, so the process can exit. */
function disposeContainer(container: ReturnType<typeof createNodeContainer>): void {
  for (const service of [container.testSuite, container.collection, container.environmentConfig, container.config]) {
    (service as { dispose?: () => void }).dispose?.();
  }
}

async function handleApply(options: ProposalOptions): Promise<void> {
  const registry = openRegistry(options.workspace);
  const proposal = getProposal(registry, options.positional[0]);
  if (proposal.kind !== 'structural_improvement') {
    fail(
      `"${proposal.kind}" proposals are applied from an MCP host with an approval prompt (apply_assertion_repair); ` +
      'the CLI can list, show and reject them.',
      CLI_EXIT_CODES.ERROR,
    );
  }
  if (proposal.state !== 'pending') fail(`proposal "${proposal.id}" is ${proposal.state}; only pending proposals can be applied.`, CLI_EXIT_CODES.ERROR);
  if (proposalHashOf(proposal) !== proposal.proposalHash) {
    fail(`proposal "${proposal.id}" was modified after it was created; ask for a new proposal.`, CLI_EXIT_CODES.GATE_FAILED);
  }
  const collectionId = typeof proposal.target.collectionId === 'string' ? proposal.target.collectionId : '';
  const container = createNodeContainer(options.workspace);
  try {
    await applyWithContainer(options, registry, proposal, container, collectionId);
  } finally {
    disposeContainer(container);
  }
}

async function applyWithContainer(
  options: ProposalOptions,
  registry: SharedProposalRegistry,
  proposal: SharedProposalRecord,
  container: ReturnType<typeof createNodeContainer>,
  collectionId: string,
): Promise<void> {
  const collection = collectionId ? container.collection.getCollection(collectionId) : undefined;
  if (!collection) fail(`the proposal's collection "${targetLabel(proposal.target)}" was not found.`, CLI_EXIT_CODES.ERROR);

  const suggestions = (Array.isArray(proposal.artifact) ? proposal.artifact : []) as StructuralSuggestion[];
  const dry = JSON.parse(JSON.stringify(collection)) as Collection;
  const { applied, skipped } = applyStructuralSuggestions(dry, suggestions);
  const diff = changedLines(collection, dry);
  const previewHash = previewHashOf({
    command: 'proposals apply',
    proposalId: proposal.id,
    proposalHash: proposal.proposalHash,
    collection: previewHashOf(collection.items),
  });
  const audit = { tool: 'proposals apply', target: proposal.id, previewHash, expectedPreviewHash: options.previewHash };

  if (options.dryRun) {
    emit(options, {
      preview: true,
      proposalId: proposal.id,
      collection: collection.name,
      description: proposal.preview,
      applied,
      skipped,
      diff: diff.slice(0, MAX_DIFF_LINES),
      diffTruncated: diff.length > MAX_DIFF_LINES,
      previewHash,
      nextActions: [{ command: `http-forge proposals apply ${proposal.id} --preview-hash ${previewHash}`, why: 'Apply exactly this preview.' }],
    }, () => [
      `Proposal ${proposal.id}: ${proposal.preview}`,
      `Collection "${collection.name}": ${applied} change(s) would apply, ${skipped} skipped.`,
      '',
      ...diff.slice(0, MAX_DIFF_LINES),
      ...(diff.length > MAX_DIFF_LINES ? [`... ${diff.length - MAX_DIFF_LINES} more line(s)`] : []),
      '',
      `previewHash: ${previewHash}`,
      `Apply: http-forge proposals apply ${proposal.id} --preview-hash ${previewHash}`,
    ].join('\n'));
    return;
  }

  if (!options.previewHash) {
    await auditCliWrite(options.workspace, audit, 'preview-required');
    fail(`applying a proposal requires --preview-hash. Review it first: http-forge proposals apply ${proposal.id} --dry-run`, CLI_EXIT_CODES.GATE_FAILED);
  }
  if (options.previewHash !== previewHash) {
    await auditCliWrite(options.workspace, audit, 'stale-preview');
    fail('preview hash is stale; the proposal or the collection changed since the preview. Request a new preview.', CLI_EXIT_CODES.GATE_FAILED);
  }
  if (!registry.claim(proposal.id)) fail(`proposal "${proposal.id}" is no longer pending.`, CLI_EXIT_CODES.ERROR);

  const result = applyStructuralSuggestions(collection, suggestions);
  if (result.applied > 0) await container.collection.saveCollection(collection);
  registry.markApplied(proposal.id);
  await auditCliWrite(options.workspace, { ...audit, summary: `${result.applied} applied, ${result.skipped} skipped in ${collection.name}` });
  emit(options, { applied: result.applied, skipped: result.skipped, proposalId: proposal.id, collection: collection.name, previewHash },
    () => `Applied ${proposal.id} to "${collection.name}": ${result.applied} change(s), ${result.skipped} skipped.`);
}

function printUsage(): void {
  console.log(`
Usage: http-forge proposals <list|get|reject|apply> [options]

Review AI proposals that MCP tools saved in .http-forge/proposals.

Subcommands:
  list                     List proposals, newest first
  get <id>                 Show one proposal with its diff
  reject <id>              Reject a pending proposal
  apply <id>               Apply a pending structural-improvement proposal

Options:
  --kind <kind>            list: assertion_repair | structural_improvement
  --state <state>          list: pending | applying | applied | rejected
  --reason <text>          reject: why (kept with the proposal and in the audit log)
  --dry-run                apply: show the exact change and its previewHash; writes nothing
  --preview-hash <hash>    apply: required; apply only if the proposal and collection still match the preview
  --format json|table      Output format (default: table on a terminal, json when piped)
  --json                   Short for --format json
  --workspace <path>       Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  -h, --help               Show this help

Assertion-repair proposals are applied from an MCP host with an approval prompt;
the CLI can list, show and reject them. Rejections and applies are recorded in
.http-forge/audit/mutations.jsonl with source "cli".

Exit codes: 0 done, 1 proposal not found or not pending, 2 usage error,
3 preview hash missing or stale, or the proposal was modified after it was created.

Examples:
  http-forge proposals list --state pending
  http-forge proposals get structural_improvement-1a2b3c4d5e6f7a8b-1
  http-forge proposals apply structural_improvement-1a2b3c4d5e6f7a8b-1 --dry-run
  http-forge proposals apply structural_improvement-1a2b3c4d5e6f7a8b-1 --preview-hash <hash>
  http-forge proposals reject assertion_repair-0f1e2d3c4b5a6978-2 --reason "keeps the 404 check"
`);
}

export async function handleProposals(args: string[]): Promise<void> {
  const [sub, ...rest] = args;
  if (!sub || sub === '--help' || sub === '-h') {
    printUsage();
    return;
  }
  const options = parseOptions(rest);
  switch (sub) {
    case 'list': handleList(options); return;
    case 'get': handleGet(options); return;
    case 'reject': await handleReject(options); return;
    case 'apply': await handleApply(options); return;
    default:
      fail(`unknown proposals subcommand "${sub}". Use list, get, reject or apply.`, CLI_EXIT_CODES.USAGE);
  }
}
