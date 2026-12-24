/**
 * HTTP Forge CLI
 *
 * Command-line interface for HTTP Forge runtime operations.
 *
 *   http-forge run collection <name>
 *   http-forge run suite <name>
 *   http-forge run request <name> --collection <ref>
 *   http-forge run folder <path> --collection <ref>
 *   http-forge mcp start --port 3100
 */

import {
  handleArchitect,
  handleCapture,
  handleCopyAs,
  handleDiscover,
  handleDocs,
  handleDrift,
  handleDiagnose,
  handleInventory,
  handleEnv,
  handleEnvImport,
  handleGenerate,
  handleGenerateCollection,
  handleGenerateCollectionFromDiscovery,
  handleGenerateSuite,
  handleGenerateWorkflow,
  handleLaunch,
  handleList,
  handleMcpGroup,
  handleQa,
  handleRefreshAgentsMd,
  handleGenerateAiAgent,
  handleGenerateAiConfig,
  handleReleaseNotes,
  handleRunGroup,
  handleReview,
  handleSchedule,
  handleSuggestEnv,
  handleValidateResponse,
  handleMaintain,
  handleView,
  handleInit,
  handleGenerateFromHar,
  handleMockServer,
  handleSkills,
  handleCompletion,
  handleMetrics,
  handleProposals
} from './commands';

import { enforceCliProfile, enforcePreviewRequirement, normalizeCliArgs, validateCliArgs, warnDeprecated } from './output/cli-contract';
import { shouldWrapAgentOutput, startAgentCapture } from './output/cli-agent-envelope';
import * as fs from 'fs';
import * as path from 'path';

function getCliVersion(): string {
  try {
    const packageJsonPath = path.resolve(__dirname, '..', 'package.json');
    return JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8')).version;
  } catch {
    return 'unknown';
  }
}

export async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args[0] === '--version' || args[0] === '-v' || args[0] === 'version') {
    console.log(getCliVersion());
    process.exit(0);
  }

  if (args.length === 0) {
    printUsage();
    process.exit(0);
  }

  const command = args[0];
  const rawSubArgs = args.slice(1);
  if (command === '--help' || command === '-h') {
    printUsage();
    process.exit(0);
  }
  const subArgs = normalizeCliArgs(command, rawSubArgs);
  const validationError = validateCliArgs(command, subArgs);
  if (validationError) {
    console.error(`Error: ${validationError}`);
    process.exit(2);
  }

  if (subArgs.includes('--version')) {
    console.log(getCliVersion());
    process.exit(0);
  }

  if (command !== 'help' && subArgs.some((arg) => arg === '--help' || arg === '-h')) {
    await handleHelp([command, ...subArgs.filter((arg) => !isHelpFlag(arg))]);
    return;
  }

  enforceCliProfile(command, rawSubArgs);
  enforcePreviewRequirement(command, rawSubArgs);

  const agentCapture = shouldWrapAgentOutput(command, rawSubArgs)
    ? startAgentCapture(command, rawSubArgs)
    : undefined;

  try {
    switch (command) {
      case 'mcp':
        if (isHelpFlag(subArgs[0])) {
          await handleMcpGroup(['--help']);
          break;
        }
        await handleMcpGroup(subArgs);
        break;

      case 'run':
        if (isHelpFlag(subArgs[0])) {
          await handleRunGroup(['--help']);
          break;
        }
        await handleRunGroup(subArgs);
        break;

      case 'copy-as':
        if (isHelpFlag(subArgs[0])) {
          await handleCopyAs(['--help']);
          break;
        }
        await handleCopyAs(subArgs);
        break;

      case 'list':
        if (isHelpFlag(subArgs[0])) {
          await handleList(['--help']);
          break;
        }
        await handleList(subArgs);
        break;

      case 'env':
        if (isHelpFlag(subArgs[0])) {
          await handleEnv(['--help']);
          break;
        }
        if (subArgs[0] === 'list') {
          warnDeprecated('env list', 'list environments');
          await handleList(['environments', ...subArgs.slice(1)]);
          break;
        }
        if (subArgs[0] === 'suggest') {
          await handleSuggestEnv(subArgs.slice(1));
          break;
        }
        if (subArgs[0] === 'import') {
          await handleEnvImport(subArgs.slice(1));
          break;
        }
        await handleEnv(subArgs);
        break;

      case 'generate-collection':
        warnDeprecated('generate-collection', 'generate collection');
        await handleGenerateCollectionFromDiscovery(subArgs);
        break;

      case 'generate':
        await handleGenerateGroup(subArgs);
        break;

      case 'check':
        await handleCheckGroup(subArgs);
        break;

      case 'help':
        await handleHelp(subArgs);
        break;

      case 'completion':
        handleCompletion(subArgs);
        break;

      case 'metrics':
        await handleMetrics(subArgs);
        break;

      case 'proposals':
        await handleProposals(subArgs);
        break;

      case 'import': {
        const importTarget = subArgs[0];
        const importArgs = subArgs.slice(1);

        if (!importTarget || importTarget === '--help' || importTarget === '-h') {
          printImportUsage();
          process.exit(0);
        }

        if (importTarget === 'collection') {
          await handleGenerateCollection(importArgs);
          break;
        }

        if (importTarget === 'env' || importTarget === 'environment') {
          await handleEnvImport(importArgs);
          break;
        }

        console.error(`Unknown import target: ${importTarget}`);
        printImportUsage();
        process.exit(2);
        break;
      }

      case 'suggest-env':
        warnDeprecated('suggest-env', 'env suggest');
        await handleSuggestEnv(subArgs);
        break;

      case 'architect':
        if (isHelpFlag(subArgs[0])) {
          await handleArchitect(['--help']);
          break;
        }
        await handleArchitect(subArgs);
        break;

      case 'init':
        if (isHelpFlag(subArgs[0])) {
          await handleInit(['--help']);
          break;
        }
        await handleInit(subArgs);
        break;

      case 'mock':
        if (isHelpFlag(subArgs[0])) {
          await handleMockServer(['--help']);
          break;
        }
        await handleMockServer(subArgs);
        break;

      case 'skills':
        if (isHelpFlag(subArgs[0])) {
          await handleSkills(['--help']);
          break;
        }
        if (subArgs[0] === 'list') {
          warnDeprecated('skills list', 'list skills');
          await handleList(['skills', ...subArgs.slice(1)]);
          break;
        }
        await handleSkills(subArgs);
        break;

      case 'generate-from-har':
        warnDeprecated('generate-from-har', 'import collection --har');
        await handleGenerateFromHar(subArgs);
        break;

      case 'discover':
        if (isHelpFlag(subArgs[0])) {
          await handleDiscover(['--help']);
          break;
        }
        await handleDiscover(subArgs);
        break;

      case 'inventory':
        if (isHelpFlag(subArgs[0])) {
          await handleInventory(['--help']);
          break;
        }
        await handleInventory(subArgs);
        break;

      case 'capture':
        if (isHelpFlag(subArgs[0])) {
          await handleCapture(['--help']);
          break;
        }
        await handleCapture(subArgs);
        break;

      case 'docs':
        if (isHelpFlag(subArgs[0])) {
          await handleDocs(['--help']);
          break;
        }
        await handleDocs(subArgs);
        break;

      case 'view':
        if (isHelpFlag(subArgs[0])) {
          await handleView(['--help']);
          break;
        }
        await handleView(subArgs);
        break;

      case 'generate-suite':
        warnDeprecated('generate-suite', 'generate suite');
        await handleGenerateSuite(subArgs);
        break;

      case 'generate-workflow':
        warnDeprecated('generate-workflow', 'generate workflow');
        await handleGenerateWorkflow(subArgs);
        break;

      case 'drift':
        warnDeprecated('drift', 'check drift');
        await handleDrift(subArgs);
        break;

      case 'qa':
        warnDeprecated('qa', 'check qa');
        await handleQa(subArgs);
        break;

      case 'refresh-agents-md':
      case 'ensure-workspace':
        warnDeprecated(command, 'generate ai-agent');
        await handleRefreshAgentsMd(subArgs);
        break;

      case 'generate-ai-agent':
        warnDeprecated('generate-ai-agent', 'generate ai-agent');
        await handleGenerateAiAgent(subArgs);
        break;

      case 'generate-ai-config':
        warnDeprecated('generate-ai-config', 'generate ai-config');
        await handleGenerateAiConfig(subArgs);
        break;

      case 'review':
        warnDeprecated('review', 'check review');
        await handleReview(subArgs);
        break;

      case 'diagnose':
        warnDeprecated('diagnose', 'check diagnose');
        await handleDiagnose(subArgs);
        break;

      case 'validate-response':
        warnDeprecated('validate-response', 'check response');
        await handleValidateResponse(subArgs);
        break;

      case 'maintain':
        warnDeprecated('maintain', 'check maintain');
        await handleMaintain(subArgs);
        break;

      case 'release-notes':
        if (isHelpFlag(subArgs[0])) {
          await handleReleaseNotes(['--help']);
          break;
        }
        await handleReleaseNotes(subArgs);
        break;

      case 'schedule':
        if (isHelpFlag(subArgs[0])) {
          await handleSchedule(['--help']);
          break;
        }
        await handleSchedule(subArgs);
        break;

      case 'launch':
        if (isHelpFlag(subArgs[0])) {
          await handleLaunch(['--help']);
          break;
        }
        await handleLaunch(subArgs);
        break;

      case '-h':
        printUsage();
        process.exit(0);
        break;

      default:
        console.error(`Unknown command: ${command}`);
        printUsage();
        process.exit(2);
    }
  } catch (error) {
    console.error('Error:', (error as Error).message);
    process.exit(1);
  } finally {
    agentCapture?.flush();
  }
}

