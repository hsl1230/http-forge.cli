# Monaco Editor & Code Completion Parity

Status: **implemented**. Monaco is used for all script editors in the CLI runner
and in the standalone editor pages, with code completion consistent with VS Code
(non-AI only). The build is vendored locally, so the workbench works offline.

## What is implemented
- **Loading**: Monaco ships with the CLI. `scripts/copy-monaco.js` copies a
  pruned build (27 files, 8.9 MB raw / ~2.2 MB gzipped) from the `monaco-editor`
  devDependency into `dist/view/monaco/vs`, served by
  `src/view/server/routes/asset-routes.ts` at `/monaco/vs/*` with gzip and
  `Cache-Control: immutable`. `src/view/common/monaco.ts` loads that local copy;
  no network access is needed at runtime. It is still mounted lazily — the
  loader and `editor.main` are only fetched when a script editor appears.
- **Fallback**: if the local assets are absent (a build that skipped the copy
  step), the loader falls back to jsdelivr automatically, so a partial build
  still works when online. After 8s without Monaco the hidden textarea is shown
  and the shared completion popup is attached, so completion still works. If
  Monaco arrives later it replaces the textarea in place and preserves anything
  typed during the wait. A hard failure (no local assets and no network) falls
  back to the textarea immediately.
- **Assets kept / dropped**: TypeScript and JavaScript keep their full language
  service (`tsMode` + `tsWorker`), which is what powers `pm.*` completion and
  diagnostics; JSON and HTML keep theirs too. XML and GraphQL use Monaco's
  Monarch tokenizers only. The other 74 basic languages and the CSS/HTML worker
  fonts are pruned. `simpleWorker.nls.*` is copied in full (40 KB) because the
  browser locale decides which of those files is requested at runtime.
- **Theme/language**: `vs-dark`, JavaScript (TypeScript worker retained for
  diagnostics and `pm.*` API completion).
- **Script editors using Monaco**: request pre/post-response scripts,
  collection/folder script editors, suite node scripts.
- **Layout**: VS Code-style vertical Pre-request / Post-response tabs in the
  Scripts tab (`scriptEditors` in `editor-common.ts`, request pane in
  `runner-editors.ts`).
- **Sync**: Monaco change events write to the hidden `<textarea>`, so existing
  save/collect paths (`collectScripts`, `saveSelected`, node save) are unchanged.
- **IntelliSense**: the workspace `.http-forge/assets/http-forge-globals.d.ts`
  is served at `GET /api/http-forge-globals.d.ts` and registered via
  `monaco.languages.typescript.javascriptDefaults.addExtraLib`, so every declared
  global/interface is available. A small snippet provider adds `pm`, `console`,
  `pm.test`, `pm.expect`, `pm.response`, `pm.environment`,
  `pm.collectionVariables`.

## Completion engine

One implementation lives in `src/view/common/completion.ts`
(`COMPLETION_SCRIPT`) and is injected into both the runner page and every
editor page. It owns the popup, the providers, insertion, and key handling;
`scriptCompletionProvider`, `bodyCompletionProvider`, and
`inputCompletionProvider` are all served from this single copy.

- **Providers**: script (`pm.*` API + `{{variables}}`), body (JSON keys,
  snippets, GraphQL keywords and, once a schema is fetched in the runner,
  schema type/field names via `window.__graphqlSchemaNames`), and input lists
  (url / query-key / query-value / header-key / header-value / variable).
- **Variables**: every page loads `/api/variables` into
  `window.__forgeVariableKeys`; the environment editor overrides it with the
  keys it already resolved.
- **Explicit engagement (safety rule)**: Enter and Tab accept a suggestion only
  after the user opened the popup deliberately (Ctrl+Space) or moved the
  selection with the arrow keys. An auto-opened popup never intercepts Enter, so
  typing code cannot be silently rewritten.
- **Prefix matching**: script suggestions match the token prefix only.
  Substring matching previously surfaced unrelated API entries for nearly every
  identifier and popped the menu open while typing ordinary code.

## Remaining
- Port the variable/header/query/body lists into Monaco providers (Monaco
  currently gets these from `addExtraLib` plus its own suggest controller; the
  shared popup covers the textarea fallback and plain inputs).
- Read-only script views and layout refresh when a tab/iframe becomes visible.

## Risks
- The vendored build adds 8.9 MB to `dist/` (2.6 MB to the published tarball,
  since npm gzips). Revisit only if a second heavy asset appears.
- `monaco-editor` is a **devDependency**: the published tarball already contains
  the copied assets, so consumers never resolve it. A build without it produces
  a CLI that falls back to the CDN (`npm run build:no-assets` is the explicit
  form of that).

## References
- Loader/mount: `src/view/common/monaco.ts` (`ensureMonacoLoader`,
  `mountMonacoEditor`, `setMountedEditorValue`).
- Asset pipeline: `scripts/copy-monaco.js` (build step) and
  `src/view/server/routes/asset-routes.ts` (HTTP route).
- Completion engine: `src/view/common/completion.ts`.
- Globals endpoint: `src/view/server/routes/meta-routes.ts` /
  `viewer-server.ts`.
