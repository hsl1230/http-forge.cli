import type { ViewArgs } from './types';

export function parseViewArgs(args: string[]): ViewArgs {
  const parsed: ViewArgs = {
    workspace: process.env.HTTP_FORGE_WORKSPACE ?? process.cwd(),
    host: '127.0.0.1',
    port: 4173,
    open: false,
    environment: process.env.HTTP_FORGE_ENV || undefined,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--collection' || arg === '-c') && i + 1 < args.length) {
      parsed.collectionRef = args[++i];
    } else if (arg === '--workspace' && i + 1 < args.length) {
      parsed.workspace = args[++i];
    } else if (arg === '--host' && i + 1 < args.length) {
      parsed.host = args[++i];
    } else if ((arg === '--port' || arg === '-p') && i + 1 < args.length) {
      parsed.port = Number(args[++i]) || 0;
    } else if (arg === '--env' || arg === '--environment') {
      if (i + 1 < args.length) parsed.environment = args[++i];
    } else if (arg === '--open') {
      parsed.open = true;
    }
  }

  return parsed;
}

export function printViewUsage(): void {
  process.stdout.write(`
Usage: http-forge view --collection <ref> [options]

Serve a collection as a local web viewer + request workbench. Select an
environment, edit query/header/body/variable overrides, and inspect structured
response status, headers, body, assertions, and raw JSON. Binds to loopback by
default; nothing is written to the collection.

Options:
  --collection <ref>    Collection id, slug, or name (required)
  --workspace <path>    Workspace folder (default: \$HTTP_FORGE_WORKSPACE or cwd)
  --host <host>         Bind host (default: 127.0.0.1)
  --port, -p <port>     Bind port (default: 4173; 0 picks a free port)
  --env <name>          Initial environment for the runner
  --open                Open the viewer in the default browser
  -h, --help            Show this help

Examples:
  http-forge view --collection "Payments API"
  http-forge view --collection payments --port 8080 --env staging --open

`);
}
