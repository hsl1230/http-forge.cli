# Changelog

All notable changes to @http-forge/cli will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
## 1.3.1 - 2026-12-30

### Added

- `--app` flag for `http-forge launch` to open the runner as a standalone app window (Chrome `--app` mode). Use `--tab` to open in a normal browser tab instead.
- `--app` flag for `http-forge view` to open the viewer as a standalone app window.
- Standalone workspace support: `http-forge view` and `http-forge launch` now work in any folder, including ones without HTTP Forge collections (opens on the welcome pane with empty trees; create or import a collection from the UI).
- `http-forge view` collection editor's **Run collection** button now creates a temporary suite and opens it in the suite editor tab, matching the behavior of the tree context menu's "Run collection".
- `--open` default in `http-forge launch`; `--no-open` to skip opening.
- Runner page now has a VS Code-style status bar with an **MCP** toggle. It shows `MCP ○` when stopped and `MCP ● <port>` when running; clicking it starts/stops an in-process HTTP Forge MCP server. The viewer exposes `/api/mcp/status`, `/api/mcp/start`, and `/api/mcp/stop`, and shuts the runtime down with the viewer.
- `--openApp` / `--openApp` flag alias for `--app`.

### Changed

- Collection editor's **Run collection** button now matches the tree context menu's **Run collection**: creates a temporary suite and opens it in the suite editor tab.
- Removed the leftover `<pre id="run-result">No run yet.</pre>` from the collection editor.
- Aligned all auth types (Bearer, Basic, API Key, OAuth2) in the CLI's auth editor to match the extension's layout and field rendering.
- OAuth2 grant type switching now correctly shows/hides auth code, PKCE, password, and token URL fields.
- Alignment: only fields for the selected auth type are rendered (bearer/basic/apikey/oauth2), rather than rendering all at once and toggling hidden.
- OAuth2 grant type switching (auth code / client credentials / password / implicit) controls visibility of auth code fields, PKCE toggle, password fields, and token URL fields.

### Fixed

- Chrome executable detection hardened: absolute paths checked with `existsSync` (no exec during detection); Chrome/Edge/Brave fallbacks; spawned with detached mode; error fallback to default browser.
- Grant type switching in auth editor now reliably toggles UI fields; auth code fields, PKCE toggle, password fields, and token URL fields all appear/disappear as expected.
- Collection editor's Run Collection now matches tree context menu: creates temp suite and opens suite editor.
- Fresh workspace (`http-forge view` / `http-forge launch`) works without requiring an existing collection.
- Removed leftover `No run yet` placeholder from collection editor body.
- All `npx tsc --noEmit`, `npm run build`, and `npm test` continue to pass.

## 1.3.0 - 2026-12-19

### Added

- `--force` for `schedule`, `architect --apply` and `generate suite --flow-out`: they now refuse (exit 3) to replace an existing file whose content differs.
- `check diagnose` now reports `cascadeGroups` (failures downstream of a failed request whose `{{variable}}` they use) and `flaky` evidence (failures that alternated across at least three comparable runs), as JSON fields, warnings and table sections. Failures are never hidden.
- Canonical CLI command groups: `generate <collection|suite|workflow|client|docs|ai-agent|ai-config>`, `check <qa|review|diagnose|drift|maintain|response>`, `env <list|get|set|unset|import|suggest>`, `list skills`, and `help [command]`.
- Shell completion script command: `http-forge completion <bash|zsh|fish>`.
- `--json` summaries for `capture`, `docs`, `init`, `schedule`, `view`, `launch` (viewer startup), and `generate client`.
- `--preview-hash` binding for `generate ai-agent`, `generate ai-config`, and `suggest-env`/`env suggest`, joining `env set`/`env unset`.
- Shared redacted/bounded `--agent` envelope for `run` (with `--detail`, `--offset`, `--limit`), extended to other machine-readable commands.
- Unified CLI contract: unknown long flags are rejected with exit code 2 and "did you mean" hints; `--format`, `--out`, `--json`, `--help`, `--version`, and `--workspace` aliases are normalized centrally.
- Legacy top-level commands and flags (`generate-suite`, `generate-workflow`, `generate-collection`, `refresh-agents-md`, `generate-ai-agent`, `generate-ai-config`, `generate-from-har`, `qa`, `review`, `diagnose`, `drift`, `maintain`, `validate-response`, `suggest-env`, `env list`, `skills list`, `--output`, `--refresh`, `--openapi-spec`, `--flow-out`) remain supported with deprecation warnings; main help lists them in a `DEPRECATED ALIASES` block and marks each legacy section with its canonical replacement.
- Standardized exit codes: `0` success, `1` runtime error, `2` usage/config error, `3` check/gate failure (assertions, review findings, drift, stale preview).
- TTY-aware default output format for commands that support `json`/`table` (terminal: table; piped: json).
- Added CLI contract test script (`npm test`) covering help groups, unknown flags, deprecation warnings, aliases, JSON output, preview hashes, stale-preview rejection, and shell completion.
- `--agent` now wraps JSON output from read/check/write commands in the shared `{status, summary, data, artifacts, warnings, truncated, nextActions}` envelope with boundary redaction, `--detail summary|full`, and the 64 KiB budget; `run`/`diagnose` keep their native agent output.
- `--preview-hash` binding now covers `architect` (cached reviewed design package; apply does not call the AI provider again), `generate collection|suite|workflow` (hash of the discovered/generation plan), `import collection`, `import env`/`env import`, `docs`, `init`, `schedule`, and `generate-from-har`; stale hashes exit 3 before writes.
- Added `--profile read-only` / `HTTP_FORCE_CLI_PROFILE=read-only`, which blocks mutating commands while allowing reads, previews, and `--dry-run`/`--check` flows.
- Added `--profile preview-required` / `HTTP_FORCE_CLI_REQUIRE_PREVIEW_HASH=1`, which requires `--preview-hash` only for non-deterministic apply flows (`architect --apply`, AI-based `suggest-env`/`env suggest --apply`); deterministic imports/import-like and generated commands remain direct-write. Audited command/subcommand classification in `cli-reference.md`.
- Added `http-forge metrics` to read local opt-in AI-loop counts from `.http-forge/metrics/ai-loop.json`; recording remains behind `HTTP_FORCE_AI_METRICS=1` and contains counts only.

### Changed

- Updated `@http-forge/core` dependency to `^1.3.0`.
- Expanded CLI reference/README documentation for the new validation and maintenance commands.

### Fixed

- `diagnose` rejects unknown options/arguments with a clear error and exit code 2 instead of silently ignoring them.

