/** Validate a JSON response against an OpenAPI response schema (D-04). */

import * as fs from 'fs';
import * as path from 'path';
import { loadOpenApiSpecFile, validateResponseAgainstSpec } from '@http-forge/core';

interface Options {
  workspace: string;
  spec?: string;
  method?: string;
  path?: string;
  body?: string;
  bodyFile?: string;
  statusCode?: number;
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
    else if (arg === '--spec' && args[i + 1]) options.spec = args[++i];
    else if (arg === '--method' && args[i + 1]) options.method = args[++i];
    else if (arg === '--path' && args[i + 1]) options.path = args[++i];
    else if (arg === '--body' && args[i + 1]) options.body = args[++i];
    else if (arg === '--body-file' && args[i + 1]) options.bodyFile = args[++i];
    else if (arg === '--status' && args[i + 1]) options.statusCode = Number(args[++i]) || undefined;
    else if (arg === '--output' && (args[i + 1] === 'json' || args[i + 1] === 'table')) options.output = args[++i] as Options['output'];
    else if (arg === '--json') options.output = 'json';
  }
  return options;
}

function printUsage(): void {
  process.stdout.write([
    'Usage: http-forge check response --spec <file> --method <METHOD> --path <path> --body <json>|--body-file <file>',
    '',
    'Alias: http-forge validate-response (deprecated).',
    '',
    'Options:',
    '  --spec <file>       OpenAPI JSON/YAML spec path',
    '  --method <method>   HTTP method',
    '  --path <path>       Request path from the spec',
    '  --body <json>       Response JSON body (inline)',
    '  --body-file <file>  Response JSON body file',
    '  --status <code>     Optional response status code',
    '  --workspace <path>  Workspace root (default: cwd)',
    '  --format <fmt>      json | table (default: json)',
    '  --json              Short for --format json',
    '  --help              Show this help',
    '',
    'Exit codes: 0 valid, 2 invalid arguments or missing files, 3 invalid response.',
  ].join('\n') + '\n');
}

export async function handleValidateResponse(args: string[]): Promise<void> {
  const options = parse(args);
  if (options.help) {
    printUsage();
    return;
  }
  if (!options.spec || !options.method || !options.path || (!options.body && !options.bodyFile)) {
    console.error('Error: --spec, --method, --path and --body/--body-file are required.');
    process.exitCode = 2;
    return;
  }
  const specPath = path.isAbsolute(options.spec) ? options.spec : path.join(options.workspace, options.spec);
  try {
    const spec = await loadOpenApiSpecFile(specPath);
    const bodyText = options.bodyFile
      ? fs.readFileSync(path.isAbsolute(options.bodyFile) ? options.bodyFile : path.join(options.workspace, options.bodyFile), 'utf8')
      : options.body!;
    const result = validateResponseAgainstSpec(spec, {
      method: options.method,
      path: options.path,
      responseBody: bodyText,
      statusCode: options.statusCode,
    });
    if (options.output === 'json') {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    } else {
      process.stdout.write(
        `Contract validation: ${result.valid ? 'VALID' : 'INVALID'}\n` +
        (result.schemaPath ? `Schema: ${result.schemaPath}\n` : '') +
        result.errors.map((e) => `${e.path}: ${e.message}`).join('\n') +
        (result.truncated ? `\n… ${result.totalErrors - result.errors.length} more error(s) omitted` : '') + '\n',
      );
    }
    if (!result.valid) process.exitCode = 3;
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  }
}
