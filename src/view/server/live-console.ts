/**
 * Console-channel entry formatting for live runs.
 *
 * Mirrors the VS Code `HTTP Forge` LogOutputChannel exactly: every entry carries
 * a severity, and the visible text is `<message>` optionally prefixed with
 * `[<source>] ` (see `ConsoleService.formatMessage` in the extension). Script
 * console lines arrive as `[<level>] <message>` (core `formatConsoleOutput`)
 * and are unwrapped the same way `ConsoleService.logRawLines` does, so the same
 * script line lands at the same severity in both products.
 */

export type LiveLogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LiveLogEntry {
  /** Text as it appears in the channel, including the `[source]` prefix. */
  line: string;
  /** Severity the channel renders. */
  level: LiveLogLevel;
  /** ISO timestamp the channel renders before the level. */
  timestamp: string;
}

export interface LiveRunSummaryLike {
  passed?: number;
  warned?: number;
  failed?: number;
  skipped?: number;
}

const RAW_CONSOLE_LINE = /^\[(log|info|warn|error|debug|trace)\]\s*(.*)$/;

/** Format one channel entry: `[<source>] <message>` when a source is known. */
export function formatConsoleEntry(
  level: LiveLogLevel,
  message: string,
  source?: string,
): LiveLogEntry {
  return { level, line: source ? `[${source}] ${message}` : message, timestamp: new Date().toISOString() };
}

/** Unwrap a `[<level>] <message>` script line, defaulting to `info`. */
export function parseScriptConsoleLine(line: string): { level: LiveLogLevel; message: string } {
  const match = line.match(RAW_CONSOLE_LINE);
  if (!match) return { level: 'info', message: line };
  const raw = match[1];
  const level: LiveLogLevel = raw === 'warn' ? 'warn' : raw === 'error' ? 'error' : raw === 'debug' || raw === 'trace' ? 'debug' : 'info';
  return { level, message: match[2] };
}

/** Format a script console line attributed to `<requestName> [<phase>]`. */
export function formatScriptConsoleEntry(line: string, source: string): LiveLogEntry {
  const parsed = parseScriptConsoleLine(line);
  return formatConsoleEntry(parsed.level, parsed.message, source);
}

/**
 * Pass rate as the extension's `StatisticsService` computes it: warned requests
 * count as passes, skipped requests stay in the denominator.
 */
export function computePassRate(summary: LiveRunSummaryLike): number {
  const passed = summary.passed ?? 0;
  const warned = summary.warned ?? 0;
  const failed = summary.failed ?? 0;
  const skipped = summary.skipped ?? 0;
  const total = passed + warned + failed + skipped;
  if (total === 0) return 0;
  return Math.round(((passed + warned) / total) * 1000) / 10;
}

/** The `Run complete: …` channel line emitted when a run ends. */
export function formatRunCompleteSummary(summary: LiveRunSummaryLike): string {
  return `Run complete: ${summary.passed ?? 0} passed, ${summary.warned ?? 0} warned, `
    + `${summary.failed ?? 0} failed, ${summary.skipped ?? 0} skipped `
    + `(${computePassRate(summary)}% pass rate)`;
}
