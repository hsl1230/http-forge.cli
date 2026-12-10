# Remaining VS Code ↔ CLI Runner Parity Work

Status: Phase A and Phase B are complete (see CHANGELOG 1.1.6). This file tracks
what is still open.

## Completed since the original list
- Add-request **search**: the suite node editor's request picker now has a
  Search input filtering the request dropdown by method/name/path.
- Node reordering: implemented as **↑ Move Up / ↓ Move Down** context-menu
  actions (reliable replacement for HTML5 drag-and-drop, which was removed).
- Result list **grouping**: results group by collection/group path with
  collapsible headers; single-group runs render flat.

## Still open
### Collection import/export dialogs in runner (`src/view/scripts/`)
- Import/export exist as CLI commands but not in the runner UI.
- Target: context-menu items "Import collection" (file picker → POST) and
  "Export collection" (download JSON/OpenAPI/REST Client).
- Server: verify/add import/export routes.

### Result virtualization (very large runs)
- `renderResults` renders every row; grouping is implemented but a windowed
  renderer is not. Only matters for multi-thousand-result runs.

## Notes
- Keep edits surgical and consistent with the SOLID module layout.
- After core changes: rebuild core, copy dist to both consumers, typecheck.
- Validate with Playwright scripts in /tmp (e.g. `ui-move-node-test.js`).
- Run `git diff --check` before finishing.
