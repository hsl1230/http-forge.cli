import * as fs from 'fs';
import * as path from 'path';
import { createNodeContainer, ensureAgentsMdFile } from '@http-forge/core';
import { previewHashOf } from '../output/preview-hash';

type WorkspaceTemplate = 'default' | 'examples' | 'openapi';

export async function handleInit(args: string[]): Promise<void> {
  let workspace = process.cwd();
  let template: WorkspaceTemplate = 'default';
  let examples = false;
  let jsonOutput = false;
  let dryRun = false;
  let expectedPreviewHash: string | undefined;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--workspace' && i + 1 < args.length) workspace = args[++i];
    else if (args[i] === '--template' && i + 1 < args.length) template = parseTemplate(args[++i]);
    else if (args[i] === '--examples') examples = true;
    else if (args[i] === '--json') jsonOutput = true;
    else if (args[i] === '--dry-run') dryRun = true;
    else if (args[i] === '--preview-hash' && i + 1 < args.length) expectedPreviewHash = args[++i];
    else if (args[i] === '--help' || args[i] === '-h') {
      console.log(`
Usage: http-forge init [options]

Scaffold a new HTTP Forge workspace.

Options:
  --workspace <path>   Workspace folder (default: cwd)
  --template <name>    Template: default, examples, openapi (default: default)
  --examples           Include example collections and suites (same as --template examples)
  --dry-run            Preview without creating files and print previewHash
  --preview-hash <hash> Apply only if the workspace state still matches the preview
  --json               Emit a machine-readable summary
  -h, --help           Show this help
`);
      return;
    }
  }

  // --examples is a shorthand for the examples template.
  if (examples && template === 'default') template = 'examples';

  const forgeDir = path.join(workspace, '.http-forge');
  const assetsDir = path.join(workspace, '.http-forge', 'assets');
  const collectionsDir = path.join(assetsDir, 'collections');
  const environmentsDir = path.join(assetsDir, 'environments');
  const suitesDir = path.join(assetsDir, 'suites');
  const knowledgeDir = path.join(forgeDir, 'knowledge');
  const skillsDir = path.join(forgeDir, 'skills');

  const knownFiles = [
    'AGENTS.md',
    'assets/environments/dev.json',
    'assets/environments/_global.json',
    'knowledge/README.md',
    'skills/README.md',
  ].map((relative) => {
    const target = path.join(forgeDir, relative);
    return {
      relative,
      exists: fs.existsSync(target),
      content: fs.existsSync(target) ? fs.readFileSync(target, 'utf-8') : undefined,
    };
  });
  const previewHash = previewHashOf({
    command: 'init',
    workspace,
    template,
    examples,
    knownFiles,
  });
  if (expectedPreviewHash && expectedPreviewHash !== previewHash) {
    console.error('Error: preview hash is stale; the workspace state changed since the preview. Request a new preview.');
    process.exit(3);
  }
  if (dryRun) {
    if (jsonOutput) {
      process.stdout.write(JSON.stringify({
        preview: true,
        dryRun: true,
        workspace,
        template,
        examples: template === 'examples',
        openapiStarter: template === 'openapi' ? path.join(forgeDir, 'openapi', 'starter.json') : undefined,
        previewHash,
      }, null, 2) + '\n');
    } else {
      console.log(`[dry-run] Would initialize HTTP Forge workspace at: ${workspace}`);
      console.log(`  template: ${template}`);
      console.log(`  previewHash: ${previewHash}`);
    }
    return;
  }

  // Create directory structure
  for (const dir of [forgeDir, assetsDir, collectionsDir, environmentsDir, suitesDir, knowledgeDir, skillsDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Create AGENTS.md
  ensureAgentsMdFile(forgeDir);

  // Create default environment
  const devEnv = path.join(environmentsDir, 'dev.json');
  if (!fs.existsSync(devEnv)) {
    fs.writeFileSync(devEnv, JSON.stringify({
      $schema: 'https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/environment.schema.json',
      name: 'dev',
      variables: {
        base_url: 'http://localhost:3000',
      },
    }, null, 2), 'utf-8');
  }

  // Create global environment
  const globalEnv = path.join(environmentsDir, '_global.json');
  if (!fs.existsSync(globalEnv)) {
    fs.writeFileSync(globalEnv, JSON.stringify({
      $schema: 'https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/global-environment.schema.json',
      variables: {},
      defaultHeaders: {
        'Accept': 'application/json',
      },
    }, null, 2), 'utf-8');
  }

  // Create knowledge README
  const knowledgeReadme = path.join(knowledgeDir, 'README.md');
  if (!fs.existsSync(knowledgeReadme)) {
    fs.writeFileSync(knowledgeReadme, '# Business Knowledge\n\nDrop markdown files here to provide business context for AI agents.\n', 'utf-8');
  }

  // Create skills README
  const skillsReadme = path.join(skillsDir, 'README.md');
  if (!fs.existsSync(skillsReadme)) {
    fs.writeFileSync(skillsReadme, '# AI Agent Skills\n\nDrop markdown skill files here. Skills are reusable AI workflow templates.\nSee .http-forge/AGENTS.md for the skill format.\n', 'utf-8');
  }

  if (template === 'examples') {
    await seedExamples(workspace);
  } else if (template === 'openapi') {
    seedOpenApiTemplate(forgeDir);
  }

  if (jsonOutput) {
    process.stdout.write(JSON.stringify({
      initialized: true,
      workspace,
      template,
      paths: {
        agents: path.join(forgeDir, 'AGENTS.md'),
        collections: collectionsDir,
        environments: environmentsDir,
        suites: suitesDir,
        knowledge: knowledgeDir,
        skills: skillsDir,
      },
      examples: template === 'examples',
      openapiStarter: template === 'openapi' ? path.join(forgeDir, 'openapi', 'starter.json') : undefined,
      previewHash,
    }, null, 2) + '\n');
    return;
  }
  console.log(`HTTP Forge workspace initialized at: ${workspace}`);
  console.log(`  .http-forge/AGENTS.md  — AI agent guide`);
  console.log(`  assets/collections/     — collections`);
  console.log(`  assets/environments/    — environments (dev.json created)`);
  console.log(`  assets/suites/          — test suites`);
  console.log(`  .http-forge/knowledge/ — business context for AI`);
  if (template === 'examples') {
    console.log('  Example collection "Example API" and suite "Example Suite" created.');
  } else if (template === 'openapi') {
    console.log('  Starter OpenAPI spec created at .http-forge/openapi/starter.json');
  }
}

function parseTemplate(value: string): WorkspaceTemplate {
  const normalized = value.trim().toLowerCase();
  if (normalized === 'examples' || normalized === 'example') return 'examples';
  if (normalized === 'openapi') return 'openapi';
  return 'default';
}

/**
 * Seed a runnable example: one collection with two requests and one suite that
 * references the list request. Idempotent — an existing example is left alone.
 */
async function seedExamples(workspace: string): Promise<void> {
  const container = createNodeContainer(workspace);
  try {
    const collectionService = container.collection;

    let collection = collectionService
      .getAllCollections()
      .find((candidate) => candidate.name === 'Example API');

    if (!collection) {
      collection = await collectionService.createCollection('Example API');
      await collectionService.createRequest({
        collectionId: collection.id,
        name: 'List users',
        method: 'GET',
        url: '{{base_url}}/users',
      });
      await collectionService.createRequest({
        collectionId: collection.id,
        name: 'Create user',
        method: 'POST',
        url: '{{base_url}}/users',
        headers: [{ key: 'Content-Type', value: 'application/json', enabled: true }],
        body: { type: 'raw', format: 'json', content: JSON.stringify({ name: 'Ada' }, null, 2) },
      });
    }

    const suites = await container.testSuite.getAllSuites();
    if (suites.some((suite) => suite.name === 'Example Suite')) return;

    const requests = collection.items.filter((item) => item.type === 'request');
    const target =
      requests.find((item) => item.name === 'List users') ?? requests[0];
    if (!target) return;

    const suite = await container.testSuite.createSuite('Example Suite');
    suite.description = 'Runs the example List users request.';
    suite.nodes = [
      {
        type: 'request',
        request: {
          collectionId: collection.id,
          collectionName: collection.name,
          requestId: target.id,
          name: target.name,
          method: target.method ?? 'GET',
          folderPath: '',
        },
      },
    ];
    await container.testSuite.updateSuite(suite);
  } finally {
    container.dispose();
  }
}

/** Write a minimal OpenAPI 3.0 starter spec for the openapi template. */
function seedOpenApiTemplate(forgeDir: string): void {
  const openApiDir = path.join(forgeDir, 'openapi');
  const target = path.join(openApiDir, 'starter.json');
  if (fs.existsSync(target)) return;
  fs.mkdirSync(openApiDir, { recursive: true });
  const spec = {
    openapi: '3.0.3',
    info: { title: 'Starter API', version: '1.0.0' },
    servers: [{ url: 'http://localhost:3000' }],
    paths: {
      '/health': {
        get: {
          operationId: 'getHealth',
          summary: 'Health check',
          responses: {
            '200': {
              description: 'Service is healthy',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { status: { type: 'string', example: 'ok' } },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
  fs.writeFileSync(target, JSON.stringify(spec, null, 2), 'utf-8');
}