async function handleGenerateGroup(args: string[]): Promise<void> {
  const sub = args[0];
  if (!sub || isHelpFlag(sub)) {
    printGenerateGroupHelp();
    return;
  }
  const rest = args.slice(1);
  switch (sub) {
    case 'collection':
      await handleGenerateCollectionFromDiscovery(rest);
      break;
    case 'suite':
      await handleGenerateSuite(rest);
      break;
    case 'workflow':
      await handleGenerateWorkflow(rest);
      break;
    case 'client':
      await handleGenerate(rest);
      break;
    case 'docs':
      await handleDocs(rest);
      break;
    case 'ai-agent':
      await handleGenerateAiAgent(rest);
      break;
    case 'ai-config':
      await handleGenerateAiConfig(rest);
      break;
    default:
      warnDeprecated('generate', 'generate client');
      await handleGenerate(args);
  }
}

async function handleCheckGroup(args: string[]): Promise<void> {
  const sub = args[0];
  if (!sub || isHelpFlag(sub)) {
    printCheckGroupHelp();
    return;
  }
  const rest = args.slice(1);
  switch (sub) {
    case 'qa':
      await handleQa(rest);
      break;
    case 'review':
      await handleReview(rest);
      break;
    case 'diagnose':
      await handleDiagnose(rest);
      break;
    case 'drift':
      await handleDrift(rest);
      break;
    case 'maintain':
      await handleMaintain(rest);
      break;
    case 'response':
    case 'validate-response':
      await handleValidateResponse(rest);
      break;
    default:
      console.error(`Unknown check subcommand: "${sub}". Valid: qa, review, diagnose, drift, maintain, response`);
      process.exit(2);
  }
}

