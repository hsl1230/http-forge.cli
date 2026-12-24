/**
 * MCP server management commands.
 *
 * Handles both the legacy `mcp-server` command and the new `mcp` command group:
 *   http-forge mcp-server start --port 3100
 *   http-forge mcp start --port 3100       ← new shorter alias
 *   http-forge mcp stop
 *   http-forge mcp status
 */

import { createMcpRuntime, createNodeContainer, DEFAULT_CONFIG } from '@http-forge/core';
import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';

// ────────────────────────────────────────────────────────
// State persistence (written under configured cache directory)
// ────────────────────────────────────────────────────────

interface McpServerState {
  pid: number;
  host: string;
  port: number;
  workspace: string;
  startedAt: string;
}

const MCP_STATE_FILENAME = 'mcp-server.json';
const DEFAULT_MCP_PORT = (() => {
  const port = DEFAULT_CONFIG.mcp?.port ?? 3100;
  return Math.min(65535, Math.max(1, Math.floor(port)));
})();

interface McpSettings {
  cacheDir: string;
  port: number;
}

function resolveMcpSettings(workspace: string): McpSettings {
  const fallback: McpSettings = {
    cacheDir: path.resolve(workspace, path.dirname(DEFAULT_CONFIG.storage.history)),
    port: DEFAULT_MCP_PORT,
  };

  let container: any;
  try {
    container = createNodeContainer(workspace);
    const historyPath = path.resolve(container.config.getHistoryPath());
    const configuredPort = container.config.getMcpConfig?.().port;
    const port = typeof configuredPort === 'number' && Number.isFinite(configuredPort)
      ? Math.min(65535, Math.max(1, Math.floor(configuredPort)))
      : fallback.port;
    return { cacheDir: path.dirname(historyPath), port };
  } catch {
    // Ignore config read failures and fall back to core default cache directory.
  } finally {
    try { container?.dispose?.(); } catch { /* best-effort */ }
  }

  return fallback;
}

function probeHttpForgeMcpServer(host: string, port: number, timeoutMs = 1000): Promise<boolean> {
  const probeHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
  return new Promise((resolve) => {
    const req = http.get({ host: probeHost, port, path: '/health', timeout: timeoutMs }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          resolve(false);
          return;
        }
        try {
          const parsed = JSON.parse(body) as { status?: unknown; port?: unknown };
          resolve(parsed.status === 'ok' && typeof parsed.port === 'number');
        } catch {
          resolve(false);
        }
      });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.on('error', () => resolve(false));
  });
}

function writeMcpState(filePath: string, state: McpServerState): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
}

function readMcpState(filePath: string): McpServerState | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as McpServerState;
  } catch {
    return null;
  }
}

function removeMcpState(filePath: string): void {
  if (fs.existsSync(filePath)) fs.rmSync(filePath, { force: true });
}

function isPidAlive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

function parseMcpServerArgs(args: string[]): {
  action: 'start' | 'stop' | 'status';
  port?: number;
  host: string;
  workspace: string;
} {
  let action: 'start' | 'stop' | 'status' = 'start';
  let port: number | undefined;
  let host = '127.0.0.1';
  let workspace = process.cwd();

  let i = 0;
  if (args[0] === 'start' || args[0] === 'stop' || args[0] === 'status') {
    action = args[0];
    i = 1;
  }

  for (; i < args.length; i++) {
    if (args[i] === '--port' && i + 1 < args.length) {
      port = parseInt(args[++i], 10);
    } else if (args[i] === '--host' && i + 1 < args.length) {
      host = args[++i];
    } else if (args[i] === '--workspace' && i + 1 < args.length) {
      workspace = args[++i];
    }
  }

  return { action, port, host, workspace };
}

// ────────────────────────────────────────────────────────
// Command handlers
// ────────────────────────────────────────────────────────

/**
 * http-forge mcp-server [start|stop|status] [--port N] [--host H] [--workspace P]
 * http-forge mcp       [start|stop|status] [--port N] [--host H] [--workspace P]
 */
