#!/usr/bin/env node
/**
 * Copy the Monaco build into dist/view/monaco/vs.
 *
 * Why a build step instead of shipping node_modules: the CLI's dist is ~2.3 MB
 * and Monaco adds ~9 MB, so it is copied once at build time rather than resolved
 * from a runtime dependency tree. `monaco-editor` is a devDependency for exactly
 * this reason — consumers install the published tarball, which already contains
 * the copied assets.
 *
 * The file list is a deliberate allowlist, not a directory copy. The full
 * min/vs tree is 13 MB and ships 80 basic languages plus four language services
 * the workbench never opens. Copying only what the viewer mounts keeps the asset
 * set at ~9 MB raw / ~2.2 MB gzipped while preserving full TypeScript support
 * (tsMode + tsWorker), which is what powers `pm.*` completion and diagnostics.
 *
 * Usage: node scripts/copy-monaco.js [--optional]
 *   --optional  Missing monaco-editor is a warning, not an error (build still
 *               produces a working CLI that falls back to the CDN).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const PACKAGE_ROOT = path.resolve(__dirname, '..');
const SOURCE_ROOT = path.join(PACKAGE_ROOT, 'node_modules', 'monaco-editor', 'min', 'vs');
const TARGET_ROOT = path.join(PACKAGE_ROOT, 'dist', 'view', 'monaco', 'vs');

/**
 * Every file the viewer can reach at runtime.
 *
 * `editor.main.js` is a bundled build that inlines its own module graph, so the
 * only files needed beyond it are the AMD loader, the worker bootstrap, and the
 * per-language workers/contributions that Monaco loads on demand.
 */
const FILES = [
  'loader.js',
  'base/worker/workerMain.js',
  'base/browser/ui/codicons/codicon/codicon.ttf',
  'editor/editor.main.js',
  'editor/editor.main.css',
  'editor/editor.main.nls.js',
  // Language services the workbench actually opens.
  'language/typescript/tsMode.js',
  'language/typescript/tsWorker.js',
  'language/json/jsonMode.js',
  'language/json/jsonWorker.js',
  'language/html/htmlMode.js',
  'language/html/htmlWorker.js',
  // Monarch tokenizers for the remaining languages the body editor offers.
  // `json` needs no entry here: its colouring comes from jsonMode.js above.
  'basic-languages/javascript/javascript.js',
  'basic-languages/typescript/typescript.js',
  'basic-languages/html/html.js',
  'basic-languages/xml/xml.js',
  'basic-languages/graphql/graphql.js',
];

/**
 * Directories copied in full.
 *
 * `simpleWorker.nls.*` is requested by the worker based on the *browser* locale,
 * so which of the ten files is fetched is unknowable at build time. They total
 * 40 KB, which is cheaper to ship than to debug as a locale-dependent 404.
 */
const DIRECTORIES = ['base/common/worker'];

/** Languages that are registered but need nothing beyond editor.main.js. */
const LANGUAGE_NOTES = ['plaintext (no service)', 'json (service only)'];

function main() {
  // Default behaviour: Monaco is optional. If the devDependency is missing we
  // just warn and keep going; the CLI will fall back to the CDN at runtime.
  // The --optional flag is retained for backward compatibility with the old
  // 'build:no-assets' script but now does the same thing.
  const optional = true; // always treat as optional per Option B

  if (!fs.existsSync(SOURCE_ROOT)) {
    const message =
      'monaco-editor is not installed; skipping asset copy.\n' +
      'The viewer will load Monaco from the CDN instead of the local build.';
    console.warn('[copy-monaco] ' + message);
    return;
  }

  fs.rmSync(path.join(PACKAGE_ROOT, 'dist', 'view', 'monaco'), { recursive: true, force: true });

  let copied = 0;
  let bytes = 0;
  const missing = [];

  for (const relative of FILES) {
    const source = path.join(SOURCE_ROOT, relative);
    if (!fs.existsSync(source)) {
      missing.push(relative);
      continue;
    }
    const target = path.join(TARGET_ROOT, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
    copied += 1;
    bytes += fs.statSync(source).size;
  }

  for (const relative of DIRECTORIES) {
    const source = path.join(SOURCE_ROOT, relative);
    if (!fs.existsSync(source)) {
      missing.push(relative + '/');
      continue;
    }
    for (const entry of fs.readdirSync(source)) {
      const from = path.join(source, entry);
      if (!fs.statSync(from).isFile()) continue;
      const to = path.join(TARGET_ROOT, relative, entry);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
      copied += 1;
      bytes += fs.statSync(from).size;
    }
  }

  if (missing.length) {
    console.error('[copy-monaco] Missing expected assets:\n  ' + missing.join('\n  '));
    process.exitCode = 1;
    return;
  }

  console.log(
    '[copy-monaco] Copied ' + copied + ' files (' + (bytes / 1024 / 1024).toFixed(1) + ' MB) -> ' +
    path.relative(PACKAGE_ROOT, TARGET_ROOT),
  );
  console.log('[copy-monaco] Rich languages: typescript/javascript, json, html');
  console.log('[copy-monaco] Monarch only: xml, graphql; plain: ' + LANGUAGE_NOTES.map((n) => n.split(' ')[0]).join(', '));
}

main();
