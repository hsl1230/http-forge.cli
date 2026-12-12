# Remaining VS Code ↔ CLI Runner Parity Work

Status: Phase A and Phase B are complete (see CHANGELOG 1.2.0). This file tracks
what is still open.

## Completed since the original list
- Add-request **search**: the suite node editor's request picker now has a
  Search input filtering the request dropdown by method/name/path.
- Node reordering: implemented as **↑ Move Up / ↓ Move Down** context-menu
  actions (reliable replacement for HTML5 drag-and-drop, which was removed).
- Result list **grouping**: results group by collection/group path with
  collapsible headers; single-group runs render flat.
- Collection **import/export** in the runner: toolbar/context-menu upload for
  Postman / HTTP Forge JSON, OpenAPI (JSON/YAML), HAR, and cURL; collection
  context-menu downloads for Postman JSON, OpenAPI (JSON/YAML), and a single
  REST Client `.http` file.
- Result **virtualization**: runs above 300 rows render only the rows near the
  viewport (fixed-height rows + spacer), preserving group headers, collapse,
  detail modals, and context menus. Smaller runs keep rich rows.
- **Batch suite runs**: ctrl/cmd-click multi-select plus **Run selected suites**
  and **Run all suites in folder** build the same temporary composite plans as
  VS Code (`Folder: <name>` / `Selected Suites (<n>)`, folder hooks once per
  folder, stable `composite-*` ids) and open them in the suite editor.
- **Request Body tab**: the runner now has the extension's body type selector,
  raw format selector, form-data/URL-encoded field editors, binary picker, and
  GraphQL Query/Variables editors. Save and Run use the canonical `RequestBody`
  shape; core `runRequest` accepts structured body overrides and the Node HTTP
  client sends form-data as multipart.

## Still open
None.

## Notes
- Keep edits surgical and consistent with the SOLID module layout.
- After core changes: rebuild core, copy dist to both consumers, typecheck.
- Validate with Playwright scripts in /tmp (e.g. `ui-move-node-test.js`).
- Run `git diff --check` before finishing.
