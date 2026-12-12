# Monaco Editor & Code Completion Parity

Status: **implemented** (CDN option). Monaco is used for all script editors in the
CLI runner and in the standalone editor pages, with code completion consistent
with VS Code (non-AI only).

## What is implemented
- **Loading**: Monaco is loaded on demand from jsdelivr (`monaco-editor@0.44.0`)
  through the shared `src/view/common/monaco.ts` module. It is fetched only when
  a script editor is actually mounted (lazy), so page load and request execution
  never wait on the CDN.
- **Fallback**: after 8s without Monaco the hidden textarea is shown and the
  shared completion popup is attached, so completion still works. If Monaco
  arrives later it replaces the textarea in place and preserves anything typed
  during the wait. A hard failure (CDN blocked) falls back immediately.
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
  snippets, GraphQL keywords), and input lists (url / query-key / query-value /
  header-key / header-value / variable).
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
- CDN dependency for offline users (textarea fallback mitigates, but the
  degraded path is the custom popup rather than Monaco's IntelliSense).
- Vendoring Monaco would remove that dependency at ~8.7 MB of assets; see
  `workbench-packaging-proposal.md` for the packaging options.

## References
- Loader/mount: `src/view/common/monaco.ts` (`ensureMonacoLoader`,
  `mountMonacoEditor`, `setMountedEditorValue`).
- Completion engine: `src/view/common/completion.ts`.
- Globals endpoint: `src/view/server/routes/meta-routes.ts` /
  `viewer-server.ts`.
