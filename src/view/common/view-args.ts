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
    } else if (arg === '--app') {
      parsed.open = true;
      parsed.openApp = true;
    } else if (arg === '--json') {
      parsed.json = true;
    }
  }

  return parsed;
}

export function printViewUsage(): void {
  process.stdout.write(`
Usage: http-forge view [options]

Serve the workspace as a local web viewer + request workbench. Every collection
is listed in the tree; the first one (or the one given with --collection) is
selected initially. Select an environment, edit query/header/body/variable
overrides, and inspect structured response status, headers, body, assertions,
and raw JSON. Binds to loopback by default.

Options:
  -c, --collection <ref> Initially selected collection (id, slug, or name;
                        defaults to the first collection in the workspace)
  --workspace <path>    Workspace folder (default: \$HTTP_FORGE_WORKSPACE or cwd)
  --host <host>         Bind host (default: 127.0.0.1)
  --port, -p <port>     Bind port (default: 4173; 0 picks a free port)
  --env, --environment <name> Initial environment for the runner
  --open                Open the viewer in the default browser
  --app                 Open the viewer as a standalone app window (Chrome --app mode)
  --json                Print startup metadata as JSON (server still runs)
  -h, --help            Show this help

Examples:
  http-forge view
  http-forge view --port 8080 --env staging --open
  http-forge view --collection "Payments API"

`);
}