## 1.2.3 - 2026-12-16
- `proposals` command: `list`, `get` and `reject` the proposals MCP tools record, and `apply` a structural improvement after a `--dry-run` preview (diff + `previewHash`; stale or modified proposals exit 3). Assertion repairs stay MCP-only.
- CLI writes are appended to `.http-forge/audit/mutations.jsonl` with `source: "cli"` (applied and stale-rejected; tool, target, hashes and summary, never values).

### Fixed

- `generate suite --dry-run --flow-out` wrote the flow file during a dry run.
## 1.3.0 - 2026-12-19

### Added

- **`http-forge validate-response`:** validates a JSON response against an OpenAPI success-response schema deterministically, with bounded schema-path errors and exit codes for valid/invalid/input errors.
- **`http-forge maintain`:** opt-in, report-only drift-maintenance workflow (`--policy`) with conflict blocking, timeout handling, report output and non-zero exit codes; never auto-applies suite changes.
- **`http-forge schedule --mode maintenance`:** generates an opt-in scheduled GitHub Actions maintenance workflow that runs `http-forge maintain`, uploads the JSON report and never auto-applies changes.
- Strict invalid-option validation for `http-forge diagnose`.
- Canonical CLI command groups: `generate <collection|suite|workflow|client|docs|ai-agent|ai-config>`, `check <qa|review|diagnose|drift|maintain|response>`, `env <list|get|set|unset|import|suggest>`, `list skills`, and `help [command]`.
- Shell completion script command: `http-forge completion <bash|zsh|fish>`.
- `--json` summaries for `capture`, `docs`, `init`, `schedule`, `view`, `launch` (viewer startup), and `generate client`.
- `--preview-hash` binding for `generate ai-agent`, `generate ai-config`, and `suggest-env`/`env suggest`, joining `env set`/`env unset`.
- Shared redacted/bounded `--agent` envelope for `run` (with `--detail`, `--offset`, `--limit`), extended to other machine-readable commands.
- Unified CLI contract: unknown long flags are rejected with exit code 2 and "did you mean" hints; `--format`, `--out`, `--json`, `--help`, `--version`, and `--workspace` aliases are normalized centrally.
- Legacy top-level commands and flags (`generate-suite`, `generate-workflow`, `generate-collection`, `refresh-agents-md`, `generate-ai-agent`, `generate-ai-config`, `generate-from-har`, `qa`, `review`, `diagnose`, `drift`, `maintain`, `validate-response`, `suggest-env`, `env list`, `skills list`, `--output`, `--refresh`, `--openapi-spec`, `--flow-out`) remain supported with deprecation warnings; main help lists them in a `DEPRECATED ALIASES` block and marks each legacy section with its canonical replacement.
- Standardized exit codes: `0` success, `1` runtime error, `2` usage/config error, `3` check/gate failure (assertions, review findings, drift, stale preview).
- TTY-aware default output format for commands that support `json`/`table` (terminal: table; piped: json).
- Added CLI contract test script (`npm test`) covering help groups, unknown flags, deprecation warnings, aliases, JSON output, preview hashes, stale-preview rejection, and shell completion.
- `--agent` now wraps JSON output from read/check/write commands in the shared `{status, summary, data, artifacts, warnings, truncated, nextActions}` envelope with boundary redaction, `--detail summary|full`, and the 64 KiB budget; `run`/`diagnose` keep their native agent output.
- `--preview-hash` binding now covers `architect` (cached reviewed design package; apply does not call the AI provider again), `generate collection|suite|workflow` (hash of the discovered/generation plan), `import collection`, `import env`/`env import`, `docs`, `init`, `schedule`, and `generate-from-har`; stale hashes exit 3 before writes.
- Added `--profile read-only` / `HTTP_FORGE_CLI_PROFILE=read-only`, which blocks mutating commands while allowing reads, previews, and `--dry-run`/`--check` flows.
- Added `--profile preview-required` / `HTTP_FORGE_CLI_REQUIRE_PREVIEW_HASH=1`, which requires `--preview-hash` only for non-deterministic apply flows (`architect --apply`, AI-based `suggest-env`/`env suggest --apply`); deterministic imports/import-like and generated commands remain direct-write. Audited command/subcommand classification in `cli-reference.md`.
- Added `http-forge metrics` to read local opt-in AI-loop counts from `.http-forge/metrics/ai-loop.json`; recording remains behind `HTTP_FORCE_AI_METRICS=1` and contains counts only.

### Changed

- Updated `@http-forge/core` dependency to `^1.3.0`.
- Expanded CLI reference/README documentation for the new validation and maintenance commands.

### Fixed

- `diagnose` rejects unknown options/arguments with a clear error and exit code 2 instead of silently ignoring them.

## 1.2.3 - 2026-12-16

### Added

- Runner page WebSocket / Socket.IO parity with the VS Code Request Tester: request-type selector (HTTP / WebSocket / Socket.IO), Messages pane (subprotocols, saved text/binary messages with format and base64/hex encoding, Socket.IO namespace/handshake path/client version/transports/auth payload/event listeners), and connection settings (handshake timeout, frame collection timeout, reconnect attempts/interval, max message size). Save persists `requestType` + `websocket`; Run executes unsaved WebSocket configuration headlessly through core and renders the transcript in a new **Frames** response tab. Switching a request back to HTTP clears the stored WebSocket configuration.
- Runner page GraphQL parity: **Fetch Schema** (`/api/graphql/schema` backed by core `GraphQLSchemaService`, resolving `{{variables}}` with a stale-environment fallback), an operation selector that sends `operationName`, a searchable type explorer, and schema-aware completion in the query editor.
- `http-forge capture` now filters browser captures to API requests (`xhr`/`fetch`) by default; `--all` keeps all requests, and `--filter <text>` keeps only requests whose URL contains the text (case-insensitive, Chrome DevTools style). Filtering streams the HAR in place so large captures with embedded static assets can be pruned safely.
- HAR imports (`http-forge import collection --har`, `capture --generate`/`--run`, `generate-from-har`, and `http-forge view` collection upload) now match captured requests against existing defined requests and record matched captures as request history under the environment whose host matches the captured host. If no environment matches the host, a new environment named after the host is created with `baseUrl` set to the captured origin. Unmatched captures are still created in a new collection; if every capture matched, no new collection is created.
- `http-forge view` collection upload reports matched capture count and any newly created environments, and handles HAR imports that only add history without creating a collection.
- Runner and editor pages now track unsaved changes: embedded editors post dirty state to the runner, dirty tabs show an indicator, and closing/reloading with unsaved changes warns the user. Editor tabs preserve per-tab state (request snapshot, response, active tab) and use multiple embedded frames, and in-flight requests show a loading overlay. Suite progress bars render passed/warned/failed segments, summary cards show pass rate and duration, and history runs restore warned and group metadata.
- Shared viewer iconography (`src/view/common/icons.ts`): inline Codicons, the brand SVG, and `/favicon.svg` served and linked across the index, runner, and editor pages. Tree rows show method/transport icons with `WS`/`SIO` badges, suite node-type pickers render icon cards, result group headers show block/folder icons, and the environment editor gains a Duplicate action.