async function handleHelp(args: string[]): Promise<void> {
  const target = args[0];
  if (!target) {
    printUsage();
    return;
  }
  if (target === 'help') {
    console.log(`
Usage: http-forge help [command] [subcommand]

Show general help or help for a specific command/subcommand.

Examples:
  http-forge help
  http-forge help run
  http-forge help run collection
  http-forge help env get
  http-forge help generate collection
`);
    return;
  }
  const rest = args.slice(1);

  const generateHelp: Record<string, (args: string[]) => Promise<void>> = {
    collection: handleGenerateCollectionFromDiscovery,
    suite: handleGenerateSuite,
    workflow: handleGenerateWorkflow,
    client: handleGenerate,
    docs: handleDocs,
    'ai-agent': handleGenerateAiAgent,
    'ai-config': handleGenerateAiConfig,
  };
  const checkHelp: Record<string, (args: string[]) => Promise<void>> = {
    qa: handleQa,
    review: handleReview,
    diagnose: handleDiagnose,
    drift: handleDrift,
    maintain: handleMaintain,
    response: handleValidateResponse,
    'validate-response': handleValidateResponse,
  };

  if (target === 'generate') {
    const handler = generateHelp[rest[0] ?? ''];
    if (handler) await handler(['--help']);
    else printGenerateGroupHelp();
    return;
  }
  if (target === 'check') {
    const handler = checkHelp[rest[0] ?? ''];
    if (handler) await handler(['--help']);
    else printCheckGroupHelp();
    return;
  }
  if (target === 'env' && rest[0] === 'suggest') {
    await handleSuggestEnv(['--help']);
    return;
  }
  if (target === 'env' && rest[0] === 'import') {
    await handleEnvImport(['--help']);
    return;
  }
  if (target === 'import') {
    if (rest[0] === 'collection') {
      await handleGenerateCollection(['--help']);
      return;
    }
    if (rest[0] === 'env' || rest[0] === 'environment') {
      await handleEnvImport(['--help']);
      return;
    }
    printImportGroupHelp();
    return;
  }

  if (target === 'run') {
    if (rest[0]) printRunSubcommandHelp(rest[0]);
    else await handleRunGroup(['--help']);
    return;
  }
  if (target === 'list') {
    if (rest[0]) printListSubcommandHelp(rest[0]);
    else await handleList(['--help']);
    return;
  }
  if (target === 'env') {
    if (rest[0]) printEnvSubcommandHelp(rest[0]);
    else await handleEnv(['--help']);
    return;
  }
  if (target === 'mcp') {
    if (rest[0]) printMcpSubcommandHelp(rest[0]);
    else await handleMcpGroup(['--help']);
    return;
  }
  if (target === 'skills') {
    if (rest[0]) printSkillsSubcommandHelp(rest[0]);
    else await handleSkills(['--help']);
    return;
  }

  const commandHelp: Record<string, (args: string[]) => Promise<void>> = {
    architect: handleArchitect,
    capture: handleCapture,
    'copy-as': handleCopyAs,
    discover: handleDiscover,
    docs: handleDocs,
    init: handleInit,
    inventory: handleInventory,
    launch: handleLaunch,
    mock: handleMockServer,
    schedule: handleSchedule,
    'release-notes': handleReleaseNotes,
    view: handleView,
    'validate-response': handleValidateResponse,
    review: handleReview,
    diagnose: handleDiagnose,
    maintain: handleMaintain,
    qa: handleQa,
    drift: handleDrift,
    'suggest-env': handleSuggestEnv,
    'generate-from-har': handleGenerateFromHar,
    'generate-ai-agent': handleGenerateAiAgent,
    'generate-ai-config': handleGenerateAiConfig,
    'refresh-agents-md': handleRefreshAgentsMd,
    'ensure-workspace': handleRefreshAgentsMd,
    'generate-collection': handleGenerateCollectionFromDiscovery,
    'generate-suite': handleGenerateSuite,
    'generate-workflow': handleGenerateWorkflow,
    completion: handleCompletion,
    metrics: handleMetrics,
    proposals: handleProposals,
  };
  const handler = commandHelp[target];
  if (!handler) {
    console.error(`Unknown command: ${target}`);
    process.exit(2);
  }
  await handler(['--help']);
}

function printGenerateGroupHelp(): void {
  console.log(`
Usage: http-forge generate <type> [options]

Types:
  collection   Discover endpoints from source and create requests
  suite        Generate a .suite.json from discovered endpoints
  workflow     Generate a workflow-chain suite
  client       Generate typed API clients from collections
  docs         Generate static HTML docs for a collection
  ai-agent     Refresh the AI agent guide (formerly refresh-agents-md)
  ai-config    Generate AI tool shims (formerly generate-ai-config)

Examples:
  http-forge generate collection --path ./backend --collection "My API"
  http-forge generate suite --path ./backend --collection "My API"
  http-forge generate client --input ./collections --out ./clients
  http-forge generate ai-agent --apply
  http-forge generate ai-config --tool claude --apply

Run "http-forge help generate <type>" for command-specific options.
`);
}

function printListSubcommandHelp(sub: string): void {
  const base = `
Options:
  --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  --format json|table Output format (default: json)
  --json              Short for --format json
  -h, --help          Show this help`;
  const scoped = `
Options:
  --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  --collection <ref>  Collection name, slug, or id (required)
  --folder <path>     Filter to a folder path
  --format json|table Output format (default: json)
  --json              Short for --format json
  -h, --help          Show this help`;
  const usage: Record<string, [string, string, string]> = {
    collections: ['http-forge list collections', 'List all collections (id, name, description, request count).', base],
    suites: ['http-forge list suites', 'List all test suites (id, name, request count, iterations).', base],
    environments: ['http-forge list environments', 'List all environments (name, active, variable count).', base],
    requests: ['http-forge list requests --collection <ref>', 'List requests in a collection.', scoped],
    folders: ['http-forge list folders --collection <ref>', 'List folders in a collection.', scoped],
    skills: ['http-forge list skills', 'List AI agent skills from .http-forge/skills/.', base],
  };
  const entry = usage[sub];
  if (!entry) {
    console.error(`Unknown list subcommand: "${sub}". Valid: collections, suites, environments, requests, folders, skills`);
    process.exit(2);
  }
  console.log(`
Usage: ${entry[0]} [options]

${entry[1]}
${entry[2]}
`);
}

