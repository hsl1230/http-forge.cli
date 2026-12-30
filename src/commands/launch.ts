import { spawn, execFileSync } from 'node:child_process';
import { existsSync, readdirSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseViewArgs } from '../view/common/view-args';
import { startViewer } from '../view/server/viewer-server';

const EXAMPLES_REPO_URL = 'https://github.com/hsl1230/http-forge.examples.git';
const EXAMPLES_ALIASES = new Set<string>([
  '--examples',
  '--with-examples',
  '--clone-examples',
]);

function ensureDemoEnvActive(dest: string): void {
  const configPath = path.join(dest, 'http-forge.config.json');
  if (!existsSync(configPath)) return;
  try {
    const raw = readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, any>;
    if (!parsed.environments || typeof parsed.environments !== 'object') {
      parsed.environments = {};
    }
    parsed.environments.default = 'demo';
    writeFileSync(configPath, JSON.stringify(parsed, null, '\t') + '\n', 'utf8');
  } catch {
    // Leave the cloned config untouched if it cannot be parsed.
  }
}

function defaultExamplesDir(): string {
  return path.join(os.homedir(), '.http-forge-launcher', 'http-forge.examples');
}

function ensureExamplesCloned(dest: string): string {
  if (existsSync(path.join(dest, '.git'))) {
    return dest;
  }
  if (existsSync(dest)) {
    let entries: string[] = [];
    try {
      entries = readdirSync(dest);
    } catch {
      entries = [];
    }
    if (entries.length > 0) {
      throw new Error(
        `Examples directory exists but is not a git clone: ${dest}. Remove it or pass a different location.`
      );
    }
  } else {
    mkdirSync(path.dirname(dest), { recursive: true });
  }
  console.log(`[http-forge] Cloning http-forge.examples into ${dest}...`);
  try {
    execFileSync('git', ['clone', EXAMPLES_REPO_URL, dest], { stdio: 'inherit' });
  } catch (err) {
    throw new Error(
      'Failed to clone http-forge.examples. Ensure git is installed and network access is available.'
    );
  }
  return dest;
}

function isGitBashOnWindows(): boolean {
  if (process.platform !== 'win32') return false;
  // Git Bash (MSYS2/MinGW) sets MSYSTEM=MINGW64|MINGW32|MSYS and SHELL=/usr/bin/bash.
  // Also check BASH_VERSION, OSTYPE=msys, TERM_PROGRAM=mintty (MinTTY).
  if (process.env.MSYSTEM) return true;
  if (process.env.MSYS) return true;
  if (process.env.SHELL && process.env.SHELL.includes('bash')) return true;
  if (process.env.BASH && process.env.BASH.includes('bash')) return true;
  if (process.env.BASH_VERSION) return true;
  if (process.env.OSTYPE && process.env.OSTYPE.includes('msys')) return true;
  if (process.env.TERM_PROGRAM === 'mintty') return true;
  return false;
}

function isPowerShellOnWindows(): boolean {
  if (process.platform !== 'win32') return false;
  if (isGitBashOnWindows()) return false;
  // PowerShell sets POWERSHELL_DISTRIBUTION_CHANNEL or PSExecutionPolicyPreference
  // Note: PSModulePath exists in both cmd and PowerShell on modern Windows, so not reliable alone.
  if (process.env.POWERSHELL_DISTRIBUTION_CHANNEL) return true;
  if (process.env.PSExecutionPolicyPreference) return true;
  // Fallback: check parent shell via ComSpec is still cmd.exe, so we treat
  // non-Git-Bash as cmd/powershell which both use the .bat launcher.
  return false;
}

function detectWindowsShell(): 'git-bash' | 'powershell' | 'cmd' {
  if (isGitBashOnWindows()) return 'git-bash';
  if (isPowerShellOnWindows()) return 'powershell';
  return 'cmd';
}

// Convert Windows path (C:\foo\bar) to MSYS posix (/c/foo/bar) for Git Bash.
// Git Bash's bash handles Windows paths, but posix is more reliable for shebang.
function toPosixForGitBash(winPath: string): string {
  // Already posix
  if (winPath.startsWith('/')) return winPath;
  const m = winPath.match(/^([a-zA-Z]):[\\/](.*)/);
  if (!m) return winPath.replace(/\\/g, '/');
  const drive = m[1].toLowerCase();
  const rest = m[2].replace(/\\/g, '/');
  return `/${drive}/${rest}`;
}