### Changed

- `http-forge view` request detail/run payloads carry `requestType` and `websocket`, so the runner can round-trip WebSocket requests instead of dropping them.
- Added dependency overrides so `@http-forge/codegen` resolves patched `glob` 14.0.9 and `minimatch` 11.0.15, clearing the `npm audit` advisories for the CLI install.

### Fixed

- Runner tree row indentation now comes solely from nested list padding, removing the extra inline left padding that doubled each level's indent.
- Runner tree filtering expands matching branches and lets each twisty collapse/expand within the filtered view; changing the search clears the filtered collapse state so matching branches reset to expanded.

## 1.2.2 - 2026-12-14

### Added

- `http-forge init --template default|examples|openapi` now scaffolds the requested template: `examples` (or `--examples`) seeds an idempotent "Example API" collection with two requests plus an "Example Suite" referencing the list request, and `openapi` writes `.http-forge/openapi/starter.json`.
- `--agent` output now works for every run mode — `run request`, `run collection`, and `run folder` in addition to `run suite`. `formatAgentOutput` normalizes single-request results and emits target-aware re-run hints (`suite` / `collection` / `request`).
- `http-forge capture --generate` turns a capture into a collection immediately, deriving post-response assertions from each observed response; `--run` also executes the generated collection, and `--name` sets the collection name.
- `http-forge import collection --har <file> --assertions` and `http-forge generate-from-har --assertions` derive post-response assertions from the HAR's observed responses (status, content type, JSON body shape via the shared core assertion generator). HAR collection hydration now persists generated post-response scripts.
- `http-forge mock` now uses the shared core mock server module and supports `--spec <file>` (OpenAPI, via AI), `--intent <text>` (natural-language description, via AI), `--json` (print the resolved route table and exit), plus `--collection` with optional `--ai` response bodies. Route matching supports `{{base_url}}` template stripping, `:param` / `{param}` path segments, CORS preflight, and 404 JSON.
- `http-forge skills list` / `run <name>` now read workspace skills through the shared core helpers and accept `--workspace <path>`.
- Runner page console now shows host diagnostics (ModuleLoader module loads/cache hits) at `debug` through `/api/console/logs`, matching the VS Code `HTTP Forge` output channel instead of writing them to the terminal.
- Console entries render the VS Code channel format (`YYYY-MM-DD HH:mm:ss.SSS [level] message`), and a new Level selector (Debug / Info / Warning / Error / Off) filters the console like the VS Code output-channel picker. The selection is persisted per browser and re-applies to buffered history; Clear empties the buffer.

### Changed

- Command help (`http-forge --help` and per-command usage) documents `init`, `mock`, `skills`, `generate-from-har`, `capture --generate/--run`, and the `--agent` flag for all run modes.

### Fixed

- Suite progress bar matches VS Code: it is seeded from the run estimate, the denominator never falls behind the executed count, and the bar reconciles to the requests that actually ran (100%) when the run finishes or is aborted.

## 1.2.1 - 2026-12-12

### Added

- Local vendoring of the Monaco Editor for offline support and improved performance.
- Viewer index page for displaying collections with details.
- Launch command now starts the local web workbench by default, with enhanced VS Code integration.

### Changed

- Refactored Monaco editor integration into a shared module for improved maintainability and consistency.
- Refactored the completion engine and integrated Monaco Editor for enhanced code completion.
- Updated Monaco asset copy behavior to always treat assets as optional.
- Updated header styles for improved layout and spacing.

### Fixed

- Runner Page console now mirrors the VS Code `HTTP Forge` output channel entry for entry: script output keeps its `log`/`info`/`warn`/`error` severity and its `<request name> [<phase>]` source prefix, suite runs emit the channel's `Starting run: …`, `Run error: …`, `Run stopped by user` and `Run complete: …` lines at the same severities and in the same order, and CLI-only status lines (`Run started: …`, per-request `METHOD url → status`, `Started …`) were dropped.

## 1.2.0 - 2026-12-11

### Changed

- `http-forge launch` now starts the local web workbench by default (same server as `http-forge view`) and opens `/runner.html` in the browser. The VS Code profile launcher moved behind `--vscode`; `--test`, `--dev`, `--both`, and `--examples` imply it for backward compatibility. Viewer options (`--collection`, `--workspace`, `--env`, `--host`, `--port`, `--no-open`) are accepted, and `--examples` without `--vscode` clones the examples workspace and serves it in the workbench. Running the viewer in an empty workspace now prints next steps (`http-forge launch --examples` or `http-forge init`).

### Added

