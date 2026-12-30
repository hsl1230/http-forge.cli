import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { isAbsolute } from 'node:path';

/**
 * Open a URL in the system default browser as a regular tab/page.
 */
export function openBrowser(url: string): void {
  const command = process.platform === 'darwin'
    ? 'open'
    : process.platform === 'win32'
      ? 'cmd'
      : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    spawn(command, args, { detached: true, stdio: 'ignore' }).unref();
  } catch {
    // Opening a browser is best-effort; the URL is printed regardless.
  }
}

/**
 * Find a Chromium-based browser that supports `--app` mode.
 *
 * Absolute paths are checked with existsSync (never executed) so Windows
 * Chrome isn't accidentally launched during detection. Command names are
 * probed with a bounded `--version` call.
 */
function findAppBrowserExecutable(): string | undefined {
  const windows = process.platform === 'win32';
  const mac = process.platform === 'darwin';
  const candidates: string[] = windows
    ? [
        process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe` : '',
        process.env.PROGRAMFILES ? `${process.env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe` : '',
        process.env['PROGRAMFILES(X86)'] ? `${process.env['PROGRAMFILES(X86)']}\\Google\\Chrome\\Application\\chrome.exe` : '',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        process.env['PROGRAMFILES(X86)'] ? `${process.env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe` : '',
        process.env.PROGRAMFILES ? `${process.env.PROGRAMFILES}\\Microsoft\\Edge\\Application\\msedge.exe` : '',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe` : '',
        'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      ]
    : mac
      ? [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      ]
      : [
        '/usr/bin/google-chrome',
        '/usr/bin/google-chrome-stable',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        '/snap/bin/chromium',
        'google-chrome',
        'google-chrome-stable',
        'chromium',
        'chromium-browser',
        'microsoft-edge',
        'microsoft-edge-stable',
        'brave-browser',
      ];

  for (const candidate of candidates.filter(Boolean)) {
    if (isAbsolute(candidate)) {
      if (existsSync(candidate)) return candidate;
      continue;
    }
    try {
      execFileSync(candidate, ['--version'], { stdio: 'ignore', timeout: 2000 });
      return candidate;
    } catch {
      // Not available, try next.
    }
  }
  return undefined;
}

/**
 * Open a URL in a Chromium-based browser's `--app` mode as a standalone
 * application window (no address bar or tabs). Falls back to the default
 * browser if no supported browser is installed.
 */
export function openBrowserApp(url: string): void {
  const browser = findAppBrowserExecutable();
  if (!browser) {
    openBrowser(url);
    return;
  }
  try {
    const child = spawn(browser, ['--app=' + url], { detached: true, stdio: 'ignore' });
    child.on('error', () => openBrowser(url));
    child.unref();
  } catch {
    openBrowser(url);
  }
}