function printEnvSubcommandHelp(sub: string): void {
  if (sub === 'list') {
    console.error('Deprecated: "env list" is deprecated; use "list environments" instead.');
    printListSubcommandHelp('environments');
    return;
  }
  if (sub === 'import') {
    console.log(`
Usage: http-forge env import --postman <file> [options]

Import a Postman environment JSON export.

Options:
  --postman <file>    Postman environment JSON file (required)
  --env <name>        Target environment name override
  --environment <name> Same as --env (long form)
  --overwrite         Replace target env variables if it already exists
  --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  --format json|table Output format (default: json)
  --json              Short for --format json
  -h, --help          Show this help
`);
    return;
  }
  if (sub === 'suggest') {
    console.log(`
Usage: http-forge env suggest --collection <ref> [options]

Detect hardcoded values and suggest (or apply) environment variables.
Use "http-forge help env suggest" for the full option list.
`);
    return;
  }
  if (sub === 'get') {
    console.log(`
Usage: http-forge env get <name> [options]

Show all variables for an environment.

Arguments:
  <name>                Environment name (case-insensitive)

Options:
  --workspace <path>    Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  --format json|table   Output format (default: json)
  --json                Short for --format json
  --no-values           Omit variable values (show only key names)
  -h, --help            Show this help
`);
    return;
  }
  if (sub === 'set' || sub === 'unset') {
    const setHelp = sub === 'set'
      ? `Usage: http-forge env set <env> <key> <value>
   or: http-forge env set <env> <key>=<value>

Permanently write a variable to the env JSON file.

Arguments:
  <env>                 Target environment name
  <key>                 Variable name
  <value>               New value (or <key>=<value> as one argument)`
      : `Usage: http-forge env unset <env> <key>

Remove a variable from the env JSON file.

Arguments:
  <env>                 Target environment name
  <key>                 Variable name to remove`;
    console.log(`
${setHelp}

Options:
  --workspace <path>    Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  --json                Accepted for compatibility; output is always JSON
  --dry-run             Preview the change and print its previewHash without writing
  --preview-hash <hash> Apply only if it still matches the previewed change
  -h, --help            Show this help

Output is always JSON.
`);
    return;
  }
  console.error(`Unknown env subcommand: "${sub}". Valid: list, get, set, unset, import, suggest`);
  process.exit(2);
}

function printRunSubcommandHelp(sub: string): void {
  const envOptions = `  --env <name>          Environment to activate (default: $HTTP_FORGE_ENV)
  --environment <name>  Same as --env (long form)
  --workspace <path>    Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)`;
  const outputOptions = `  --var <KEY=VALUE>     Override a variable (repeatable)
  --include <field>     Extra output fields
  --reporter <spec>     Generate a report: html, junit, or name:path
  --format json|table   Display format (default: json)
  --json                Short for --format json
  --agent               Shared redacted/bounded envelope
  --detail <level>      summary (drop heavy bodies/results) or full
  --offset <num>        Zero-based offset for paging failed requests
  --limit <num>         Page size for failed requests (default 50, max 200)
  -h, --help            Show this help`;
  const executionOptions = `  --iterations <num>    Number of iterations
  --concurrency <num>   Parallel virtual users
  --stop-on-error       Stop on first failure
  --delay <ms>          Delay between requests
  --exit-code           Exit 3 when any assertion fails`;

  const details: Record<string, [string, string, string]> = {
    collection: [
      'http-forge run collection <name|slug|id> [options]',
      'Run all requests in a collection. <name|slug|id> resolves the target collection.',
      `  --collection <ref>    Alternative to the positional collection name/slug/id
${envOptions}\n${executionOptions}\n${outputOptions}`,
    ],
    suite: [
      'http-forge run suite <name|id> [options]',
      'Run a test suite (accepts name or id).',
      `  --suite <name|id>     Alternative to the positional suite name/id
  --suites <a,b>        Run multiple suites by name/id
  --all-suites          Run all non-temporary suites
  --suite-folder <path> Run suites under a folder
${envOptions}\n${executionOptions}\n${outputOptions}`,
    ],
    request: [
      'http-forge run request <name|slug|id> --collection <ref> [options]',
      'Run a single request (collection is required).',
      `  --collection <ref>    Collection name, slug, or id (required)
  --request <ref>       Alternative to the positional request name/slug/id
  --folder <path>       Folder scope for resolving the request
${envOptions}\n  --var <KEY=VALUE>     Override a variable (repeatable)
  --include <field>     Extra output fields
  --reporter <spec>     Generate a report: html, junit, or name:path
  --format json|table   Display format (default: json)
  --json                Short for --format json
  --agent               Shared redacted/bounded envelope
  --detail <level>      summary (drop heavy bodies/results) or full
  --offset <num>        Zero-based offset for paging failed requests
  --limit <num>         Page size for failed requests (default 50, max 200)
  -h, --help            Show this help`,
    ],
    folder: [
      'http-forge run folder <path|slug|id> --collection <ref> [options]',
      'Run requests under a folder (collection is required).',
      `  --collection <ref>    Collection name, slug, or id (required)
  --folder <path>       Alternative to the positional folder path/slug/id
  --no-recursive        Only run immediate children
${envOptions}\n${executionOptions}\n${outputOptions}`,
    ],
  };
  const entry = details[sub];
  if (!entry) {
    console.error(`Unknown run type: "${sub}". Valid: collection, suite, request, folder`);
    process.exit(2);
  }
  console.log(`
Usage: ${entry[0]}

${entry[1]}

Options:
${entry[2]}
`);
}

function printMcpSubcommandHelp(sub: string): void {
  if (!['start', 'stop', 'status'].includes(sub)) {
    console.error(`Unknown mcp action: "${sub}". Valid: start, stop, status`);
    process.exit(2);
  }
  console.log(`
Usage: http-forge mcp ${sub} [options]

${sub === 'start' ? 'Start the MCP server.' : sub === 'stop' ? 'Stop the MCP server for the workspace.' : 'Show MCP server status.'}

Options:
  --port <num>        Port to listen on (overrides mcp.port in config)
  --host <addr>       Host to bind to (default: 127.0.0.1; start/status)
  --workspace <path>  Workspace folder (default: current directory)
  -h, --help          Show this help
`);
}

function printSkillsSubcommandHelp(sub: string): void {
  if (sub === 'list') {
    console.error('Deprecated: "skills list" is deprecated; use "list skills" instead.');
    printListSubcommandHelp('skills');
    return;
  }
  if (sub === 'run') {
    console.log(`
Usage: http-forge skills run <name> [options]

Print a skill's content (by name or relative path) from .http-forge/skills/.

Arguments:
  <name>                Skill name or relative path (e.g. "generate-tests")

Options:
  --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  -h, --help          Show this help
`);
    return;
  }
  console.error(`Unknown skills subcommand: "${sub}". Valid: list, run`);
  process.exit(2);
}

function printImportGroupHelp(): void {
  console.log(`
Usage: http-forge import <collection|env> [options]

Targets:
  collection   Import a collection from curl, Postman, OpenAPI, or HAR
  env          Import a Postman environment JSON file

Examples:
  http-forge import collection --curl "curl https://api.example.com/users"
  http-forge import collection --postman ./MyCollection.postman_collection.json
  http-forge import collection --openapi ./openapi.yaml --name "Payments API"
  http-forge import collection --har ./capture.har --name "Session Traces"
  http-forge import env --postman ./MyEnv.postman_environment.json --env staging

Run "http-forge help import collection" or "http-forge help import env" for options.
`);
}