- `http-forge view` local web viewer + QA workbench: multi-collection switching, collection/folder/request create-rename-delete, request save, environment selection, editable method/URL/query/header/body/variable/script/settings overrides, context-aware completion, explicit request execution, suite and collection runs, and structured response views (status, headers, body, assertions, console, raw JSON). Loopback by default with a host-header guard and `--env`, `--port`, `--host`, and `--open`.
- `http-forge view` context menus for collection/folder/request/suite/environment tree nodes, plus dedicated editor pages with their own scripts: `collection.html` (Overview/Variables/Authorization/Scripts), `folder.html` (Overview/Authorization/Scripts), `suite.html` (extension-style suite layout with flow-node panel, config/results/statistics/history tabs, and node type/editor modals), and `environment.html` (Variables/Globals). Collection and folder creation is available from collection context menus; folder runs use `/api/run/folder`.
- Suite node editor uses `Suite Ref` (path relative to the suites root, without extension) instead of `Suite Path`, matching the folder-hooks external-suite schema.
- `http-forge view` suite nodes expand to a read-only preview of the referenced suite (fetched fresh from `GET /api/suites/:id/references?ref=...`), with `⋯ → Open Referenced Suite` to edit the real suite. Preview nodes are never persisted. The Suite Ref field autocompletes from the workspace suites, validates live (`Suite not found` / hook-target warnings) and includes an **Open Referenced Suite** button; unresolved refs are flagged with a warning on the node card. The tree shows the resolved suite name (ref as tooltip), planner hook wrappers are marked `(hook)`, preview cards mark disabled nodes, and Open targets the exact suite resolved from the ref. Nested suite refs inside a preview expand on demand, with cycle and depth guards, so a chain of suites can be inspected without leaving the tree. A referenced suite modified after the parent suite's last run is marked `· changed` (with a tooltip), and the marker clears once a new run completes.
- `http-forge view` suite node editor dialogs now match the extension's forms: every node has Label and Guard Condition fields; script and block nodes have Storage (inline/external) plus a Ref input showing the stored ref verbatim, with the extension's datalist and New/Open actions; loop nodes have Max Iterations; script phases read pre-request/post-response and external scripts hide the inline editor. New creates the referenced file immediately (like the extension) and Open launches a dedicated panel — the flow tree for blocks, a code editor for scripts. External blocks are materialized into the flow tree on load (summary `external: <ref>`), and the core creates/moves/removes `blocks/*.block.json` / `scripts/*.js` on save.
- `http-forge view` collections can now be imported and exported from the runner: the collections toolbar `⇩` button and the collection context menu upload Postman / HTTP Forge JSON, OpenAPI JSON or YAML, HAR archives, or cURL text (auto-detected, optional name); the collection context menu downloads Postman JSON, OpenAPI JSON/YAML, or a single REST Client `.http` file.
- `http-forge view` suite results now render through a windowed list above 300 rows: only rows near the viewport are created (fixed-height rows, spacer-based scrolling), while group headers, collapse toggles, row detail modals, and row context menus keep working; console output remains available in the detail modal. Smaller runs keep the previous rich rows with inline console output.
- `http-forge view` Test Suites tree now supports VS Code-style batch runs: ctrl/cmd-click selects multiple suites and **Run selected suites** builds a temporary composite plan, while **Run all suites in folder** includes nested suite folders. Both actions use core `buildCompositeSuite`/`runSuites` semantics (folder `_setup`/`_teardown` hooks bracket the plan once per folder, stable `composite-*` ids), open the plan in the suite editor, and expose its run history under that composite id.
- `http-forge view` request editor Body tab now matches the extension: body type selector (`none`, `form-data`, `x-www-form-urlencoded`, `raw`, `binary`, `GraphQL`), raw format selector (JSON/Text/XML/HTML/JavaScript), form-data and URL-encoded field editors, a raw/Monaco editor, binary file picker, and GraphQL Query/Variables editors. Structured bodies round-trip through request details and are persisted in their canonical `RequestBody` shape; form-data is sent as multipart, and raw/URL-encoded/GraphQL bodies set the matching content type.
- `http-forge view` runner layout improvements: the request editor response section is vertically resizable, the suite editor flow-nodes pane is horizontally resizable, and the runner page no longer shows a whole-page vertical scrollbar.
- `http-forge view` now follows the extension Request Tester layout: one request line with Send/Save/Reset, Params (query parameters + path variables), Authorization, Headers, Body, Scripts, and Settings request tabs, plus Body/Headers/Cookies/Tests/Console/Raw response tabs.
- `http-forge view` left rail now uses extension-style collapsible trees for Collections, Test Suites, and Environments, with per-section management actions (create, rename, delete, run).
- Refactored the `view` command into focused modules: CLI adapter, argument parsing, HTTP server/routes, workspace tree projection, request mappers, HTTP helpers, page rendering, browser assets, and shared types.
- Applied the extension's VS Code dark design language to the browser workbench (title-bar header, sidebar/list colors, tabs, inputs, buttons, tables, badges, modals, context menus) for consistent visual UX across runner and editor pages.
- Restructured the runner into three resizable panes: workspace trees on the left, tabbed request/editor host on the top right, and a console log pane on the bottom right. Collection/folder/suite/environment editors remain separate page modules but render embedded in the editor host via tabs; request and run logs stream into the console pane.
- Limited right-side scrolling to the active editor pane and the HTTP Forge console pane, fixed drag-resizing while an iframe editor is open, and kept console output to concise HTTP Forge channel-style messages instead of full JSON payloads.
- Suite page Results/Statistics/History now render summary cards, per-request pass/fail rows, response-time min/avg/P95/P99/max tables, error summaries, and loadable run history.
- Suite flow nodes are now a foldable tree: every node with children has an expand/collapse twisty, preserving state while editing nested blocks, conditionals, loops, switches, and requests.
- Suite page now mirrors the extension's suite workflow more closely: Suites actions menu (open/new/rename/duplicate/delete/refresh), Run/Stop with abort support, live progress bar and counters, HTML/JUnit export for saved runs, deletable history entries, typed node forms for if/while/for/switch/block, and flow-node context menus matching the extension (edit, open original, reset to collection, enable/disable, remove).
- Result rows in `http-forge view` now open an extension-style response detail modal instead of a JSON summary: a pass/warned/fail header with request name, method/status/duration, and tabs for Response Body (format selector + Copy), Response Headers, Request (URL, method/duration, headers/body), and Tests (summary counts + assertion messages). Details load from the persisted run result through `/api/runs/result`, so live and loaded-history rows both render full details; rows without a stored result fall back to summary information.
- Suite, collection, and folder runs now stream into the workbench through background live runs: the console receives observer and script logs as each request completes, and the suite page updates its summary, Results, and Statistics panels incrementally instead of waiting for the final JSON.
- `http-forge view` gained full parity with the VS Code manual workflow: Run collection / Run folder open a suite editor (temporary suite) instead of running silently; environment Set active updates the tree badge and runner dropdown everywhere; duplicate collection/folder/environment and rename environment; suite-folder create/rename/delete; scripts rely on Monaco (CDN, lazy) with `http-forge-globals.d.ts` IntelliSense and a textarea fallback; the Scripts tab uses VS Code-style vertical Pre-request/Post-response tabs; the request tester gained a Sent Request response tab (Console tab removed — logs go to the HTTP Forge Console pane) and a request History modal backed by `.http-forge/.cache/histories`; the result modal and statistics show HTTP-only time; and flow nodes expose ↑ Move Up / ↓ Move Down plus branch actions (+ Child, + Then, + Else, + Case, + Default) and external-suite (`suite`) nodes.
- `http-forge view` source is organized under `src/view/{common,pages,scripts,server,styles}` with per-resource server route handlers (`server/routes/*`) and split client modules (`scripts/runner-*.ts`, `pages/suite-*.ts`), preserving the same URLs and public behavior.
- `http-forge view` request runs now reuse the viewer's service container instead of bootstrapping a fresh one per request. Cloud secret providers (e.g. GCP Secret Manager) pay their one-time authentication/channel warmup on the first run and subsequent runs are fast, matching the VS Code extension. Runs are serialized on the shared container so run-scoped state cannot interleave.
- `http-forge view` normalizes a request method before selecting it in the editor dropdown, and uses the custom completion popup for URL, query-parameter, header, and variable inputs instead of unreliable native datalist hints.
- `http-forge view` suite flow-node and result-row context menus now match the VS Code suite editor: request nodes expose Edit, Open Original, Reset to Collection, Enable/Disable, and Remove; result rows expose Edit and Open Original. Edit/Open Original open the suite request copy or the original collection request in the workbench request tester, Reset re-syncs the suite snapshot from the collection, and both menus clamp to the viewport so bottom-row actions stay clickable.
- `http-forge view` suite request snapshots can be read, saved, and reset through `/api/suites/:id/requests/:slug` (GET/PUT and `POST …/reset`), reusing the core `TestSuiteStore` folder I/O. Saving from the request tester writes `<suite>/<slug>/request.json` instead of the collection.
- `http-forge view` request history is persisted to `.http-forge/.cache/histories/...` the same way as VS Code, exposed through `/api/history`, and shown in a History modal with View/Replay; request runs share a persistent cookie jar and session variables, and the console reports HTTP-only response time.
- `http-forge view` editor pages no longer show the "HTTP Forge Viewer / Open Request Workbench / Documentation" nav bar; it remains only on the documentation index.
- `http-forge view` request runs report `responseTime` (HTTP only) separately from total `duration`, so statistics and the result modal show network time rather than script time.
- Fixed `http-forge view` script editors failing to parse after a refactor (duplicate helper block) and the `+ Add Node` flow-node picker losing its click handler; flow nodes can be reordered with Move Up / Move Down.
- `http-forge view` `npm run build` now restores the executable bit on `dist/cli.js` so the globally linked `http-forge` binary keeps working after rebuilds.

