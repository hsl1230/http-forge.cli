/**
 * In-process MCP server lifecycle for `http-forge view`.
 *
 * The viewer's status bar toggles this runtime, mirroring the VS Code
 * extension's status-bar MCP item (start on click, stop on second click).
 */

import { createMcpRuntime, type McpRuntimeHandle } from '@http-forge/core';

export interface ViewerMcpStatus {
  running: boolean;
  port?: number;
  host?: string;
}

export class ViewerMcpController {
  private runtime: McpRuntimeHandle | null = null;
  private starting: Promise<McpRuntimeHandle> | null = null;

  constructor(
    private readonly workspaceFolder: string,
    private readonly port: number,
    private readonly host = '127.0.0.1',
  ) {}

  status(): ViewerMcpStatus {
    const running = Boolean(this.runtime && this.runtime.isRunning());
    return running
      ? { running: true, port: this.runtime!.getPort(), host: this.host }
      : { running: false };
  }

  async start(): Promise<ViewerMcpStatus> {
    if (this.runtime?.isRunning()) return this.status();
    if (!this.starting) {
      this.starting = (async () => {
        const runtime = await createMcpRuntime({
          workspaceFolder: this.workspaceFolder,
          port: this.port,
          host: this.host,
        });
        try {
          await runtime.start();
        } catch (error) {
          const err = error as NodeJS.ErrnoException;
          if (err?.code === 'EADDRINUSE') {
            throw new Error(
              `Port ${this.host}:${this.port} is already in use. Stop the existing MCP server or configure a different mcp.port in http-forge.config.json.`,
            );
          }
          throw error;
        }
        return runtime;
      })();
    }
    try {
      this.runtime = await this.starting;
    } finally {
      this.starting = null;
    }
    return this.status();
  }

  async stop(): Promise<ViewerMcpStatus> {
    if (this.starting) {
      try { await this.starting; } catch { /* ignore failed start */ }
    }
    const runtime = this.runtime;
    this.runtime = null;
    if (runtime) {
      try { await runtime.stop(); } catch { /* best-effort stop */ }
    }
    return this.status();
  }

  async dispose(): Promise<void> {
    await this.stop();
  }
}
