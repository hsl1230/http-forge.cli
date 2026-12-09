# SOLID Refactoring Plan for `src/view`

Saved for later. Goal: make `src/view` adhere to SOLID without changing
behavior or public APIs.

## Current violations

### Single Responsibility
- `viewer-server.ts` (1355 lines): HTTP routing, request handlers, live-run
  orchestration, workspace tree projection, and HTML rendering all in one file.
- `runner-script.ts` (1995 lines): DOM rendering, state management, API
  calls, context menus, completion, editors, run orchestration.
- `suite-editor-page.ts` (1376 lines): markup, modal logic, flow rendering,
  node editing, run/history handling.

### Open/Closed
- Route dispatch uses long `if/else` chains on pathname; adding a resource
  means editing the god function instead of registering a handler.
- Context menus are built inline per node type; new node kinds require editing
  `showNodeContextMenu`.

### Dependency Inversion
- Client scripts call `api(...)` and `$()` globals directly; no narrow
  interfaces. Hard to test in isolation.
- Server handlers instantiate `ResultStorageService` inline.

### Interface Segregation
- `runner-script.ts` `state` is a single god object; consumers depend on the
  whole state.

## Proposed refactor (phased, behavior-preserving)

### Phase 1 — Server: per-resource route handlers
Split `viewer-server.ts` into:
- `src/view/routes/collection-routes.ts`
- `src/view/routes/suite-routes.ts`
- `src/view/routes/environment-routes.ts`
- `src/view/routes/run-routes.ts`
- `src/view/routes/result-routes.ts`
- `src/view/routes/tree-routes.ts`
Each exports `handle(req, res, ctx): boolean` (returns true if handled).
`viewer-server.ts` becomes a thin dispatcher that tries handlers in order.

`ctx` is a narrow interface: `{ container, config, selectedEnvironment, ... }`.

### Phase 2 — Client: split runner-script.ts
Extract into separate modules (concatenated at build or loaded as separate
scripts):
- `runner-state.ts` — state + accessors.
- `runner-tree.ts` — collection/suite/environment tree rendering.
- `runner-context-menus.ts` — all context menu builders.
- `runner-completion.ts` — completion providers + popup.
- `runner-editors.ts` — request/collection/folder editors.
- `runner-runs.ts` — run orchestration + live polling.
- `runner-modals.ts` — context menu + completion popup.

Each module owns one responsibility; shared state via a narrow `RunnerState`
interface.

### Phase 3 — Client: split suite-editor-page.ts
Extract:
- `suite-flow.ts` — flow node rendering + collapse state.
- `suite-modal.ts` — result detail modal.
- `suite-node-editor.ts` — node type forms.
- `suite-runs.ts` — run/history/statistics.

### Phase 4 — Dependency injection for testability
- Introduce a `ViewServices` interface for server handlers.
- Introduce a `RunnerServices` interface for client modules (api, $, state).

## Constraints
- Keep `view.ts` as a thin adapter.
- Keep editors as separate modules.
- Do not change public APIs or URL contracts.
- Preserve deterministic output.
- Validate with existing Playwright scripts after each phase.

## First concrete step
Extract `workspace-tree.ts` already done. Next: extract route handlers
(collection first) behind a dispatcher, keeping `viewer-server.ts` as fallback.