### Changed

- Version bump to 1.2.0.

## 1.1.6 - 2026-12-07

### Added

- `http-forge inventory build|add|list` for source-agnostic API inventory from source code, imported collections, OpenAPI specs, HAR captures, inline cURL commands, and GraphQL documents, with deterministic merge/dedupe, snapshot merging, and optional JSON snapshots.
- `http-forge docs` for generating static HTML documentation bundles from collections, with `--check` for CI drift detection.
- `http-forge view` local web viewer + request workbench: environment selection, editable method/URL/query/header/body/variable/script/settings overrides, context-aware completion, explicit request execution, and structured response views (status, headers, body, assertions, console, raw JSON). Loopback by default with a host-header guard and `--env`, `--port`, `--host`, and `--open`.
- `http-forge capture` records browser traffic into a HAR 1.2 file via Playwright (optional peer dependency), with headed/interactive capture, configurable wait/timeout, and next-step hints for inventory/import.

## 1.1.5 - 2026-12-04

### Changed

- Version bump to 1.1.5.

## 1.1.4 - 2026-12-03

### Added

- Stable, deterministic IDs for dynamically generated composite test suites so run history is reusable.
- `ensure-workspace --apply` overwrites `AGENTS.md`, `llms.txt`, and `http-forge-globals.d.ts`, and merges missing items into `jsconfig.json` and `lib/package.json`.
- Run output and `--agent` summaries include warned counts from `pm.test.warn()` results.

### Changed

- Version bump to 1.1.4.

## 1.1.3 - 2026-12-02

### Changed

- Version bump to 1.1.3.

## 1.1.2 - 2026-11-30

### Changed
- `run suite` executes embedded suite request copies and request-level scripts.
- Generated suites write status assertions to the request's own post-response script.
- `pm.setNextRequest(...)` flow control, data-driven iterations, and abort handling are shared with the VS Code runner.
- Removed request-node `preRequestScript`/`postResponseScript` fields; legacy suites migrate to `script` nodes.

### Fixed
- Suite runs report `aborted`/`error` status consistently in persisted manifests.
- Final run progress reconciles to the actually executed request count.

## 1.1.1 - 2026-11-28

### Changed

- Upgraded `@http-forge/core` to `^1.1.1`, inheriting collection version pin persistence, external→inline path-like script fixes, request-node pre-script mutation application, folder-suite run-summary lookup, and external ref normalization hardening.
- `run suite` executes embedded suite request copies and request-level scripts, so customized requests run the same way they are edited. `pm.setNextRequest(...)` flow control, data-driven iterations, and abort handling are shared with the VS Code runner.
- Removed request-node `preRequestScript`/`postResponseScript` fields; generated status assertions are written to the request's own post-response script, while workflow capture uses `script` nodes.

### Fixed

- Suite runs now report `aborted`/`error` status consistently in persisted run manifests.

## 1.1.0 - 2026-11-27

### Added

- **AI Features**: `http-forge init` scaffolding, `http-forge skills list/run`, `http-forge mock --ai` for AI-generated mock responses, `http-forge generate-from-har` for HAR-to-collection conversion, `--agent` CLI output mode for LLM-friendly structured output, `--suite-folder` for running suites by folder.
- **Default skills**: 5 default AI skills shipped with templates.

### Changed

- Upgraded `@http-forge/core` to `^1.1.0`, inheriting AI debugging, collection enhancement, agent skills MCP tools, and test suite folder management.
- Suite execution now resolves directory-format suites (`{suite-id}/suite.json`) and external `scripts/`/`blocks/` content, including multi-suite runs. Legacy flat `{suite-id}.suite.json` files still load.
- `run suite` and path-based dispatch work with both suite formats. Path dispatch accepts a directory or a marker file directly — `.../{suite-id}/suite.json`, legacy `.../{suite-id}.suite.json`, `collection.json`, `folder.json`, or `request.json`.
- `list suites` resolves external blocks when counting requests, so suites with external block children report the correct request count.

### Fixed

- Saving or deleting one suite no longer affects other suites on disk.
- Nested external scripts and blocks inside an external block are resolved at execution time instead of being skipped.

## 1.0.9 - 2026-11-25

### Changed

- Upgraded `@http-forge/core` to `^1.0.9`, inheriting test suite folder management, drag-and-drop, and composite suite execution.


## 1.0.8 - 2026-11-23

### Changed

- Upgraded `@http-forge/core` to `^1.0.8`.

## 1.0.7 - 2026-11-20

### Changed

- Upgraded `@http-forge/core` to `^1.0.7`
- Inheriting universal JSON secret bundling and caching across all secret providers.
- Inheriting the cache race condition fix.

## 1.0.6 - 2026-11-18

### Changed

- Upgraded `@http-forge/core` to `^1.0.6`, inheriting the startup metadata cache for large collections.

## 1.0.5 - 2026-11-18

### Changed

- Upgraded `@http-forge/core` to `^1.0.5`, inheriting the Test Suite panel load-time performance fix (O(N²) → O(N) resolution) for large collections.

## 1.0.4 - 2026-11-16

### Changed

- Upgraded `@http-forge/core` to `^1.0.4`, inheriting script debugging support (`vm.Script` with filename), full Chai expect chain in `http-forge-globals.d.ts`, Postman-compatible globals, auto-generated `.github/copilot-instructions.md` and `llms.txt`, and `@types/node` in default `lib/package.json`.

