import * as fs from 'node:fs';
import * as path from 'node:path';

interface AiLoopMetrics {
  version: number;
  events: Record<string, number>;
  updatedAt: string;
}

function metricsPath(workspace: string): string {
  return path.join(workspace, '.http-forge', 'metrics', 'ai-loop.json');
}

function readMetrics(workspace: string): AiLoopMetrics {
  try {
    const raw = JSON.parse(fs.readFileSync(metricsPath(workspace), 'utf-8')) as Partial<AiLoopMetrics>;
    return {
      version: raw.version ?? 1,
      events: raw.events ?? {},
      updatedAt: raw.updatedAt ?? new Date(0).toISOString(),
    };
  } catch {
    return { version: 1, events: {}, updatedAt: new Date(0).toISOString() };
  }
}

function formatMetrics(metrics: AiLoopMetrics): string {
  const lines = [`AI loop metrics (local only, updated ${metrics.updatedAt})`];
  for (const [event, count] of Object.entries(metrics.events)) {
    lines.push(`  ${event}: ${count}`);
  }
  return lines.join('\n');
}

export async function handleMetrics(args: string[]): Promise<void> {
  if (args[0] === '--help' || args[0] === '-h') {
    console.log(`
Usage: http-forge metrics [options]

Show local, opt-in AI-loop counts from .http-forge/metrics/ai-loop.json.
No prompts, URLs, bodies, headers, or secrets are stored; recording requires
HTTP_FORGE_AI_METRICS=1.

Options:
  --workspace <path>  Workspace folder (default: $HTTP_FORGE_WORKSPACE or cwd)
  --json              Print the metrics as JSON
  -h, --help          Show this help
`);
    return;
  }

  let workspace = process.env.HTTP_FORGE_WORKSPACE ?? process.cwd();
  let jsonOutput = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--workspace' && i + 1 < args.length) workspace = args[++i];
    else if (args[i] === '--json') jsonOutput = true;
  }

  const metrics = readMetrics(workspace);
  if (jsonOutput) {
    process.stdout.write(`${JSON.stringify(metrics, null, 2)}\n`);
  } else {
    console.log(formatMetrics(metrics));
  }
}
