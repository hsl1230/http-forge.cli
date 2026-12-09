# Remaining VS Code ↔ CLI Runner Parity Work

Saved for later. Phase A and most of Phase B are complete (see CHANGELOG 1.1.6).
The items below are the deferred Phase B tasks.

## 1. Add-request search modal (suite editor)
- Location: `src/view/suite-editor-page.ts`, `openNodeEditor` request branch.
- Current: two `<select>` dropdowns (collection, request) loaded via `/api/requests`.
- Target: VS Code-style searchable modal listing requests across collections with
  method/path/name filtering, multi-select, and "Add selected".
- Work: build a modal in the suite editor HTML, wire search input, fetch all
  collections + requests, render filtered list, add selected as request nodes.
- Server: may need `/api/requests?collectionId=*` or aggregate endpoint.

## 2. Drag-and-drop node reordering (suite editor)
- Location: `renderNodes` in `suite-editor-page.ts`.
- Current: nodes are reordered only by remove + re-add.
- Target: HTML5 drag-and-drop on `.flow-node` cards, dropping into containers
  or between siblings; persist new order via existing node array mutation.
- Work: add `draggable`, `dragstart/dragover/drop` handlers; compute target
  index and splice; support nested containers (then/else/cases/nodes).
- Server: no change (in-memory suite saved on suite save).

## 3. Result list virtualization & grouping (suite editor)
- Location: `renderResults` in `suite-editor-page.ts`.
- Current: renders every result row (fine for small runs).
- Target: virtual scroll for large runs; group by collection/folder/block
  (VS Code groups results under collection+folder headers).
- Work: implement a windowed renderer or reuse a small virtual list; add
  group header elements. Only needed for performance; correctness unaffected.

## 4. Collection import/export dialogs in runner
- Location: `runner-script.ts` collection tree context menu + server routes.
- Current: import/export exist as CLI commands but not in the runner UI.
- Target: context-menu items "Import collection" (file picker → POST) and
  "Export collection" (download JSON/OpenAPI/REST Client).
- Work: file input + fetch to existing `/api/collections/import` (if present)
  or add routes; trigger download via blob URL.
- Server: verify/add import/export routes.

## Notes
- Keep edits surgical and consistent with existing SOLID boundaries.
- After core changes: rebuild core, copy dist to both consumers, typecheck.
- Validate with Playwright scripts in /tmp (ui-result-detail-modal.js etc.).
- Run `git diff --check` before finishing.