## 1.0.3 - 2026-11-13

### Changed

- Inherited from `@http-forge/core` ^1.0.3: full Chai-style expect chain and Postman-compatible globals in `http-forge-globals.d.ts`, MCP `list_documentation` and `get_documentation` tools, AGENTS.md template extracted to `templates/AGENTS.md` (reduced bundle size), auto-generated `.github/copilot-instructions.md` and `llms.txt` in user projects, `@types/node` and Postman-compatible libraries in default `lib/package.json`.


## 1.0.2 - 2026-11-09

### Added

- `http-forge --version`, `http-forge -v`, and `http-forge version` now print the current CLI version.

### Changed

- Upgraded `@http-forge/core` to `^1.0.3`, inheriting request-body hydration for lazy-loaded `body.json` files during collection, request, and suite execution.

## 1.0.1 - 2026-10-29

### Added

- `http-forge launch --examples` (aliases `--with-examples`, `--clone-examples`) clones `http-forge.examples` into `~/.http-forge-launcher/http-forge.examples` and opens it in test mode.

## 1.0.0 - 2026-10-29

### Added

- **1.0.0 release** — Headless collection/suite/request/folder execution, MCP server lifecycle, API discovery, suite/workflow generation, QA gate, architect, schedule, and AI agent config generation. `@http-forge/core` is open source (MIT).


### Changed

- **`@http-forge/core` upgraded to ^1.0.0** — inherits AGENTS.md template improvements and GraphQL introspection fix.

## 0.3.2 - 2026-10-28

### Added

- **`generate-collection` command** — generate requests from discovered backend endpoints (no suite). Also available as `discover --generate-collection <ref>`.
- **Copilot auto-install** — `http-forge launch` now installs GitHub Copilot + Copilot Chat alongside HTTP Forge in both `--test` and `--dev` modes.

## 0.3.1 - 2026-10-27

### Added

- **`generate-ai-agent` command** — alias for `refresh-agents-md` (`--refresh` == `--apply`) for discoverability under the `generate-*` family.
- **`generate-ai-config` command** — create thin pointer files (`.claude/commands/http-forge.md`, `.github/copilot-instructions.md`, `.opencode/commands/http-forge.md`, `.cursor/rules/http-forge.mdc`) so AI tools discover `.http-forge/AGENTS.md`. Supports `--tool`, `--template` (richer frontmatter), and `--apply`.

## 0.3.0 - 2026-10-26

### Added

- **WebSocket and Socket.IO headless runs** — `run request`, `run collection`, `run folder`, and `run suite` now execute WebSocket and Socket.IO requests stored in collections, with the same transcript, script, and assertion semantics as the extension. Added `ws` and `socket.io-client` dependencies for transport support.

### Changed

- **`@http-forge/core` upgraded to ^0.7.1** — inherits WebSocket/Socket.IO headless execution, mixed-transport runs, Socket.IO handshake options, and AGENTS.md template improvements.

## 0.2.42 - 2026-10-14

### Added

- **`qa` command — one-shot API quality gate** — `http-forge qa --path <project> --collection <ref> --base-url <url>`: discover endpoints from backend source, generate (or reuse) requests, run the deterministic QA suite, and report per-endpoint results as a table or JSON (`--report` writes the full artifact). Reruns are idempotent (method + path matching, nothing duplicated). Exit codes: `0` pass/dry-run, `1` assertion failures, `2` infra error, `3` drift (with `--fail-on-drift`). Supports `--dry-run`, `--ai-assertions`, `--assert-body-schema`, `--env`, `--variables`, `--framework`, and stored-scan drift flags. See `docs/cli-reference.md#qa`.

### Changed

- **`@http-forge/core` upgraded to ^0.6.40** — inherits lazy collection loading (metadata-only startup, on-demand heavy fields) and the `ModuleLoader` stderr fix (CLI `--output json` on stdout is no longer polluted by loader diagnostics).

## 0.2.41 - 2026-09-23

### Added

- **Workspace modes — integrated vs standalone (any name)** — CLI now uses the same `@http-forge/core` workspace discovery as the extension: integrated `workspace/.http-forge/assets/{collections,environments,suites}` **or** standalone `my-standalone/assets/{collections,…}` / bare `collections/` at root (`http-forge-assets` style). Standalone repo name can be anything (`my-standalone`, `acme-tests`); detection is structural (`assets/collections` exists), not name-based. Opening `my-standalone/assets` directly is normalized to `my-standalone`; `my-project/.http-forge/assets` → `my-project`.

### Changed

- **`launch` on Windows now detects Git Bash vs cmd/PowerShell** — `scripts/http-forge.sh` is now correctly used when `http-forge launch` is run from Git Bash on Windows (detected via `MSYSTEM`/`MSYS`/`SHELL` contains `bash`/`BASH_VERSION`/`OSTYPE` `msys`/`TERM_PROGRAM` `mintty`). Previously the launcher always used `http-forge.bat` on `win32`, which failed on `bash`-only syntax. `cmd`/`PowerShell` still use `.bat` via `cmd.exe /d /s /c call`; Git Bash uses `bash` with Windows `C:\` → `/c/` conversion. Help text updated and helpers (`isGitBashOnWindows`, `resolveLauncherScript`) exported for tests.
- **`@http-forge/core` upgraded to ^0.6.39** — inherits workspace-mode config priority (`workspace/http-forge.config.json` **before** `workspace/.http-forge/http-forge.config.json`), config-relative `storage.*`/`history`/`results`/`scripts.modulePaths` resolution, and lazy `.http-forge` creation (no `mkdir` on empty workspace until first collection/suite/env).

## 0.2.38 - 2026-09-22

### Added

- **`refresh-agents-md` command** — dry-run staleness check for the versioned `.http-forge/AGENTS.md` guide (`--workspace`, `--output json|table`); `--apply` backs the current guide up to `AGENTS.md.bak` and writes the latest template. Mirrors the VS Code `HTTP Forge: Refresh AI Agent Guide` command.

### Changed

- **`@http-forge/core` upgraded to ^0.6.38** — inherits the versioned AGENTS.md guide module (no runtime behavior change to runs).

## 0.2.38 - 2026-09-21

### Changed

- **`@http-forge/core` upgraded to 0.6.37** — inherits suite flow alias-parity docs and the `createTempSuiteFromRequest` performance-loop documentation (no runtime change; CLI `run suite`/`run collection`/`run folder` already supported `pm`/`ctx`/`hf` in `SuiteExecutor`). CLI docs now note the `for`-loop `loopCondition` parity.
- **Docs: suite flow notes** — `README.md` and `docs/cli-reference.md` clarify that suite `for`/`while`/`if`/`switch` condition expressions and script nodes all accept `pm`/`ctx`/`hf` interchangeably, mirroring the extension fix in 0.16.38.

## 0.2.31 - 2026-07-23

### Changed

- **`@http-forge/core` upgraded to ^0.6.31** — inherits dynamic HTML report filenames, JUnit `<properties>` output, JUnit regeneration from persisted artifacts, AI-friendly `run-summary.md` generation, and environment-resolved request/proxy configuration.
- **`run folder` documentation clarified** — CLI docs now explain how to target folders whose names contain `/`: keep folder levels separated with ` / ` in the user-facing path, for example `agl-page-composition / TRAY/EPG / AVS5-5304 - TRAY/EPG`.


## 0.2.26 - 2026-07-21

### Changed

- **`@http-forge/core` upgraded to ^0.6.28** — inherits all core fixes: request body allowed for all HTTP methods, live-reload TLS certificates, HTML report body truncation, Postman import hardening, file-watcher rewrite, and reduced result file size.

### Fixed

- **Request body sent for all HTTP methods** — via `@http-forge/core` update, the `FetchHttpClient` no longer strips the body for GET and HEAD requests. CLI-executed requests (including MCP `run_request`) now pass the body through for any HTTP method, matching RFC 9110.

## 0.2.25 - 2026-07-17

### Changed

- **Removed dead `parseShellKind()` function from `launch.ts`** — the function detected the user's shell but its result was only used on Unix where the `.sh` script declares `#!/bin/bash`. The script is now spawned directly so the OS uses the shebang. On Windows all three environments (cmd, PowerShell, Git Bash) use the same `cmd.exe /c` path because `process.platform === 'win32'` is determined by the Node.js binary, not the terminal.

