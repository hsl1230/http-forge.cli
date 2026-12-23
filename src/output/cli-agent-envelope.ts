/**
 * CLI `--agent` envelope support.
 *
 * For commands other than the run/diagnose tools (which already emit their own
 * agent envelope), `--agent` captures the command's JSON output and wraps it in
 * the shared `{status, summary, data, artifacts, warnings, truncated,
 * nextActions}` contract. Non-JSON or interactive output is left untouched.
 */

import { createMcpResultEnvelope } from '@http-forge/core';

/** Long-running/interactive commands must not have their stdout buffered. */
const EXCLUDED_COMMANDS = new Set([
  'run', 'diagnose', 'view', 'launch', 'mock', 'mcp', 'help', 'completion',
]);

export function shouldWrapAgentOutput(command: string, rawArgs: string[]): boolean {
  if (!rawArgs.includes('--agent')) return false;
  if (EXCLUDED_COMMANDS.has(command)) return false;
  if (command === 'check' && rawArgs[0] === 'diagnose') return false;
  return true;
}

function wrapJson(text: string, command: string): string {
  const trimmed = text.trim();
  if (!trimmed) return text;
  let value: unknown;
  try {
    value = JSON.parse(trimmed);
  } catch {
    return text;
  }

  const record = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;

  let summary: string;
  if (record && typeof record.summary === 'string') {
    summary = record.summary;
  } else if (Array.isArray(value)) {
    summary = `http-forge ${command} returned ${value.length} item(s).`;
  } else if (record && typeof record.message === 'string') {
    summary = record.message;
  } else {
    summary = `http-forge ${command} completed.`;
  }

  const warnings = record && Array.isArray(record.warnings)
    ? record.warnings.filter((item): item is string => typeof item === 'string')
    : [];
  const artifacts = record && Array.isArray(record.artifacts)
    ? record.artifacts as Array<Record<string, unknown>>
    : [];
  const nextActions = record && Array.isArray(record.nextActions)
    ? record.nextActions as never
    : [];

  const envelope = createMcpResultEnvelope({
    summary,
    data: value,
    artifacts,
    warnings,
    truncated: record?.truncated === true,
    nextActions,
  });
  return `${JSON.stringify(envelope, null, 2)}\n`;
}

interface AgentCapture {
  flush: () => void;
}

/** Capture stdout and process.exit so the envelope is emitted before exit. */
export function startAgentCapture(command: string): AgentCapture {
  const originalWrite = process.stdout.write.bind(process.stdout);
  const originalExit = process.exit.bind(process);
  let captured = '';
  let restored = false;
  let flushed = false;

  process.stdout.write = ((chunk: unknown, encoding?: unknown, callback?: unknown): boolean => {
    captured += Buffer.isBuffer(chunk)
      ? chunk.toString(typeof encoding === 'string' ? encoding as BufferEncoding : 'utf8')
      : String(chunk);
    if (typeof encoding === 'function') (encoding as () => void)();
    else if (typeof callback === 'function') (callback as () => void)();
    return true;
  }) as typeof process.stdout.write;

  const restore = (): void => {
    if (restored) return;
    restored = true;
    process.stdout.write = originalWrite;
    process.exit = originalExit;
  };

  const flush = (): void => {
    if (flushed) return;
    flushed = true;
    restore();
    const output = wrapJson(captured, command);
    if (output) originalWrite(output);
  };

  process.exit = ((code?: number): never => {
    flush();
    return originalExit(code);
  }) as typeof process.exit;

  return { flush };
}
