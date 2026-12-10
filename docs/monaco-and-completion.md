# Monaco Editor & Code Completion Parity

Status: **implemented** (CDN option). Monaco is used for all script editors in the
CLI runner, with code completion consistent with VS Code (non-AI only).

## What is implemented
- **Loading**: Monaco is loaded on demand from jsdelivr (`monaco-editor@0.44.0`).
  It is fetched only when a script editor is actually mounted (lazy), so page
  load and request execution never wait on the CDN.
- **Fallback**: if Monaco fails to load within 8s, the hidden textarea is shown
  and the legacy completion popup is attached, so completion still works.
- **Theme/language**: `vs-dark`, JavaScript.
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
- **Environment value fields**: the environment editor's key/value inputs use the
  custom completion popup seeded from `window.__envVariableKeys` (same behaviour
  as request parameter value fields).

## Remaining
- Port the full variable/header/query/body completion lists into Monaco
  providers (currently the legacy popup covers inputs).
- Read-only script views and layout refresh when a tab/iframe becomes visible.

## Risks
- CDN dependency for offline users (textarea fallback mitigates).
- Vendoring Monaco would add significant bundle size.

## References
- Loader/mount: `src/view/scripts/runner-core.ts`
  (`ensureMonacoLoader`, `mountMonacoEditor`), plus the shell copy in
  `src/view/common/editor-common.ts` for editor pages.
- Globals endpoint: `src/view/server/routes/meta-routes.ts` /
  `viewer-server.ts`.
- Completion popup (inputs): `src/view/scripts/runner-completion.ts`.