### Fixed

- **`http-forge launch` now works on Windows in cmd, PowerShell, and Git Bash** — the `spawn` call for the `.bat` launcher script now uses `windowsVerbatimArguments: true` and wraps the command in outer quotes to satisfy `cmd.exe /c` quoting semantics. Previously Node.js escaped the inner quotes, causing `"C:\...\http-forge.bat"` to be treated as a literal command name rather than a quoted path.

- **CLI commands now exit cleanly after output** — read-only and terminal commands (`list`, `env list/get`, `copy-as`, etc.) previously printed results but left the process running due to open file watchers. All command handlers now dispose the service container and call an explicit `process.exit()` on completion.

## 0.2.20 - 2026-07-13

### Changed

- **MCP suite flow-tool parity via core runtime update** — CLI MCP server now ships with `@http-forge/core` `^0.6.20`, inheriting flow-first suite behavior and legacy suite-request compatibility alignment:
  - `add_suite_requests` now follows root node insertion semantics matching `add_suite_node` with request nodes.
  - node-path suite tools (`get_suite_node`, `list_suite_node_paths`, `add_suite_node`, `update_suite_node`, `remove_suite_node`, `move_suite_node`) are available through CLI-hosted MCP runtime.
- **`list suites` now uses flow-first request counting** — suite request totals are computed from `suite.nodes` recursively (with legacy `suite.requests` fallback), so CLI suite management reflects flow graph structure correctly.

## 0.2.19 - 2026-07-10

### Fixed

- **No-config backward compatibility for legacy storage/cache paths** — CLI operations now preserve access to historical workspace data through core config resolution fallbacks when no config file exists:
  - collections: `./http-forge-assets`
  - cache/history/results: `./.http-forge-cache/{histories,results}`
- **Config-first precedence unchanged** — when config exists, CLI continues using configured paths.

## 0.2.18 - 2026-07-10

### Changed

- **MCP state path is now configuration-driven** — `http-forge mcp` resolves the state file directory from configured cache/history paths first, with fallback to core defaults.
- **`copy-as` path resolution is now config-only** — request snippet generation now uses configured collections path instead of hardcoded legacy directory fallbacks.
- **CLI help and behavior alignment with config-first model** — command behavior continues to prefer project config values and treat CLI flags as explicit one-off overrides.

## 0.2.15 - 2026-07-08

### Added

- **`env import` command** — import Postman environment exports into HTTP Forge environments:
  - `http-forge env import --postman ./MyEnv.postman_environment.json`
  - Optional `--env <name>` to override target environment name
  - Optional `--overwrite` to replace variables in an existing environment
- **Top-level `import` aliases for consistency**:
  - `http-forge import collection ...` (alias of `generate-collection`)
  - `http-forge import env ...` (alias of `env import`)

### Changed

- **MCP port resolution is now config-first in CLI** — `http-forge mcp start` now defers to `mcp.port` in `http-forge.config.json` when `--port` is not provided (default remains `3100`).
- **MCP documentation alignment** — CLI README and reference docs now clarify config-first port behavior and one-off `--port` override semantics.
- **Import command surface is now canonical** — use `http-forge import collection ...` and `http-forge import env ...`; legacy top-level `generate-collection` and `env import` forms are no longer documented/supported.

## 0.2.12 - 2026-07-06

### Added

- **`generate` command** — `http-forge generate` now provides typed client generation directly from the main CLI command surface:
  - `--input/-i`, `--output/-o`
  - `--collection/-c`, `--request/-r`
  - `--overwrite`, `--types-only`, `--no-barrel`
- **Codegen integration via dependency** — CLI now delegates generation to `@http-forge/codegen`, enabling a single entry command for run + generate workflows.

### Changed

- **README/docs discoverability for generation** — CLI landing docs now include a dedicated `generate` section and link migration guidance to reference docs.
- **Keyword metadata alignment** — package keywords were synced with shared HTTP Forge family search terms while preserving CLI-specific discovery terms.

## 0.2.11 - 2026-07-05

### Added

- **`launch` command** — `http-forge launch` can now start HTTP Forge in UI mode directly from the terminal:
  - `--test` launches the isolated `HTTP Forge` profile
  - `--dev` launches the default VS Code profile with all installed extensions
  - `--both` launches both modes side by side
  - The command automatically selects the correct platform launcher script and forwards workspace arguments.

- **Cross-platform launcher scripts** — added `scripts/http-forge.sh` and `scripts/http-forge.bat` for Linux/macOS and Windows. The scripts can detect VS Code, install it if missing, ensure the extension is installed in the selected profile, and then launch HTTP Forge.

### Changed

- **README split into landing page + reference docs** — the main README is now a short discoverability-first landing page, while detailed command documentation is preserved in `docs/cli-reference.md`.
- **npm package metadata improved for discoverability** — description and keywords now better reflect standalone UI launching, Postman CLI alternative searches, API testing CLI usage, OpenAPI workflows, CI/CD, and MCP server automation.

## 0.2.5 - 2026-06-30

### Added