export async function handleMcpServer(args: string[]): Promise<void> {
  const { action, port, host, workspace } = parseMcpServerArgs(args);
  const settings = resolveMcpSettings(workspace);
  const stateFile = path.join(settings.cacheDir, MCP_STATE_FILENAME);
  const effectivePort = port ?? settings.port;
  const probeHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;

  if (action === 'status') {
    const state = readMcpState(stateFile);
    if (state && isPidAlive(state.pid)) {
      console.log(
        `MCP server is running:\n  PID: ${state.pid}\n  Host: ${state.host}\n` +
        `  Port: ${state.port}\n  Workspace: ${state.workspace}\n  Started: ${state.startedAt}`
      );
      return;
    }
    if (await probeHttpForgeMcpServer(probeHost, effectivePort)) {
      if (state) {
        console.log(`MCP server state exists but process ${state.pid} is not running (stale state).`);
      }
      console.log(
        `MCP server is running on ${probeHost}:${effectivePort} ` +
        `(started outside the CLI, e.g. by the VS Code extension).`
      );
      return;
    }
    if (state) {
      console.log(`MCP server state exists but process ${state.pid} is not running (stale state).`);
      return;
    }
    console.log('MCP server is not running (no state file found).');
    return;
  }

  if (action === 'stop') {
    const state = readMcpState(stateFile);
    if (!state) {
      if (await probeHttpForgeMcpServer(probeHost, effectivePort)) {
        console.log(
          `MCP server is running on ${probeHost}:${effectivePort} but was not started by the CLI. ` +
          `Stop it from its owner (for example, toggle the MCP server off in VS Code).`
        );
        return;
      }
      console.log('MCP server is not running (no state file found).');
      return;
    }
    if (!isPidAlive(state.pid)) {
      console.log(`MCP server process ${state.pid} is not running; removing stale state file.`);
      removeMcpState(stateFile);
      return;
    }
    process.kill(state.pid, 'SIGTERM');
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      if (!isPidAlive(state.pid)) break;
    }
    if (isPidAlive(state.pid)) process.kill(state.pid, 'SIGKILL');
    removeMcpState(stateFile);
    console.log(`MCP server stopped (PID ${state.pid}).`);
    return;
  }

  // action === 'start'
  const existingState = readMcpState(stateFile);
  if (existingState && isPidAlive(existingState.pid)) {
    console.error(
      `MCP server already running on ${existingState.host}:${existingState.port} (PID ${existingState.pid}).`
    );
    process.exit(2);
  }
  if (existingState && !isPidAlive(existingState.pid)) {
    removeMcpState(stateFile);
  }

  if (await probeHttpForgeMcpServer(probeHost, effectivePort)) {
    console.error(
      `MCP server is already running on ${probeHost}:${effectivePort} ` +
      `(started outside the CLI, e.g. by the VS Code extension).`
    );
    process.exit(2);
  }

  let runtime: Awaited<ReturnType<typeof createMcpRuntime>>;
  try {
    runtime = await createMcpRuntime({ workspaceFolder: workspace, port, host });
    await runtime.start();
  } catch (error) {
    const err = error as NodeJS.ErrnoException;
    if (err?.code === 'EADDRINUSE') {
      const isHttpForge = await probeHttpForgeMcpServer(probeHost, effectivePort);
      console.error(
        isHttpForge
          ? `MCP server is already running on ${probeHost}:${effectivePort} ` +
            `(started outside the CLI, e.g. by the VS Code extension).`
          : `Port ${probeHost}:${effectivePort} is already in use by another process. ` +
            `Use --port <num> to choose a different port.`
      );
      process.exit(isHttpForge ? 2 : 1);
    }
    console.error('Error:', err?.message ?? String(error));
    process.exit(1);
  }
  const listeningPort = runtime.getPort();

  writeMcpState(stateFile, {
    pid: process.pid,
    host,
    port: listeningPort,
    workspace,
    startedAt: new Date().toISOString(),
  });

  const shutdown = async (): Promise<void> => {
    try { await runtime.stop(); } finally { removeMcpState(stateFile); }
  };

  process.on('SIGINT', async () => { await shutdown(); process.exit(0); });
  process.on('SIGTERM', async () => { await shutdown(); process.exit(0); });
  process.on('exit', () => { removeMcpState(stateFile); });

  console.log(`MCP server is running on ${host}:${listeningPort}`);
  console.log('Press Ctrl+C to stop');

  await new Promise(() => {});
}

/**
 * `http-forge mcp <action> [options]` — shorter alias for `http-forge mcp-server`.
 */
export async function handleMcpGroup(args: string[]): Promise<void> {
  if (!args[0] || args[0] === '--help' || args[0] === '-h') {
    console.log(`
Usage: http-forge mcp <action> [options]

Actions:
  start    Start MCP server (default)
  stop     Stop MCP server for the workspace
  status   Show MCP server status

Options:
  --port <num>        Port to listen on (overrides mcp.port in .http-forge/http-forge.config.json)
  --host <addr>       Host to bind to (default: 127.0.0.1)
  --workspace <path>  Workspace folder (default: current directory)

Examples:
  http-forge mcp start --workspace /path/to/project
  http-forge mcp start --port 3100 --workspace /path/to/project
  http-forge mcp status
  http-forge mcp stop
`);
    return;
  }
  await handleMcpServer(args);
}