function resolveLauncherScript(): { scriptPath: string; platform: 'win32' | 'unix'; shell?: string } {
  const root = path.resolve(__dirname, '..', '..');
  const isWindows = process.platform === 'win32';
  const isGitBash = isGitBashOnWindows();

  // On Windows Git Bash we must run the .sh script via bash, not the .bat.
  const scriptPath = isWindows && !isGitBash
    ? path.join(root, 'scripts', 'http-forge.bat')
    : path.join(root, 'scripts', 'http-forge.sh');

  if (!existsSync(scriptPath)) {
    throw new Error(
      `Launcher script not found: ${scriptPath}. Reinstall @http-forge/cli or ensure scripts are packaged.`
    );
  }

  if (isWindows) {
    return { scriptPath, platform: isGitBash ? 'unix' : 'win32', shell: isGitBash ? 'git-bash' : detectWindowsShell() };
  }
  return { scriptPath, platform: 'unix' };
}

function quoteForCmdArg(arg: string): string {
  if (arg.length === 0) return '""';
  const needsQuotes = /[\s"^&|<>()%!]/.test(arg);
  const escaped = arg.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

export { isGitBashOnWindows, isPowerShellOnWindows, detectWindowsShell, resolveLauncherScript, toPosixForGitBash };

/** Profile-mode flags that force the VS Code launcher. */
const PROFILE_MODE_FLAGS = new Set(['--test', '--dev', '--both']);
/** Flags understood only by `launch` (never forwarded to the launcher script). */
const LAUNCH_ONLY_FLAGS = new Set(['--vscode', '--view', '--no-open', '--app', '--tab']);
/** View/launch flags that consume the following argument as their value. */
const VALUE_FLAGS = new Set(['--collection', '-c', '--workspace', '--host', '--port', '-p', '--env', '--environment']);

/**
 * First non-flag argument that is not the value of a known value flag.
 * `launch [workspace-path]` historically accepted a positional path; the
 * viewer path keeps that behaviour.
 */
function positionalWorkspace(args: string[]): string | undefined {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (VALUE_FLAGS.has(arg)) {
      i++;
      continue;
    }
    if (arg.startsWith('-')) continue;
    return arg;
  }
  return undefined;
}

function printLaunchHelp(): void {
  console.log(`
HTTP Forge Launcher

Usage:
  http-forge launch [options] [workspace-path]
  http-forge launch --vscode [--test|--dev|--both|--examples]

By default, \`launch\` starts the local web workbench (same as \`http-forge view\`)
and opens it in the browser. Use --vscode for the VS Code profile launcher.

Arguments:
  [workspace-path]    Workspace folder to open (positional alternative to --workspace)

Options:
  --vscode     Use the VS Code launcher (test/dev/both profiles)
  --view       Force the web workbench (default)
  --test       [VS Code] Launch HTTP Forge profile (isolated)
  --dev        [VS Code] Launch Default profile (all VS Code extensions)
  --both       [VS Code] Launch two instances: test + dev
  --examples   Clone http-forge.examples and open it. With --vscode it opens
               the test profile; otherwise it serves the cloned workspace in
               the web workbench. Aliases: --with-examples, --clone-examples
  --workspace <path>  Workspace folder (viewer; default $HTTP_FORGE_WORKSPACE or cwd)
  --collection <ref>  Initially selected collection (viewer)
  --env, --environment <name> Initial runner environment (viewer)
  --host <host>       Viewer bind host (default 127.0.0.1)
  --port, -p <port>   Viewer bind port (default 4173)
  --open              Open the viewer (default for launch)
  --no-open           Do not open the viewer
  --app               Open the viewer as a standalone app window (Chrome --app mode; default for launch)
  --tab               Open the viewer in a normal browser tab instead of an app window
  --json              Print viewer startup metadata as JSON (web workbench)
  --help              Show this help

Notes:
  - The VS Code launcher detects your shell/OS and picks the matching script.
  - The VS Code launcher installs GitHub Copilot + Copilot Chat alongside
    HTTP Forge (idempotent).
  - Viewer options mirror \`http-forge view\`.
`);
}

/** Start the local web workbench (default `launch` behaviour). */
async function launchViewer(args: string[]): Promise<void> {
  const wantsExamples = args.some((a) => EXAMPLES_ALIASES.has(a));
  const cleaned = args.filter((a) => !LAUNCH_ONLY_FLAGS.has(a) && !EXAMPLES_ALIASES.has(a));
  const parsed = parseViewArgs(cleaned);

  let workspace = positionalWorkspace(args);
  if (wantsExamples) {
    const dest = ensureExamplesCloned(defaultExamplesDir());
    ensureDemoEnvActive(dest);
    workspace = dest;
  }
  if (workspace && !cleaned.includes('--workspace')) {
    parsed.workspace = workspace;
  }
  parsed.open = !args.includes('--no-open');
  // launch opens as a standalone app window by default; --tab forces a browser tab.
  parsed.openApp = parsed.open && !args.includes('--tab');

  try {
    await startViewer(parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/No collections found/i.test(message)) {
      throw new Error(
        `${message}\nFirst run? Try "http-forge launch --examples" to clone the examples workspace, ` +
        `or "http-forge init" to create the workspace layout.`
      );
    }
    throw error;
  }
}

/** Launch VS Code with a test/dev/both profile (legacy behaviour). */
async function launchVscode(args: string[]): Promise<void> {
  const { scriptPath, platform, shell } = resolveLauncherScript() as { scriptPath: string; platform: 'win32' | 'unix'; shell?: string };

  const wantsExamples = args.some((a) => EXAMPLES_ALIASES.has(a));
  const hasModeFlag = args.some((a) => a === '--test' || a === '--dev' || a === '--both');

  // Strip launcher-only and examples flags so the underlying script never sees them.
  let processedArgs = args.filter((a) => !EXAMPLES_ALIASES.has(a) && !LAUNCH_ONLY_FLAGS.has(a));

  // The launcher accepts a positional workspace path, not `--workspace`.
  // `--examples` supplies its own path, so a mapped workspace is dropped then.
  const wsIndex = processedArgs.indexOf('--workspace');
  let mappedWorkspace: string | undefined;
  if (wsIndex >= 0) {
    mappedWorkspace = processedArgs[wsIndex + 1];
    processedArgs.splice(wsIndex, mappedWorkspace === undefined ? 1 : 2);
  }

  const viewerOnly = ['--collection', '-c', '--env', '--environment', '--host', '--port', '-p', '--open', '--no-open'];
  const unsupported = processedArgs.find((arg) => viewerOnly.includes(arg));
  if (unsupported) {
    throw new Error(`${unsupported} only applies to the web workbench; drop it or use --view instead of --vscode.`);
  }

  if (wantsExamples) {
    const dest = ensureExamplesCloned(defaultExamplesDir());
    ensureDemoEnvActive(dest);
    if (!hasModeFlag) {
      processedArgs = ['--test', ...processedArgs];
    }
    processedArgs = [...processedArgs, dest];
  } else if (mappedWorkspace) {
    processedArgs.push(mappedWorkspace);
  }

  const modeArgs = processedArgs.length === 0 ? ['--test'] : processedArgs;

  await new Promise<void>((resolve, reject) => {
    let child;

    if (platform === 'win32') {
      const cmdExe = process.env.ComSpec || process.env.COMSPEC || 'cmd.exe';
      // Start with `call` so cmd.exe does not treat the quoted batch path as a title.
      const commandLine = `call "${scriptPath}" ${modeArgs.map(quoteForCmdArg).join(' ')}`.trim();
      child = spawn(cmdExe, ['/d', '/s', '/c', commandLine], {
        stdio: 'inherit',
        windowsHide: false,
        windowsVerbatimArguments: true,
      });
    } else {
      // Unix or Windows Git Bash: invoke Bash explicitly because npm archives can lose the executable bit.
      // On Windows Git Bash, prefer the bash from $SHELL or MSYSTEM, fallback to 'bash' in PATH.
      const isWinGitBash = process.platform === 'win32' && shell === 'git-bash';
      const bashExe = isWinGitBash
        ? process.env.SHELL || process.env.BASH || 'bash'
        : '/bin/bash';
      const effectiveScript = isWinGitBash ? toPosixForGitBash(scriptPath) : scriptPath;
      child = spawn(bashExe, [effectiveScript, ...modeArgs], {
        stdio: 'inherit',
      });
    }

    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0 || code === null) {
        resolve();
      } else {
        reject(new Error(`Launcher exited with code ${code}`));
      }
    });
  });
}

export async function handleLaunch(args: string[]): Promise<void> {
  if (args.includes('--help') || args.includes('-h')) {
    printLaunchHelp();
    return;
  }

  const wantsVscode = args.includes('--vscode') || args.some((a) => PROFILE_MODE_FLAGS.has(a));
  const wantsView = args.includes('--view');

  if (wantsVscode && wantsView) {
    throw new Error('--view and --vscode are mutually exclusive; omit --view or pass one of them.');
  }

  if (wantsVscode) {
    await launchVscode(args);
    return;
  }

  await launchViewer(args);
}