function printCheckGroupHelp(): void {
  console.log(`
Usage: http-forge check <type> [options]

Types:
  qa         Discover, generate, run and optionally AI-review a collection gate
  review     Review persisted run results
  diagnose   Deterministically diagnose a failed suite run
  drift      Detect source drift against a stored scan/index
  maintain   Run maintenance as a report-only workflow (or with --apply)
  response   Validate a response body against an OpenAPI spec

Examples:
  http-forge check qa --path ./backend --collection "My API" --base-url http://localhost:3000
  http-forge check diagnose --run-id <id> --agent
  http-forge check review --run-results results.json --exit-code
  http-forge check response --spec openapi.yaml --method GET --path /users --body-file body.json

Run "http-forge help check <type>" for command-specific options.
`);
}

function printUsage(): void {
  console.log(`
HTTP Forge CLI

USAGE:
  http-forge <command> [options]

GLOBAL OPTIONS:
  --version, -v       Print the CLI version and exit
  --workspace, -w <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  --json              Short for --format json (machine-readable commands)
  --format <fmt>      Output format: json | table | markdown (command-dependent)
  --out <path>        Output file/directory where supported
  --agent             Wrap machine-readable output in the shared agent envelope
  --detail summary|full  Agent envelope detail (default: summary)
  --profile <name>    Capability profile: full | read-only | preview-required
                      (read-only blocks writes; preview-required requires
                      --preview-hash only for non-deterministic apply flows).
                      HTTP_FORGE_CLI_PROFILE sets the ceiling; --profile can
                      only narrow it. A guardrail, not a security boundary.
  --force             Replace existing files whose content differs (write commands)
  --help, -h          Show help for a command; also "http-forge help <command>"

EXIT CODES:
  0 success | 1 runtime error | 2 usage/config error
  3 check/gate failed (including a stale --preview-hash or a refused overwrite)

COMMANDS:
  generate <type>         Generate collections, suites, clients, docs or AI shims
                          Types: collection, suite, workflow, client, docs, ai-agent, ai-config
  check <type>            Run a quality/check command
                          Types: qa, review, diagnose, drift, maintain, response
  import <target>         Import collections and environment files
  help [command]          Show general or command-specific help
  completion <shell>      Print bash/zsh/fish completion script
  metrics                 Show local opt-in AI-loop counts
  proposals <action>      Review AI proposals: list, get, reject, apply (structural)

  DEPRECATED ALIASES (still work, but print a warning; use the canonical form):
    generate-collection      -> generate collection
    generate-suite           -> generate suite
    generate-workflow        -> generate workflow
    generate (legacy codegen)-> generate client
    suggest-env              -> env suggest
    env list                 -> list environments
    skills list              -> list skills
    qa                       -> check qa
    review                   -> check review
    diagnose                 -> check diagnose
    drift                    -> check drift
    maintain                 -> check maintain
    validate-response        -> check response
    refresh-agents-md        -> generate ai-agent
    ensure-workspace         -> generate ai-agent
    generate-ai-agent        -> generate ai-agent
    generate-ai-config       -> generate ai-config
    generate-from-har        -> import collection --har

  run <type> [name]       Execute requests
    Types:
      collection <name>   Run all requests in a collection
      suite <name>        Run a test suite (accepts name or id)
      request <name>      Run a single request (also needs --collection)
      folder <path>       Run requests under a folder (also needs --collection)
    Options:
      --env <name>        Environment (default: $HTTP_FORGE_ENV or dev)
      --environment <name> Same as --env (long form)
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
      --collection <ref>  Collection for 'request' and 'folder' types
      --folder <path>     Scope to a folder (for 'request'); slash-separated
      --no-recursive      Run only immediate children (for 'folder' type)
      --var <KEY=VALUE>   Override a variable (repeatable; highest priority)
      --iterations <num>  Number of iterations (default: 1)
      --concurrency <num> Parallel virtual users (default: 1)
      --stop-on-error     Stop on first failure
      --delay <ms>        Delay between requests in milliseconds
      --include <field>   Extra output fields (repeatable):
                            collection/suite/folder: perRequest, failedOnly, consoleOutput
                            request:                 headers, cookies, tests, consoleOutput
      --reporter <spec>   Generate a report (repeatable): html, junit, or name:path
                            --reporter html
                            --reporter junit:results/junit.xml
      --exit-code         Exit 3 when any assertion fails (for CI)
      --format <fmt>      Output format: json or table (default: json)
      --json              Short for --format json

  mcp <action>            Manage MCP server lifecycle
    Actions:
      start               Start MCP server
      stop                Stop MCP server
      status              Show MCP server status
    Options:
      --port <num>        Port override (otherwise uses mcp.port from .http-forge/http-forge.config.json)
      --host <addr>       Host to bind to (default: 127.0.0.1)
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)

  launch [options] [path] Launch HTTP Forge (web workbench by default)
    By default, starts the local web workbench (same as "http-forge view")
    and opens it in the browser.
    Options:
      --vscode            Use the VS Code launcher instead of the web workbench
      --test              [VS Code] Isolated "HTTP Forge" profile
      --dev               [VS Code] "Default" profile (all extensions)
      --both              [VS Code] Launch both profiles side by side
      --examples          Clone http-forge.examples and open it (viewer by
                          default; VS Code test profile with --vscode)
                          Aliases: --with-examples, --clone-examples
      --collection <ref>  Initially selected collection (viewer)
      --workspace <path>  Workspace folder (viewer)
      --env <name>        Initial runner environment (viewer)
      --host <host>       Viewer bind host (default 127.0.0.1)
      --port, -p <port>   Viewer bind port (default 4173)
      --no-open           Do not open the browser (viewer)
      --help              Show launcher help

  copy-as                 Print a request as a code snippet
    Required:
      --collection <ref>  Collection (id, slug, or name)
      --request <ref>     Request (id, slug, or name)
      --lang <name>       Target language: curl, fetch, python
    Optional:
      --folder <path>     Scope resolution to this folder
      --env <name>        Environment to resolve variables against
      --environment <name> Same as --env (long form)
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)

  list <subcommand>       List workspace resources
    Subcommands:
      collections         List all collections (id, name, request count)
      suites              List all test suites (id, name, request count)
      environments        List all environments (name, active, variable count)
      requests            List requests in a collection (requires --collection)
      folders             List folders in a collection (requires --collection)
      skills              List AI agent skills from .http-forge/skills/
    Options:
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
      --collection <ref>  Collection reference (required for 'requests' and 'folders')
      --folder <path>     Scope to a sub-folder (for 'requests' and 'folders')
      --format <fmt>      Output format: json or table (default: json)
      --json              Short for --format json

  env <subcommand>        Manage environment variables
    Subcommands:
      list                (deprecated) use "list environments"
      get <name>          Show all variables for an environment
      set <env> <k> <v>   Permanently write a variable to the env JSON file
      unset <env> <key>   Remove a variable from the env JSON file
      import --postman <file>  Import a Postman environment JSON export
      suggest --collection <ref>  Suggest environment variables from hardcoded values
    Options:
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
      --format <fmt>      Output format for list/get: json or table (default: json)
      --json              Short for --format json
      --no-values         Omit values in 'get' (show only key names)
      --dry-run           Preview set/unset and print a previewHash without writing
      --preview-hash <hash> Apply set/unset only if it still matches the preview

  generate client         Generate typed TypeScript API clients from HTTP Forge collections
    Required:
      --input / -i <path>   HTTP Forge collections folder
      --out / -o <path>     Output folder for generated TypeScript clients
    Options:
      --collection / -c     Generate a single collection only
      --request / -r        Generate a single request (e.g. my-api/get-user)
      --overwrite           Overwrite existing generated files
      --types-only          Emit type definitions only, no runtime functions
      --no-barrel           Skip index.ts barrel file generation
      --json                Emit a machine-readable summary
  generate                (deprecated) use "generate client"
  generate-collection     (deprecated) use "generate collection"
  generate-suite          (deprecated) use "generate suite"
  generate-workflow       (deprecated) use "generate workflow"

  import <target>         Import collections and environment files
    Targets:
      collection          Import a collection from curl, Postman, OpenAPI, or HAR
      env                 Import a Postman environment JSON file
    collection options:
      --curl <cmd>        curl command string (quote the whole thing)
      --postman <file>    Postman Collection v2.x JSON file
      --openapi <file>    OpenAPI 3.0 spec file (.json / .yaml / .yml)
      --har <file>        HAR 1.2 archive file (.har)
      --name <name>       Collection name (default: derived from source)
      --env <name>        write detected vars (curl) or create env (openapi)
      --environment <name> Same as --env (long form)
      --create-envs       openapi: create environments from server URLs
      --ai                Enhance collection with AI
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
      --format <fmt>      Output format: json or table (default: json)
      --json              Short for --format json
    env options:
      --postman <file>    Postman environment JSON file
      --env <name>        Target environment name override
      --environment <name> Same as --env (long form)
      --overwrite         Replace target env variables if it already exists
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
      --format <fmt>      Output format: json or table (default: json)
      --json              Short for --format json
    Examples:
      http-forge import collection --postman ./MyApi.postman_collection.json
      http-forge import env --postman ./MyEnv.postman_environment.json --env staging --overwrite

  suggest-env             (deprecated) use "env suggest" — detect hardcoded values and suggest env vars
    Required:
      --collection <ref>  Collection name, slug, or id
    Options:
      --apply             Replace values in collection + write to environment
      --env <name>        Target environment for --apply (default: active env)
      --ai                Use AI detection (needs OPENAI_API_KEY or ANTHROPIC_API_KEY)
      --min-occurrences   Only suggest values in at least N requests (default: 1)
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
      --format <fmt>      Output format: json or table (default: json)

  architect               Design a complete API from a natural-language intent
    Options:
      --name <name>       Collection/API name (default: from the designed spec)
      --base-url <url>    Base URL for the designed API (default: http://localhost:3000)
      --env <name>        Environment name to create with the server URL (optional)
      --apply             Persist the suite and write byproduct files
      --flow-out <path>   Write the legacy .flow.js artifact (requires --apply)
      --docs-out <path>   Write the generated markdown docs (requires --apply)
      --openapi-out <path> Write the round-trip OpenAPI document (requires --apply)
      --format <fmt>      Output format: json or table (default: json)
    Examples:
      http-forge architect "I need a shopping cart"
      http-forge architect "a todo list" --apply --flow-out ./todo.flow.js --docs-out ./todo.md

  discover                Scan a backend project from source code and list endpoints
    Options:
      --path <path>       Project root to scan (default: $HTTP_FORGE_WORKSPACE or cwd)
      --framework <name>  Restrict to one framework (express, nestjs, fastify,
                          lambda, spring, fastapi; default: all)
      --format <fmt>      Output format: json or table (default: json)

  inventory <build|add|list> Build or inspect a source-agnostic API inventory
    Build/add options:
      --path <path>       Source-code project root (default: workspace)
      --collection <ref>  Include an existing collection (id, slug, or name)
      --openapi <file|url> Include an OpenAPI spec
      --har <file>        Include a HAR 1.2 capture
      --curl <command>    Include an inline cURL request
      --graphql <file>    Include GraphQL operations from a document
      --graphql-endpoint <url> GraphQL endpoint URL (default: /graphql)
      --name <name>       Collection name for OpenAPI/HAR/cURL/GraphQL sources
      --out <file>        Write the inventory JSON snapshot
    List options:
      --inventory <file>  Inventory JSON file (default: .http-forge/inventory.json)
    Common options:
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
      --format <fmt>      Output format: json or table (default: json)

  capture                 Record browser traffic into a HAR file (needs Playwright)
    Options:
      --url <url>          Page URL to open (required)
      --out <file>         Output HAR file (default: capture.har)
      --headed             Show the browser window
      --interactive        Keep the browser open until Enter is pressed
      --wait <ms>          Wait after page load (default: 1000)
      --timeout <ms>       Navigation timeout (default: 30000)
      --all                Keep all requests (default: API requests only)
      --filter <text>      Keep only requests whose URL contains <text>
      --generate           Also import the capture as a collection with assertions
      --run                Run the generated collection after import (implies --generate)
      --name, -n <name>    Collection name for --generate (default: "Captured API")
      --playwright-path <dir> Explicit node_modules directory containing Playwright
      --executable-path <file> Explicit Chromium executable (advanced)
      --workspace <path>   Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)

  docs                    Generate static HTML documentation for a collection
    Options:
      --collection <ref>  Collection id, slug, or name (required)
      --out <dir>         Output directory (default: .http-forge/docs/<collection>)
      --title <title>     Page title (default: collection name)
      --generated-at <iso> Optional generation timestamp
      --check             Verify docs are current without writing (CI)
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)

  view                    Serve a collection as a local web viewer + runner
    Options:
      --collection <ref>  Collection id, slug, or name (required)
      --host <host>       Bind host (default: 127.0.0.1)
      --port, -p <port>   Bind port (default: 4173; 0 picks a free port)
      --env <name>        Environment used by the runner
      --open              Open the viewer in the default browser
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)

  generate-suite          (deprecated) use "generate suite" — generate a runnable test suite
    Options:
      --path <path>       Project root to scan (default: $HTTP_FORGE_WORKSPACE or cwd)
      --collection <ref>  Target collection (id or name; default: first collection)
      --base-url <url>    Base URL to prefix discovered paths
      --dry-run           Preview without creating requests or saving
      --assert-body-schema Also assert JSON array response bodies
      --run               Execute the generated suite after saving
      --flow-out <path>   Write the legacy .flow.js artifact to this file
      --format <fmt>      Output format: json or table (default: json)

  generate-workflow       (deprecated) use "generate workflow" — generate a workflow-chain suite
    Options:
      --path <path>       Project root to scan (default: $HTTP_FORGE_WORKSPACE or cwd)
      --collection <ref>  Target collection (id or name; default: first collection)
      --dry-run           Preview without creating requests or saving
      --format <fmt>      Output format: json or table (default: json)

  drift                   (deprecated) use "check drift" — detect source drift
    Options:
      --path <path>       Project root to check (default: $HTTP_FORGE_WORKSPACE or cwd)
      --stored-git-hash <sha>  Git HEAD from a prior scan (enables git-based drift)
      --stored-scanned-at <iso> Scan time from a prior scan (mtime-based drift)
      --format <fmt>      Output format: json or table (default: json)

  qa                      (deprecated) use "check qa" — one-shot API quality gate
    Options:
      --path <path>       Project root to scan (default: $HTTP_FORGE_WORKSPACE or cwd)
      --collection <ref>  Target collection (id, slug, or name; default: first)
      --base-url <url>    Running server to execute against (required unless --dry-run)
      --env <name>        Environment for variable resolution (default: selected)
      --variables <json>  Extra variables as a JSON object (e.g. '{"TOKEN":"abc"}')
      --framework <name>  Restrict discovery (express, nestjs, fastify, lambda,
                          spring, fastapi; default: all)
      --dry-run           Preview the plan without creating requests or running
      --ai-assertions     Propose LLM-written assertions after the run (advisory only)
      --assert-body-schema Also assert JSON array response bodies
      --fail-on-drift     Exit 3 when the project moved since the stored scan
      --stored-git-hash <sha> Git HEAD from a prior scan (enables git-based drift)
      --stored-scanned-at <iso> Scan time from a prior scan (mtime-based drift)
      --report <path>     Write the full JSON report to this file
      --format <fmt>      Output format: json or table (default: table)
    Exit codes: 0 pass/dry-run, 2 infra/usage error, 3 gate failure (assertions or drift)

  refresh-agents-md       (deprecated) use "generate ai-agent" — refresh .http-forge/AGENTS.md
  ensure-workspace        (deprecated) use "generate ai-agent"
    Options:
      --workspace <path>  Workspace root (default: $HTTP_FORGE_WORKSPACE or cwd)
      --apply             Back up to AGENTS.md.bak and write the latest template
      --format <fmt>      Output format: json or table (default: json)

  generate-ai-agent       (deprecated) use "generate ai-agent"
    Options:
      --workspace <path>  Workspace root (default: $HTTP_FORGE_WORKSPACE or cwd)
      --apply             Back up to AGENTS.md.bak and write the latest template
      --refresh           Alias for --apply
      --format <fmt>      Output format: json or table (default: json)

  generate-ai-config      (deprecated) use "generate ai-config" — create AI shim files
    Options:
      --tool <name>       claude | copilot | opencode | cursor | all (default: all)
      --workspace <path>  Workspace root (default: $HTTP_FORGE_WORKSPACE or cwd)
      --apply             Write the shim files (default: status only)
      --format <fmt>      Output format: json or table (default: json)

  review                  (deprecated) use "check review" — review persisted run results
    Options:
      --run-results <file>     JSON with run results ({ allResults } or a bare array)
      --suite <id|name>        Optional suite context for the review
      --severity <level>       CI gate bar: error | warn | info (default: error)
      --exit-code              Exit 3 when findings at/above --severity exist
      --slow-response-ms <n>   Slow-response threshold in ms (default: 2000)
      --format <fmt>           Output format: json | table | markdown (default: json)

  diagnose                (deprecated) use "check diagnose" — classify failures from a persisted run
    Options:
      --run-id <id>            Saved run ID (required)
      --suite <id|name>        Restrict run lookup to one suite
      --workspace <path>       Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
      --offset <n>             Skip failed requests (default: 0)
      --limit <n>              Failures per page, capped at 50 (default: 50)
      --agent                  Emit structured JSON for agent/CI consumption
      --format <fmt>           Output format: json or table (default: table)
    Exit codes: 0 no failed requests, 2 invalid args or missing run, 3 failures diagnosed

  release-notes            Layer 6 docs byproduct: derive release notes from git history
    Options:
      --path <root>       Project root (default: cwd)
      --from <ref>        Lower bound (exclusive); default = beginning of history
      --to <ref>          Upper bound (inclusive); default = HEAD
      --format <fmt>      Output format: markdown | json (default: markdown)

  schedule                Generate a CI schedule config for running a test suite
    Required:
      --suite <name>      Test suite name (or id/slug)
    Options:
      --env <name>        Environment to pass to the suite run
      --cron <expr>       Cron schedule expression (default: "0 */6 * * *")
      --out <path>        Output file path (default: .github/workflows/http-forge-<suite>.yml)
      --reporter <spec>   Reporter spec, e.g. "junit:results/junit.xml" (default: junit)
      --no-exit-code      Do not fail the job on assertion failures
      --format <type>     github-actions | cron | both (default: github-actions)
      --print-cron        Print cron entry to stdout (alias for --format cron)
      --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)

  init                    Scaffold a new HTTP Forge workspace
    Options:
      --workspace <path>  Workspace folder (default: cwd)
      --template <name>   Template: default | examples | openapi (default: default)
      --examples          Include example collection + suite (same as --template examples)

  mock                    Start a local mock server (collection, OpenAPI, or intent)
    Options:
      --collection <ref>  Collection name or ID to mock
      --spec <file>       OpenAPI spec file (JSON/YAML) to mock (via AI)
      --intent <text>     Describe the API to mock (via AI)
      --ai                Use AI to generate realistic bodies for --collection
      --port <number>     Port to listen on (default: 3001)
      --workspace <path>  Workspace folder (default: cwd)
      --json              Print resolved routes as JSON and exit

  skills [list|run <name>]  List or print workspace skills ("list" deprecated; use "list skills")

  generate-from-har       (deprecated) use "import collection --har"
    Captures matching existing requests are recorded as history; unmatched
    captures are created in the new collection.
    Options:
      --har <path>        Path to the HAR file (required)
      --name, --collection <name> Collection name (default: "Generated from HAR")
      --assertions        Derive post-response assertions from observed responses
      --workspace <path>  Workspace folder (default: cwd)

EXAMPLES:
  http-forge mcp start --port 3100
  http-forge mcp status
  http-forge mcp stop
  http-forge launch
  http-forge launch --dev
  http-forge launch --both /path/to/workspace
  http-forge run collection "my-api" --env dev
  http-forge run request "Get Users" --collection "my-api" --env production
  http-forge run request "Get Users" --collection "my-api" --folder Auth --include tests
  http-forge run collection "my-api" --env dev --include perRequest
  http-forge run collection "my-api" --env prod --var BASE_URL=https://api.example.com --var API_KEY=$API_KEY
  http-forge run folder "Auth/Login" --collection "my-api" --env dev --include perRequest
  http-forge run folder Users --collection "my-api" --no-recursive --include report
  http-forge run suite "smoke-tests" --iterations 3 --include failedOnly --format json
  http-forge run suite "smoke-tests" --env staging --var TOKEN=$CI_TOKEN
  http-forge run suite "smoke-tests" --reporter junit:results/junit.xml --exit-code
  http-forge run suite "smoke-tests" --reporter html --reporter junit:results/junit.xml --exit-code
  http-forge run suite "load-test" --concurrency 10 --iterations 5
  http-forge copy-as --collection my-api --request get-users --lang curl
  http-forge copy-as --collection my-api --request "Create User" --lang python
  http-forge list collections
  http-forge list suites --format table
  http-forge list environments --workspace /path/to/workspace
  http-forge list requests --collection my-api --format table
  http-forge list requests --collection my-api --folder Auth
  http-forge list folders --collection my-api
  http-forge list environments
  http-forge env get staging
  http-forge env get staging --format table
  http-forge env set staging BASE_URL https://staging.example.com
  http-forge env set staging API_KEY=my-secret-key
  http-forge env unset staging OLD_VAR
  http-forge import env --postman ./MyEnv.postman_environment.json
  http-forge import env --postman ./MyEnv.postman_environment.json --env staging --overwrite
  http-forge generate client -i ./collections -o ./api-clients
  http-forge generate client -i ./collections -o ./api-clients -c forgerock-login
  http-forge generate client -i ./collections -o ./api-clients -r forgerock-login/login-request
  http-forge generate client -i ./collections -o ./api-clients --overwrite --types-only
  http-forge import collection --curl "curl https://api.example.com/users"
  http-forge import collection --curl "curl -X POST -H 'Authorization: Bearer sk-abc' https://api.example.com/v1/users -d '{\"name\":\"Alice\"}'" --env dev
  http-forge import collection --postman ./MyCollection.postman_collection.json
  http-forge import collection --openapi ./openapi.yaml --name "Payments API" --create-envs --env staging
  http-forge import collection --har ./capture.har --name "Session Traces"
  http-forge env suggest --collection my-api --format table
  http-forge env suggest --collection my-api --apply --env staging
  http-forge schedule --suite smoke-tests --env staging
  http-forge schedule --suite regression --env prod --cron "0 2 * * *" --format both

NOTES:
  Collection, request, and folder references accept an id, a slug, or a display
  name. Resolution tries id, then slug, then name, and stops at the first match.
  If a name matches multiple items, the command lists the candidates and exits
  non-zero — pass the id or slug to disambiguate.

  Set HTTP_FORGE_WORKSPACE and HTTP_FORGE_ENV in your shell profile to avoid
  repeating --workspace and --env on every command.

OPTIONS:
  --help, -h              Show this help message
`);
}

