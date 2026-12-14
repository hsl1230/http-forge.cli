/**
 * HTTP Forge console for the CLI viewer.
 *
 * Mirrors the VS Code `HTTP Forge` output channel: core services (ModuleLoader,
 * ConfigService, …) write through `IConsoleService`, and the runner page polls
 * the bounded buffer below instead of the diagnostics landing on the terminal.
 */

import type { IConsoleService, LogLevel } from '@http-forge/core';
import { parseScriptConsoleLine, type LiveLogLevel } from './live-console';

export interface ViewerConsoleEntry {
  level: LiveLogLevel;
  line: string;
  timestamp: string;
}

const MAX_ENTRIES = 2000;

const LEVEL_MAP: Record<LogLevel, LiveLogLevel> = {
  trace: 'debug',
  debug: 'debug',
  info: 'info',
  warn: 'warn',
  error: 'error',
};

/** Bounded, in-memory console buffer shared by every viewer run. */
export class ViewerConsoleLog {
  private readonly entries: ViewerConsoleEntry[] = [];

  push(level: LiveLogLevel, line: string): void {
    if (!line) return;
    this.entries.push({ level, line, timestamp: new Date().toISOString() });
    if (this.entries.length > MAX_ENTRIES) {
      this.entries.splice(0, this.entries.length - MAX_ENTRIES);
    }
  }

  snapshot(since = 0): { entries: ViewerConsoleEntry[]; total: number } {
    const start = Math.max(0, Math.min(Math.floor(since), this.entries.length));
    return { entries: this.entries.slice(start), total: this.entries.length };
  }

  clear(): void {
    this.entries.length = 0;
  }
}

/** Adapt the buffer to core's `IConsoleService` (the host console channel). */
export function createViewerConsoleService(log: ViewerConsoleLog): IConsoleService {
  const push = (level: LogLevel, message: string): void => log.push(LEVEL_MAP[level] ?? 'info', message);
  return {
    log: (level, message) => push(level, message),
    trace: (message) => push('trace', message),
    debug: (message) => push('debug', message),
    info: (message) => push('info', message),
    warn: (message) => push('warn', message),
    error: (message) => push('error', message),
    logBatch: (entries) => {
      for (const entry of entries) push(entry.level, entry.message);
    },
    logRawLines: (lines) => {
      for (const line of lines) {
        const parsed = parseScriptConsoleLine(line);
        log.push(parsed.level, parsed.message);
      }
    },
    show: () => {},
    clear: () => log.clear(),
    dispose: () => {},
  };
}
