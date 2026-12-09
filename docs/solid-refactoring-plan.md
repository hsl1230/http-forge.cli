# SOLID Refactoring Plan for `src/view`

Status: folder structure applied (Phase 0). Phases 1–4 pending.

## Current state (after folder reorg)

```
src/view/
  common/         editor-common, workspace-tree, html-utils, browser, http-helpers, types, view-args, request-mappers
  pages/          runner-page, collection/folder/environment/suite editor pages
  styles/         runner-styles, extension-theme
  scripts/        runner-script
  server/         viewer-server
```

## Remaining violations

### Single Responsibility
- `server/viewer-server.ts` (1355 lines): routing + handlers + live-run orchestration + tree projection + HTML rendering.
- `scripts/runner-script.ts` (1995 lines): DOM rendering, state, API calls, context menus, completion, editors, runs.
- `pages/suite-editor-page.ts` (1376 lines): markup, modal logic, flow rendering, node editing, run/history.

### Open/Closed
- Route dispatch is a long `if/else` chain on pathname.
- Context menus built inline per node type.

### Dependency Inversion
- Client scripts call `api()` and `$()` globals directly.
- Server handlers instantiate `ResultStorageService` inline.

### Interface Segregation
- `runner-script.ts` `state` is a single god object.

## Proposed refactor (phased, behavior-preserving)

### Phase 1 — Server: per-resource route handlers ✅ (done)
Extracted into `src/view/server/routes/`:
- `collection-routes.ts` (list + create)
- `suite-routes.ts` (list/create/get/put/patch/delete/duplicate)
- `suite-folder-routes.ts` (create/rename/delete)
- `environment-routes.ts` (list/create/get/put/delete/select/rename/duplicate)
- `run-routes.ts` (single request run + history persistence)
- `result-routes.ts` (runs list/delete/detail/result/report, history list/response)
- `meta-routes.ts` (health, workspace, tree, variables, globals)
Each exports `handle(ctx, req, res, pathname, segments, url): boolean`.
`viewer-server.ts` is now a thin dispatcher. Live-run orchestration stays in
viewer-server.ts (tightly coupled to the liveRuns Map).

### Phase 2 — Client: split runner-script.ts
Extract into `src/view/scripts/{state,tree,context-menus,completion,editors,runs,modals}.ts`.

### Phase 3 — Client: split suite-editor-page.ts
Extract into `src/view/pages/suite-{flow,modal,node-editor,runs}.ts`.

### Phase 4 — Dependency injection ✅ (server-side complete)
Server handlers depend on narrow context interfaces (`CollectionRouteContext`,
`SuiteRouteContext`, `EnvironmentRouteContext`, `RunRouteContext`,
`ResultRouteContext`, `MetaRouteContext`) instead of closing over `startViewer`'s
locals, making them unit-testable by injecting a fake context.

Client-side `RunnerServices` is deferred: the client is delivered as concatenated
template strings, so a service locator would add indirection without testability
gains until the modules are loaded as real ES modules. Revisit when the client
moves to a bundled module format.

## Recently completed parity work (not refactor, but context)
- Request history (save + list + view + replay) via `/api/history`.
- Monaco editor for script editors (CDN, lazy, textarea fallback) + http-forge-globals.d.ts completion.
- Shared service container + cookie jar for request runs (fixes 16s GCP warmup).
- HTTP-only timing in console, statistics, reports, and result modal.
- Test suite folder management (create/rename/delete subfolders).
- Environment value completion, context menus, activation consistency.
- Result detail modal, run collection/folder → suite editor.
- Scripts tab uses VS Code-style vertical tabs.

## Constraints
- Keep `view.ts` as a thin adapter (none currently; `commands/view.ts` is the adapter).
- Keep editors as separate modules.
- Do not change public APIs or URL contracts.
- Preserve deterministic output.
- Validate with existing Playwright scripts after each phase.
- Run `npm run build` (chmod +x) and `git diff --check`.

## First concrete step
Extract collection routes (Phase 1) behind a dispatcher, keeping `viewer-server.ts` as fallback.