function printImportUsage(): void {
  console.log(`
Usage: http-forge import <target> [options]

Targets:
  collection              Import a collection from curl, Postman, or OpenAPI
  env                     Import a Postman environment JSON file

collection options:
  --curl <cmd>            curl command string (quote the whole thing)
  --postman <file>        Postman Collection v2.x JSON file
  --openapi <file>        OpenAPI 3.0 spec file (.json / .yaml / .yml)
  --name <name>           Collection name (default: derived from source)
  --env <name>            write detected vars (curl) or create env (openapi)
  --create-envs           openapi: create environments from server URLs
  --ai                    Enhance collection with AI
  --workspace <path>      Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  --format <fmt>          Output format: json or table (default: json)
  --json                  Short for --format json

env options:
  --postman <file>        Postman environment JSON file
  --env <name>            Target environment name override
  --overwrite             Replace target env variables if it already exists
  --workspace <path>      Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  --format <fmt>          Output format: json or table (default: json)
  --json                  Short for --format json
  -h, --help              Show this help

Examples:
  http-forge import collection --postman ./MyApi.postman_collection.json
  http-forge import collection --openapi ./openapi.yaml --create-envs --env staging
  http-forge import env --postman ./MyEnv.postman_environment.json
  http-forge import env --postman ./MyEnv.postman_environment.json --env staging --overwrite
`);
}

function isHelpFlag(arg?: string): boolean {
  return arg === '--help' || arg === '-h';
}