- **`generate-collection` command** — scaffold a new HTTP Forge collection from an existing source:
  - `--source curl` — parse a curl command string into a request and create a single-request collection
  - `--source postman` — import a Postman 2.x collection export file
  - `--source openapi` — scaffold all paths from an OpenAPI 3.0 JSON/YAML spec
  - `--ai` — use AI to enhance the imported requests with descriptions, assertions, and environment variable suggestions (requires `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`)
  - `--collection <name>` — name for the created collection (default: inferred from the file name or first request)
  - `--workspace <path>` — workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)

- **`suggest-env` command** — analyse a collection and suggest which hard-coded values should become environment variables:
  - Detects repeated literal values across URLs, headers, and bodies and proposes variable names
  - `--collection <ref>` (required) — collection name, slug, or id
  - `--ai` — use AI for detection instead of heuristic rules (requires `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`; ignores `--min-occurrences`)
  - `--min-occurrences <n>` — only suggest values appearing in ≥ N request locations (default: 1; heuristic mode only)
  - `--output json|table` — output format (default: `json`)
  - `--workspace <path>` — workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)

- **`schedule` command** — generate a CI schedule configuration for running a test suite automatically:
  - Outputs a **GitHub Actions workflow** file, a **cron entry**, or both — no daemon required
  - Generated workflow includes: Node 20 setup, `npm install -g @http-forge/cli`, suite run with configurable reporter, artifact upload (30-day retention), and an optional JUnit publish step
  - `--suite <name>` (required) — test suite name, slug, or id
  - `--env <name>` — environment to pass to the run
  - `--cron <expr>` — cron schedule expression (default: `"0 */6 * * *"` — every 6 hours)
  - `--output <path>` — output file path (default: `.github/workflows/http-forge-<suite>.yml`)
  - `--reporter <spec>` — reporter spec, e.g. `junit:results/junit.xml` (default: `junit`)
  - `--no-exit-code` — do not fail the CI job on assertion failures
  - `--format github-actions|cron|both` — what to generate (default: `github-actions`)
  - `--print-cron` — print a cron entry to stdout (alias for `--format cron`)
  - `--workspace <path>` — workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)

## 0.2.3 - 2026-06-28

### Added

- **`list` command** — list workspace resources without starting a run:
  - `http-forge list collections` — all collections (id, name, request count)
  - `http-forge list suites` — all test suites (id, name, request count, iterations)
  - `http-forge list environments` — all environments (name, active, variable count)
  - `http-forge list requests --collection <ref>` — all requests in a collection
    (id, name, method, URL, folder, description), with optional `--folder` filter
  - All subcommands support `--workspace` and `--output json|table`

- **`env` command** — read and write environment variables permanently:
  - `http-forge env list` — all environments (same as `list environments`)
  - `http-forge env get <name>` — show resolved variables for one environment; supports `--output table` and `--no-values`
  - `http-forge env set <env> <key> <value>` — write a variable to the env JSON file on disk (also accepts `key=value` syntax)
  - `http-forge env unset <env> <key>` — delete a variable from the env JSON file
  - `http-forge env select <name>` — change the active environment in config

- **`copy-as` command** — generate cURL, JavaScript `fetch`, or Python code snippets for any request in the workspace

- **`--concurrency <num>` flag** on `run-collection`, `run-folder`, and `run-suite` — parallel virtual users; each runs the full request sequence in order so inter-request dependencies are preserved (default: 1)

- **Symlinked to `@http-forge/core` latest** — `node_modules/@http-forge/core`
  now points to the local workspace source so all new MCP tools and APIs are
  immediately available without a publish cycle.

## 0.2.2 - 2026-06-26

### Added

- **`--reporter <spec>` flag** — generates reports in a single composable flag.
  Accepts `<name>` or `<name>:<path>` (inline path syntax, Playwright-style).
  The flag is repeatable; pass it multiple times to produce several formats in
  one run:
  ```
  --reporter junit:results/junit.xml
  --reporter html:reports/run.html
  --reporter html --reporter junit:results/junit.xml
  ```
  Supported names: `html` (HTML report), `junit` (JUnit XML).

- **`--exit-code` flag** — exits with code 1 when any assertion fails, enabling
  CI pipelines to gate on test results without inspecting JSON output.

- **`run-folder` gains `--no-recursive` support** in `--folder` / `recursive`
  handling; the composite GitHub Action forwards it via the `recursive` input.

- **GitHub Action `action.yml`** — composite action that installs Node, installs
  the CLI, and runs `http-forge run-suite` / `run-collection` / `run-folder`.
  Inputs: `suite`, `collection`, `folder`, `workspace`, `environment`,
  `iterations`, `stop_on_error`, `reporters`, `recursive`, `extra_args`,
  `node_version`, `cli_version`. Output: `all_passed`.

- **`Dockerfile`** — slim Alpine image (`node:20-alpine`) with the CLI
  preinstalled; mount workspace + results volumes for Docker-based CI.

- **CI guide** `docs/ci-guide.md` — comprehensive step-by-step guide covering
  GitHub Actions (composite action and npm install patterns), Docker, Jenkins /
  GitLab CI / CircleCI / Azure Pipelines, multi-environment matrix strategy, PR
  test-result annotations, and troubleshooting.

### Removed

- **`--out <path>` flag removed** — use `--reporter junit:<path>` instead.

### Changed

- **`ParsedArgs.reporters` type changed** from `string[]` to
  `Array<{ name: string; path?: string }>` — the colon-delimited path is parsed
  at the CLI boundary; only reporter names are passed through to
  `@http-forge/core`.

- **`finalizeCiReports`** rewritten to handle both `html` and `junit` reporters
  by name, copying each to its explicit path if provided.

- **README rewritten** with a table of contents, full flag reference for all
  four run commands, a Reporters section, and a CI/CD quick-start.

### Requires

- `@http-forge/core` ^0.7.0.

## 0.1.4 - 2026-06-22

### Changed

- **Unified addressing for `--collection`, `--request`, and `--folder`**: each
  value is now resolved by tier — id, then slug, then display name — stopping at
  the first match, so you can pass whichever is most convenient. `--folder`
  accepts a slash path whose segments are each resolved the same way.
  - `run-request` gained an optional `--folder` flag that scopes request
    resolution to that folder's subtree.
  - When a name matches multiple items, the command lists the candidates (id +
    path) and exits non-zero; pass the id or slug to disambiguate.
  - How each value resolved is printed to stderr, keeping stdout reserved for the
    JSON/table result.

### Fixed

- **Clean stdout for run commands**: the run commands now write only the
  JSON/table result to stdout and route all diagnostics (including core's
  `[ModuleLoader]` and other `console.log`/`console.info` output) to stderr, so
  piping/parsing stdout is reliable.

### Requires

- `@http-forge/core` ^0.4.3.
