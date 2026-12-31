<div align="center">

<a href="https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge">
<img src="https://raw.githubusercontent.com/hsl1230/http-forge/main/resources/http-forge-icon.png" alt="HTTP Forge" width="120"/>
</a>

</div>

# HTTP Forge CLI

[![npm version](https://img.shields.io/npm/v/%40http-forge%2Fcli)](https://www.npmjs.com/package/@http-forge/cli)
[![npm downloads](https://img.shields.io/npm/dm/%40http-forge%2Fcli)](https://www.npmjs.com/package/@http-forge/cli)
[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/henry-huang.http-forge?label=VS%20Code%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge)
[![license](https://img.shields.io/npm/l/%40http-forge%2Fcli)](LICENSE)
[![node](https://img.shields.io/node/v/%40http-forge%2Fcli)](https://www.npmjs.com/package/@http-forge/cli)

**The terminal entry point for HTTP Forge — the API platform built for AI agents.**

Run API tests in CI/CD, launch the standalone UI, and let your AI agent drive the full lifecycle — **Design → Discover → Generate → Edit → Run → Report → Fix** — from the command line. Works with GitHub Copilot, Claude Code, OpenCode, Cursor, and any MCP-compatible client.

Built for Postman-compatible workflows: import Postman collections/environments and run them with Postman-style scripting and assertions. Supports WebSocket and Socket.IO requests headlessly.

For the full interactive experience, run `http-forge launch` (opens the local web workbench in a standalone app window).
With `--vscode`, the launcher ensures VS Code, the HTTP Forge extension, and GitHub Copilot are installed in the target profile before opening it.
**HTTP Forge family:** [VS Code extension](https://marketplace.visualstudio.com/items?itemName=henry-huang.http-forge) · [CLI](https://www.npmjs.com/package/@http-forge/cli) · [Codegen](https://hsl1230.github.io/http-forge/docs/codegen.html) · [Playwright](https://hsl1230.github.io/http-forge/docs/playwright.html) · [Docs](https://hsl1230.github.io/http-forge/docs/)

## Who It Is For

- Developers who want to launch standalone HTTP Forge from terminal.
- Developers who want to run API collections from terminal.
- QA teams who need repeatable suite runs and JUnit reports.
- CI/CD pipelines that need API test gating without a GUI.
- Agent workflows that need MCP server lifecycle commands.

## Why HTTP Forge CLI

- Launch HTTP Forge in standalone UI mode with one command.
- Run API tests in CI/CD without a GUI.
- Use the same HTTP Forge workspace in editor and terminal.
- Generate JUnit, HTML, and AI-friendly Markdown run summaries for team visibility.
- Turn the same collections into typed TypeScript clients and run them in Playwright.
- Manage MCP server lifecycle for agent workflows.
- Work with OpenAPI, environments, and Postman-style scripts in one toolchain.

## Works With

- HTTP Forge workspaces and collections
- OpenAPI specs
- Postman imports
- WebSocket and Socket.IO requests (headless runs)
- GitHub Actions, Jenkins, GitLab CI, and other pipelines

## AI-Native: Works with every AI agent

HTTP Forge ships an MCP server with 60+ tools and a CLI that AI agents can drive directly. No MCP server required — agents can use CLI commands.

| AI Tool | How to connect |
|---|---|
| **GitHub Copilot** | `@http-forge` chat participant (built into the extension) or MCP tools |
| **Claude Code** | Run `http-forge generate-ai-config --tool claude --apply` to create `.claude/commands/http-forge.md` |
| **OpenCode** | Run `http-forge generate-ai-config --tool opencode --apply` to create `.opencode/commands/http-forge.md` |
| **Cursor** | Run `http-forge generate-ai-config --tool cursor --apply` to create `.cursor/rules/http-forge.mdc` |
| **Any MCP client** | `http-forge mcp start --port 3000` then connect your client |

### AI CLI commands

```bash
# Design an API from a plain-English intent (requires OPENAI_API_KEY or ANTHROPIC_API_KEY)
http-forge architect "I need a shopping cart" --apply

# Discover endpoints from backend source code
http-forge discover --path ./backend --output json

# Build a source-agnostic inventory (code + OpenAPI + HAR + cURL + collections)
http-forge inventory build --path ./backend --openapi ./openapi.yaml --out .http-forge/inventory.json

# Capture browser traffic into a HAR file (requires Playwright; API-only by default)
http-forge capture --url http://localhost:3000 --out capture.har
# Filter captured URLs by text
http-forge capture --url http://localhost:3000 --filter "api.example.com" --out capture.har
# Keep all resources including images/scripts/CSS/documents
http-forge capture --url http://localhost:3000 --all --out everything.har

# Capture and import (matched requests become history; unmatched create a collection with assertions)
http-forge capture --url http://localhost:3000 --generate --name "Checkout API"
http-forge capture --url http://localhost:3000 --run

# Serve a local mock API from a collection, OpenAPI spec, or a description
http-forge mock --collection "Payments API" --port 3001 --ai
http-forge mock --spec ./openapi.yaml
http-forge mock --intent "A todo list API with list, create and delete"

# Scaffold a workspace with templates (default, examples, openapi)
http-forge init --template examples

# List or print workspace skills (.http-forge/skills/)
http-forge skills list
http-forge skills run generate-tests

# Generate static HTML docs for a collection
http-forge docs --collection "My API" --out .http-forge/docs/my-api

# Generate a test suite from discovered endpoints
http-forge generate-collection --from-discovery --path ./backend --collection "My API"

# Run a QA gate with AI-written assertion suggestions
http-forge qa --path ./backend --collection "My API" --base-url http://localhost:3000 --ai-assertions

# Explain failures of a saved run: likely cascades and flaky evidence included (exit 3 when failures found)
http-forge check diagnose --run-id <run-id> --agent

# Review proposals recorded by MCP tools; apply a structural one only from its preview
http-forge proposals list --state pending
http-forge proposals apply <id> --dry-run --json        # diff + previewHash
http-forge proposals apply <id> --preview-hash <hash>
http-forge proposals reject <id> --reason "not needed"

# Generate AI agent guide and tool-specific shims
http-forge refresh-agents-md --apply
http-forge generate-ai-config --tool all --apply
```

Add `--agent` to any `run` mode (`request`, `collection`, `folder`, `suite`) for the shared redacted, byte-bounded agent envelope (`status`, `summary`, `data`, `artifacts`, `warnings`, `truncated`, `nextActions`). Use `--detail summary|full`, `--offset`, and `--limit` to control payload size and page failed requests.

Write safety: `HTTP_FORGE_CLI_PROFILE` is a ceiling that `--profile` can only narrow; a `previewHash` covers the target's current state, so a change made after the preview exits 3; existing files are not overwritten without `--force`; `env set` never echoes the value; and CLI writes are recorded in `.http-forge/audit/mutations.jsonl`. Details: [Command groups and conventions](https://github.com/hsl1230/http-forge.cli/blob/main/docs/cli-reference.md#command-groups-and-conventions).

Canonical groups are `generate <collection|suite|workflow|client|docs|ai-agent|ai-config>`, `check <qa|review|diagnose|drift|maintain|response>`, `env <list|get|set|unset|import|suggest>`, and `import <collection|env>`. Legacy top-level commands remain as deprecated aliases. Run `http-forge help <command>` for details; exit codes are `0` success, `1` runtime error, `2` usage/config error, `3` check/gate failure. Shell completion is available via `http-forge completion <bash|zsh|fish>`, and preview-first writers return a `previewHash` for `--preview-hash` apply binding. Capability profiles: `--profile read-only` blocks writes, while `--profile preview-required` requires `--preview-hash` only for non-deterministic apply flows; deterministic imports and generators remain direct-write.

Why both file editing and MCP/CLI exist: see [Agent Surfaces vs. Direct File Editing](https://github.com/hsl1230/http-forge.core/blob/main/docs/developer/AGENT-SURFACES-VS-FILE-EDITING.md).

### The HTTP Forge loop (AI-driven)

Design (from intent) or Discover (from source) → Generate → Edit → Run → Report → Fix ↺ until green

Every stage is available via CLI and MCP. Your AI agent can drive the entire lifecycle — discover endpoints, generate collections and suites, run tests, diagnose failures, and heal broken assertions.

## Postman Compatibility (Import + Run)

HTTP Forge CLI is designed for a full Postman-compatible flow in terminal:
- Import Postman collection exports.
- Import Postman environment exports.
- Run imported requests, folders, collections, and suites in CI/CD.
- Execute Postman-style scripts/assertions during runs.

```bash
# Import Postman collection
http-forge import collection --postman ./MyApi.postman_collection.json

# Import Postman environment
http-forge import env --postman ./MyEnv.postman_environment.json --env staging --overwrite

# Run imported collection using that environment
http-forge run collection "MyApi" --env staging --exit-code
```

## 1-Minute Quickstart

```bash
# 1) Install
npm install --global @http-forge/cli

# 2) Launch the local web workbench
http-forge launch

# 3) Import a Postman collection
http-forge import collection --postman ./MyApi.postman_collection.json

# 4) (Optional) Import a Postman environment
http-forge import env --postman ./MyEnv.postman_environment.json --env staging --overwrite

# 5) Run imported collection
http-forge run collection "MyApi" --env staging --exit-code

# 6) Run a suite with JUnit report for CI
http-forge run suite "smoke-tests" --env staging \
  --reporter junit:results/junit.xml --exit-code

# 7) Generate typed clients from the same collections (run them with @http-forge/playwright)
http-forge generate client --input ./collections --out ./api-clients
```

## Install

```bash
npm install --global @http-forge/cli
```

From monorepo:

```bash
cd http-forge.cli
npm install
npm run build
```

## Core Commands

| Command | Purpose |
|---|---|
| `http-forge launch` | Launch HTTP Forge — web workbench in a standalone app window by default (`--tab` for a browser tab; `--vscode` for the VS Code profile launcher) |
| `http-forge run ...` | Run a request, folder, collection, or suite |
| `http-forge mcp ...` | Start/stop/status for MCP server |
| `http-forge list ...` | List collections, suites, requests, folders, environments |
| `http-forge env ...` | Get/set/unset environment variables |
| `http-forge import ...` | Import collections and Postman environment files |
| `http-forge generate-collection` | Alias for `import collection` (supports `--from-discovery`) |
| `http-forge inventory <build\|add\|list>` | Build, merge, or inspect a source-agnostic API inventory |
| `http-forge init ...` | Scaffold a workspace (`--template default\|examples\|openapi`, `--examples`) |
| `http-forge mock ...` | Serve a local mock API from a collection, OpenAPI spec, or description |
| `http-forge skills ...` | List or print AI skills from `.http-forge/skills/` |
| `http-forge capture ...` | Record browser traffic into a HAR file (API-only by default; `--all`, `--filter <text>`); `--generate`/`--run` also import matched captures as history and run a new collection for unmatched captures (requires Playwright) |
| `http-forge generate-from-har ...` | Import a HAR archive: matched captures become request history under the host-matching environment; unmatched captures create a collection (`--assertions` to derive assertions) |
| `http-forge docs ...` | Generate static HTML documentation for a collection |
| `http-forge view ...` | Serve the local web workbench: docs, request runner, and suite editor |
| `http-forge generate client ...` | Generate typed TypeScript API clients from collections (`--input` / `--out`) |
| `http-forge architect ...` | Design a complete REST API from a natural-language intent |
| `http-forge qa ...` | One-shot API quality gate: discover, generate, run, report |
| `http-forge suggest-env ...` | Detect hardcoded values and suggest env vars |
| `http-forge refresh-agents-md` | Check `.http-forge/AGENTS.md` staleness (`--apply` refreshes with backup) |
| `http-forge generate-ai-agent` | Alias for `refresh-agents-md` (`--refresh` == `--apply`) |
| `http-forge generate-ai-config` | Create thin pointer files so AI tools discover `.http-forge/AGENTS.md` (`--tool claude\|copilot\|opencode\|cursor\|all`) |
| `http-forge diagnose ...` | Diagnose a persisted suite run with deterministic clusters/evidence (`--agent` supported) |
| `http-forge validate-response ...` | Validate a JSON response against an OpenAPI success-response schema |
| `http-forge maintain --policy <file>` | Opt-in report-only drift maintenance workflow (conflict blocking, timeouts, exit codes; no auto-apply) |
| `http-forge schedule ...` | Generate scheduled CI workflow/cron config (`--mode maintenance --policy <file>` for maintenance) |
| `http-forge copy-as ...` | Export request as curl/fetch/python snippet |

## Test suite storage

Suites live in `{suite-id}/suite.json` under `assets/suites/`. A suite can keep
scripts and blocks inline or as external files beside it:

```
assets/suites/{suite-id}/
├── suite.json
├── scripts/setup.js
└── blocks/auth-flow.block.json
```

`http-forge run suite ...` and path-based dispatch (e.g.
`http-forge run paths/to/{suite-id}/suite.json`) resolve external
`scripts/`/`blocks/` content, including when running multiple suites or a suite
folder. Legacy flat `{suite-id}.suite.json` files still load.

## Design an API from a Natural-Language Intent

`http-forge architect` designs a complete REST API from a plain-English intent — endpoints, DTOs, and auth — then generates the full test suite, workflow chains, docs, a legacy `.flow.js` artifact, and a round-trip OpenAPI export in one flow:

```bash
# Design an API (persists the collection; prints the reviewable package)
http-forge architect "I need a shopping cart"

# Approve: persist the suite and write the flow/docs/OpenAPI byproducts
http-forge architect "a todo list" --name "Todo API" \
  --base-url https://api.todo.dev --apply \
  --flow-out ./todo.flow.js --docs-out ./todo.md --openapi-out ./todo.openapi.json
```

Requires an AI provider (`OPENAI_API_KEY` or `ANTHROPIC_API_KEY`). All generated artifacts are tagged `ai_generated: true` so the Phase 2b drift machinery keeps them honest when your code changes. The `.flow.js` output is a legacy artifact: the standalone `http-forge.flow` runner is archived, so execute the persisted suite with `http-forge run`.

## QA Check Your Backend in One Shot

`http-forge qa` discovers endpoints from backend source code, generates (or reuses) requests in a target collection, runs the deterministic QA suite against a live server, and reports per-endpoint results. Reruns are idempotent — requests are matched by method + path and reused, so nothing is duplicated unless the source changed:

```bash
# Preview the plan without creating requests or running
http-forge qa --path ./backend --collection "My API" --base-url http://localhost:3000 --dry-run

# Run the gate against staging and print the table summary
http-forge qa --path ./backend --collection "My API" --base-url http://localhost:3000 --env staging

# CI: fail on drift, archive the machine-readable report
http-forge qa --path ./backend --collection "My API" --base-url $STAGING_URL \
  --env staging --fail-on-drift --report ./qa-report.json --output json
```

Exit codes: `0` pass/dry-run, `2` infra/usage error, `3` gate failure (assertion failures or drift with `--fail-on-drift`). Full options in [CLI reference](https://github.com/hsl1230/http-forge.cli/blob/main/docs/cli-reference.md#qa).

## Generate Typed Clients

Turn HTTP Forge collections into typed, Playwright-ready TypeScript API clients with one canonical command:

```bash
# Generate all collections
http-forge generate client --input ./collections --out ./api-clients

# Generate one collection
http-forge generate client --input ./collections --out ./api-clients --collection forgerock-login

# Generate one request
http-forge generate client --input ./collections --out ./api-clients --request forgerock-login/login-request
```

`--out` and `--output` are both accepted. `http-forge generate --input ...` still works as a deprecated alias. Under the hood this delegates to [`@http-forge/codegen`](https://www.npmjs.com/package/@http-forge/codegen); run the generated clients with [`@http-forge/playwright`](https://www.npmjs.com/package/@http-forge/playwright) or [`@http-forge/playwright/test`](https://hsl1230.github.io/http-forge/docs/playwright.html).

Full guide: [Codegen guide](https://hsl1230.github.io/http-forge/docs/codegen.html) · [Migration notes](https://github.com/hsl1230/http-forge.cli/blob/main/docs/cli-reference.md#migration-from-http-forge-codegen).

## Launch Modes

`http-forge launch` opens the **local web workbench** by default — the same
viewer as `http-forge view` — with the runner opened as a **standalone app
window** (Chrome/Chromium `--app`, no browser tabs/address bar). Use `--tab` to
open it in a normal browser tab, or `--no-open` to skip opening the window. Use
`--vscode` when you want the VS Code profile launcher instead.

```bash
# Default: local web workbench in a standalone app window
http-forge launch

# Open the workbench in a normal browser tab instead
http-forge launch --tab

# Launch the VS Code test profile
http-forge launch --vscode --test

# Launch with your normal VS Code profile (all extensions)
http-forge launch --vscode --dev

# Launch both VS Code profiles
http-forge launch --vscode --both

# Clone the examples workspace and serve it in the workbench
http-forge launch --examples

# Clone the examples workspace and open it in VS Code (test profile)
http-forge launch --examples --vscode

# Open a specific workspace path (viewer); VS Code with --vscode
http-forge launch /path/to/workspace
http-forge launch --vscode --dev /path/to/workspace
```

`--test`, `--dev`, `--both`, and `--examples` imply `--vscode`. Viewer options
(`--collection`, `--env`, `--host`, `--port`, `--open`, `--no-open`, `--app`,
`--tab`) mirror `http-forge view`.

The viewer works in **any folder**, including one with no HTTP Forge
collections: it opens on the welcome pane with empty trees, and you can create
or import a collection from the UI.

In VS Code mode, the launcher auto-detects OS/shell and picks the matching script:
- Linux/macOS: `scripts/http-forge.sh` via `/bin/bash`
- Windows Git Bash (MSYS/MinGW, `MSYSTEM`/`SHELL`/`BASH_VERSION`): `scripts/http-forge.sh` via `bash` (Windows path converted to `/c/...` for MSYS)
- Windows cmd / PowerShell: `scripts/http-forge.bat` via `cmd.exe /d /s /c call`

## Workspace Modes & Config

HTTP Forge CLI uses the same workspace discovery as `@http-forge/core`. Two Git layouts are supported with **any folder name** for standalone:

**Integrated** — `workspace/.http-forge/assets/{collections,environments,suites}` (default). Config priority: `workspace/http-forge.config.json` **before** `workspace/.http-forge/http-forge.config.json`. All `storage.*` / `history` / `results` / `scripts.modulePaths` / cert paths are resolved relative to the config file that defines them (old ` "./.http-forge/assets"` inside `.http-forge` is auto-stripped).

**Standalone (any name)** — clone the forge repo as `my-standalone`, `http-forge-assets`, `acme-tests` and open that folder. `assets/` at root or bare `collections/` at root are both recognized (structural check, not name). `my-standalone/assets` opened directly as workspace → normalized to `my-standalone`; `my-project/.http-forge/assets` → normalized to `my-project`.

**Lazy creation:** opening an empty folder does **not** create `.http-forge` on CLI startup. First `import`, `create`, or `run` that needs persistence creates `assets/collections` and `AGENTS.md` once.

**All commands accept `--workspace <path>`** (default `cwd` or `$HTTP_FORGE_WORKSPACE`). The same priority/relative rules apply regardless of which command you run.

## Common Run Patterns

```bash
# Collection
http-forge run collection "my-api" --env dev --include perRequest

# Suite
http-forge run suite "smoke-tests" --env staging --exit-code

# Request
http-forge run request "Get Users" --collection "my-api" --env dev

# Folder
http-forge run folder "Auth/Login" --collection "my-api" --env dev
```

If a folder name itself contains `/`, keep folder levels separated with ` / ` in the CLI input. Example: `http-forge run folder "agl-page-composition / TRAY/EPG / AVS5-5304 - TRAY/EPG" --collection "reg-agl-sq5"`.

## Local Web Workbench (`view`)

`http-forge view` serves a VS Code-style QA workbench from `localhost` — no
extension required. It is not read-only: requests and suites can be created,
edited, saved, and run from the browser.

```bash
# Start on http://127.0.0.1:4173 (opens /runner.html with --open)
http-forge view --open

# Open in a standalone app window instead of a browser tab
http-forge view --app

# Pick the initially selected collection and environment
http-forge view --collection "Payments API" --env staging --port 8080

# Allow another machine on the LAN to reach it (prints a security warning)
http-forge view --host 0.0.0.0
```

**Pages**

- `/` — workspace documentation index listing **every collection** with its
  request count, linking to per-collection docs and per-request detail pages.
- `/runner.html` — the workbench. It opens on a welcome pane; pick a request or
  suite from the tree to start. Layout: workspace trees on the left, tabbed
  request/editor host on the top right, HTTP Forge console on the bottom right
  (all three panes resizable).
- Embedded editor pages: `collection.html`, `folder.html`, `suite.html`,
  `environment.html` (collection/folder overview, variables, authorization,
  scripts; extension-style suite editor).

**Runner**

- Bottom status bar with an MCP toggle: click to start/stop an in-process MCP
  server (`MCP ○` stopped, `MCP ● <port>` running), mirroring the VS Code
  extension's status-bar item.
- Extension-parity request tabs: Params, Authorization, Headers, Body, Scripts,
  Settings; response tabs: Body, Headers, Cookies, Sent Request, Tests, Raw
  (plus **Frames** for WebSocket/Socket.IO runs). Script logs stream to the
  HTTP Forge console pane.
- Body tab supports `none`, `form-data`, `x-www-form-urlencoded`, `raw`
  (JSON/Text/XML/HTML/JavaScript), `binary`, and `GraphQL` (Query/Variables),
  with structured editors and content-type handling. GraphQL adds **Fetch
  Schema** (introspection via core `GraphQLSchemaService`, resolving
  `{{variables}}` in the URL/headers), an operation selector sent as
  `operationName`, a searchable type explorer, and schema-aware completion.
- Request-type selector for HTTP, WebSocket, and Socket.IO. WebSocket requests
  hide the method/body panes, force `GET`, and add a Messages pane
  (subprotocols, saved text/binary messages, Socket.IO namespace/handshake
  path/client version/transports/auth payload/event listeners) plus connection
  settings (handshake timeout, frame collection timeout, reconnect
  attempts/interval, max message size). Save persists `requestType` +
  `websocket`; Run executes unsaved configuration headlessly and renders the
  `{protocol, frames, close}` transcript in the Frames tab. Switching back to
  HTTP clears the stored socket configuration.
- Monaco script editors (lazy CDN load, textarea fallback) with
  `http-forge-globals.d.ts` IntelliSense.
- Context-aware completion for URL, query/header names, variables, and common
  `pm` APIs (`Ctrl/Cmd+Space`).
- History modal per request backed by `.http-forge/.cache/histories`
  (View/Replay), same format as the VS Code extension.
- Import from the Collections toolbar or context menu (Postman / HTTP Forge
  JSON, OpenAPI JSON/YAML, HAR, cURL; auto-detected) and export (Postman,
  OpenAPI JSON/YAML, or a single REST Client `.http` file).

**Suites**

- Extension-style suite editor with a foldable flow-node tree, typed
  node editors, request snapshots, and `suite` nodes that reference external
  suites (Suite Ref autocomplete + validation).
- Live run progress and incremental results; HTML/JUnit export; results,
  statistics (HTTP round-trip percentiles), and history tabs; windowed result
  rendering above 300 rows.
- **Run selected suites** (ctrl/cmd multi-select) and **Run all suites in
  folder** (nested folders included) build the same temporary composite plans
  as VS Code, with folder `_setup`/`_teardown` hooks.

**Options**

| Option | Purpose |
|---|---|
| `--collection <ref>` | Initially selected collection (id, slug, or name) |
| `--workspace <path>` | Workspace folder (default `$HTTP_FORGE_WORKSPACE` or cwd) |
| `--env <name>` | Initial runner environment |
| `--host <host>` | Bind host (default `127.0.0.1`) |
| `--port, -p <port>` | Bind port (default `4173`; `0` picks a free port) |
| `--open` | Open the runner in the default browser |

The server binds to loopback with a host-header guard. Binding to a non-loopback
host prints a warning because anyone who can reach the port can execute requests.
For TLS-inspecting proxies, set `HTTP_FORGE_CA_CERT` (or `request.tls.caPath`) to
append a private root CA — see
[CLI reference](https://github.com/hsl1230/http-forge.cli/blob/main/docs/cli-reference.md#corporate-tls-inspection--private-cas-windows).

## CI/CD Example

```bash
http-forge run suite "smoke-tests" \
  --env staging \
  --reporter junit:results/junit.xml \
  --exit-code
```

Use this in CI to fail the pipeline on assertion failures and publish JUnit artifacts.

## MCP Port Configuration

For `http-forge mcp start`, CLI uses `mcp.port` from `http-forge.config.json` by default (fallback `3100`).
Use `--port` to override for a single run.

```bash
# Uses mcp.port in http-forge.config.json (default 3100)
http-forge mcp start

# One-off override
http-forge mcp start --port 3201
```

## Detailed Docs

- Full CLI reference: [docs/cli-reference.md](https://github.com/hsl1230/http-forge.cli/blob/main/docs/cli-reference.md)
- Capture — Browser Traffic to API Tests: [docs/capture.md](https://github.com/hsl1230/http-forge.cli/blob/main/docs/capture.md)
- CI guide: [docs/ci-guide.md](https://github.com/hsl1230/http-forge.cli/blob/main/docs/ci-guide.md)
- Example workflow: [docs/ci-example.yml](https://github.com/hsl1230/http-forge.cli/blob/main/docs/ci-example.yml)
- Codegen guide: [Generate typed TypeScript clients](https://hsl1230.github.io/http-forge/docs/codegen.html)
- Playwright guide: [Playwright with HTTP Forge](https://hsl1230.github.io/http-forge/docs/playwright.html)
- HTTP Forge docs: [hsl1230.github.io/http-forge/docs](https://hsl1230.github.io/http-forge/docs/)

## License

MIT
