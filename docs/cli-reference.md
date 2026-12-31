# HTTP Forge CLI

Command-line interface for executing HTTP Forge collections, test suites, and MCP server operations — with built-in CI/CD support including JUnit and HTML reports.

## Table of Contents

- [Installation](#installation)
- [Commands](#commands)
  - [import](#import)
  - [launch](#launch-command)
  - [run](#run-command)
  - [init](#init-command)
  - [mock](#mock-command)
  - [skills](#skills-command)
  - [generate](#generate)
  - [suggest-env](#suggest-env)
  - [discover](#discover)
  - [inventory](#inventory)
  - [capture](#capture)
  - [generate-from-har](#generate-from-har)
  - [docs](#docs)
  - [view](#view)
  - [architect](#architect)
  - [generate-suite](#generate-suite)
  - [generate-workflow](#generate-workflow)
  - [drift](#drift)
  - [qa](#qa)
  - [diagnose](#diagnose-command)
  - [proposals](#proposals-command)
  - [validate-response](#validate-response-command)
  - [maintain](#maintain-command)
  - [schedule](#schedule)
  - [mcp](#5-manage-mcp-server)
  - [copy-as](#6-copy-as-code-snippet)
  - [list](#7-list-workspace-resources)
  - [env](#8-manage-environment-variables)
- [Reporters](#reporters)
- [CI/CD Integration](#cicd-integration)
- [Variables & Secrets](#variables--secrets)
- [Environment Variables](#environment-variables)
- [Exit Codes](#exit-codes)
- [Output Format](#output-format)

---

## Installation

```bash
npm install --global @http-forge/cli
```

Or use directly from the monorepo:

```bash
cd http-forge.cli
npm install
npm run build
```

---

## Workspace Modes & Config Resolution

The CLI delegates to `@http-forge/core` `ConfigService` — same rules as the extension. Two Git layouts are supported, and the **standalone repo name can be anything** (`my-standalone`, `http-forge-assets`, `acme-tests`):

**Integrated** — `workspace/.http-forge/assets/{collections,environments,suites}` (default, `.http-forge` literal).  
**Standalone** — clone the forge repo itself and open that folder: `assets/` at root or bare `collections/` at root (`http-forge-assets` today). Detection is structural (`assets/collections` or `collections` exists), not name-based. Opening `my-standalone/assets` directly as `--workspace` is normalized to `my-standalone`; `my-project/.http-forge/assets` → `my-project`.

*No config:* probes `workspace/.http-forge/assets` → `workspace/assets` → `workspace/http-forge-assets` → bare `workspace` for `collections`.  
*With config:* priority is `workspace/http-forge.config.json` **before** `workspace/.http-forge/http-forge.config.json`. All `storage.root` / `history` / `results` / `scripts.modulePaths` / `restClientExport.path` / cert paths are resolved **relative to the config file** (`path.join(configDir, …)`). Old `"./.http-forge/assets"` inside `.http-forge` is auto-stripped for backward compat.

**Lazy creation:** running `http-forge` on an empty folder does **not** create `.http-forge` on startup. First `import`, `architect --apply`, `generate-suite` (non-dry-run), or `run` that needs persistence creates `assets/collections` and `.http-forge/AGENTS.md` once. All commands accept `--workspace <path>` (default `cwd` or `$HTTP_FORGE_WORKSPACE`).

---

## Command Groups and Conventions

Canonical entry points:

```text
http-forge generate <collection|suite|workflow|client|docs|ai-agent|ai-config>
http-forge check <qa|review|diagnose|drift|maintain|response>
http-forge env <list|get|set|unset|import|suggest>
http-forge import <collection|env>
```

Legacy top-level commands remain as deprecated aliases and print a warning on
stderr (`generate-suite` → `generate suite`, `qa` → `check qa`,
`refresh-agents-md` → `generate ai-agent`, `suggest-env` → `env suggest`,
`generate-from-har` → `import collection --har`, `env list` → `list environments`,
`skills list` → `list skills`).

`http-forge completion <bash|zsh|fish>` prints a completion script. Preview-first
writers (`env set`/`unset`, `env import`/`import env`, `import collection`,
`generate ai-agent`, `generate ai-config`, `suggest-env`/`env suggest`,
`architect`, `generate collection|suite|workflow`, `generate docs`/`docs`,
`generate-from-har`, `init`, `schedule`) return a SHA-256 `previewHash`; pass it
back with `--preview-hash` to reject stale plans/changes. `architect
--preview-hash <hash> --apply` applies the exact previewed design package without
calling the AI provider again. Machine-readable commands default to `table` on
a TTY and `json` when piped; pass `--json`/`--format` explicitly to override.
`--agent` wraps the JSON output of read/check/write commands in the shared agent
envelope (except `run`/`diagnose`, which already emit their own agent output),
with boundary redaction, `--detail summary|full` projection, and the 64 KiB
budget. `--profile read-only` (or `HTTP_FORGE_CLI_PROFILE=read-only`) blocks
mutating commands while allowing reads, previews, and `--dry-run`/`--check`
flows. `--profile preview-required` (or `HTTP_FORGE_CLI_REQUIRE_PREVIEW_HASH=1`)
requires `--preview-hash` only for non-deterministic apply flows
(`architect --apply`, `suggest-env`/`env suggest --ai --apply`). Deterministic
commands — imports (`import collection`, `import env`), `generate
collection|suite|workflow|client|docs|ai-agent|ai-config`, `docs`, `init`,
`schedule`, `env set`/`unset`, and `generate-from-har` — remain direct-write
exempt. `http-forge metrics` reads local opt-in AI-loop counts
(`HTTP_FORGE_AI_METRICS=1` enables recording; counts only, no upload).

Write safety:

- **Profile ceiling.** `HTTP_FORGE_CLI_PROFILE` (or `HTTP_FORGE_CLI_REQUIRE_PREVIEW_HASH=1`)
  sets the ceiling; `--profile` can only narrow it. An agent running under
  `HTTP_FORGE_CLI_PROFILE=read-only` cannot pass `--profile full` to write.
  Profiles are a guardrail for cooperative agents, not a security boundary.
- **State-bound previews.** A `previewHash` covers the arguments *and* the
  current state of the target (the env value being replaced, the files being
  overwritten). If someone else changes the target after the preview, the apply
  is rejected with exit `3`.
- **No silent overwrites.** `schedule`, `architect --apply` and
  `generate suite --flow-out` refuse (exit `3`) to replace an existing file
  whose content differs; review with `--dry-run`, then pass `--force`. Tool-owned
  output folders (`docs`, `inventory`, `capture`) are regenerated without it.
- **Values are not echoed.** `env set` reports `value: "(set)"` instead of the
  value. Secret-looking values found by `import collection --curl` and
  `suggest-env` are shown as `(hidden, N chars)`. `env get` still shows values
  unless `--no-values` (or `--agent`, which redacts them).
- **Audit trail.** Applied and rejected writes are appended to
  `.http-forge/audit/mutations.jsonl` with `source: "cli"` — the same log the
  extension and MCP server use. Entries hold the tool, target, hashes and a
  summary, never values.

Global conventions:

- `--workspace` / `-w` and `--help` are common options; `--json` is available on every command with machine-readable output.
- `--format json|table|markdown` is the canonical output-format flag; `--output`
  remains accepted for compatibility.
- `--out <path>` is the canonical file/directory output flag where supported.
- `--agent` emits the shared `{status, summary, data, artifacts, warnings, truncated, nextActions}` envelope on machine-readable commands; `run`/`diagnose` keep their native agent output. Non-JSON/interactive commands leave output unchanged.
- Unknown long flags are rejected with exit code `2` and a "did you mean" hint.
- `http-forge help <command>` (and `<group> <subcommand>`) shows help anywhere.

## Commands

### `import` / `generate-collection`

`generate-collection` is a deprecated alias for the source-discovery path of
`generate collection`; use `import collection` for curl/Postman/OpenAPI/HAR files.


Import collections and Postman environment files.

```bash
# Import a collection
http-forge import collection --postman ./MyApi.postman_collection.json
http-forge import collection --openapi ./openapi.yaml --name "Payments API" --create-envs --env staging
http-forge import collection --har ./capture.har --name "Session Traces" --assertions

# Import a Postman environment file
http-forge import env --postman ./MyEnv.postman_environment.json
http-forge import env --postman ./MyEnv.postman_environment.json --env staging --overwrite
```

**Targets:**
- `collection` — Import from curl command, Postman collection export, OpenAPI spec, or HAR archive
- `env` — Import Postman environment JSON file

---

### `generate client`

Generate typed TypeScript API clients from HTTP Forge collections.

```bash
# Generate all collections
http-forge generate client --input ./collections --out ./api-clients

# Generate one collection
http-forge generate client --input ./collections --out ./api-clients --collection forgerock-login

# Generate one request
http-forge generate client --input ./collections --out ./api-clients --request forgerock-login/login-request
```

**Required:**
- `--input, -i <path>` — Input directory containing collections
- `--out, -o <path>` — Output directory for generated files (`--output` is accepted as an alias)

**Optional:**
- `--collection, -c <name>` — Generate single collection
- `--request, -r <path>` — Generate single request
- `--overwrite` — Overwrite existing files
- `--types-only` — Generate only type definitions
- `--no-barrel` — Skip barrel (`index.ts`) generation

### Migration from `http-forge-codegen`

`http-forge-codegen` remains as a legacy alias. Preferred command is `http-forge generate client`:

- `http-forge-codegen -i ./collections -o ./api-clients` → `http-forge generate client -i ./collections -o ./api-clients`
- `http-forge-codegen -i ./collections -o ./api-clients -c forgerock-login` → `http-forge generate client -i ./collections -o ./api-clients -c forgerock-login`
- `http-forge-codegen -i ./collections -o ./api-clients -r forgerock-login/login-request` → `http-forge generate client -i ./collections -o ./api-clients -r forgerock-login/login-request`

### `launch` command

Launch HTTP Forge. By default `launch` starts the **local web workbench** (the
same server as `http-forge view`) and opens `/runner.html` as a **standalone app
window** (Chrome/Chromium `--app`, no browser tabs/address bar). Use `--tab` to
open a normal browser tab, or `--vscode` for the VS Code profile launcher.

```bash
# Default: local web workbench in a standalone app window
http-forge launch

# Open the workbench in a normal browser tab instead
http-forge launch --tab

# Web workbench with an initial collection/environment and a fixed port
http-forge launch --collection "Payments API" --env staging --port 8080

# Start the workbench without opening a window (e.g. SSH / headless)
http-forge launch --no-open

# VS Code launcher: isolated "HTTP Forge" profile
http-forge launch --vscode

# VS Code launcher: normal profile / both profiles
http-forge launch --vscode --dev
http-forge launch --vscode --both

# Examples workspace: served by the workbench, or opened in VS Code
http-forge launch --examples
http-forge launch --examples --vscode
```

**Options (viewer, default mode):**
- `--collection <ref>` — Initially selected collection (id, slug, or name)
- `--workspace <path>` — Workspace folder (default `$HTTP_FORGE_WORKSPACE` or cwd; a trailing positional path is also accepted)
- `--env <name>` — Initial runner environment
- `--host <host>` — Bind host (default `127.0.0.1`)
- `--port, -p <port>` — Bind port (default `4173`; `0` picks a free port)
- `--open` — Open the viewer in the browser (default for launch)
- `--no-open` — Do not open the viewer
- `--app` — Open the viewer as a standalone app window (Chrome `--app` mode; default for launch)
- `--tab` — Open the viewer in a normal browser tab instead of an app window

**Options (VS Code launcher, `--vscode`):**
- `--test` — Launch with isolated `HTTP Forge` profile (default)
- `--dev` — Launch with `Default` profile (all your extensions)
- `--both` — Launch two instances: test + dev

**Options (both):**
- `--examples` — Clone `http-forge.examples` and open it. Without `--vscode` it is served by the workbench; with `--vscode` it opens the test profile. Aliases: `--with-examples`, `--clone-examples`
- `--help` — Show launcher help

`--test`, `--dev`, `--both`, and `--examples` imply `--vscode`.

**Notes:**
- The viewer works in any folder, including one with no HTTP Forge collections: it opens on the welcome pane with empty trees, and you can create or import a collection from the UI.
- Shell/OS is detected automatically and the matching launcher is used:
  - Linux/macOS: `http-forge.sh` via `/bin/bash`
  - Windows Git Bash (detected via `MSYSTEM`/`MSYS`/`SHELL` contains `bash`/`BASH_VERSION`/`OSTYPE` `msys`/`TERM_PROGRAM` `mintty`): `http-forge.sh` via `bash` (Windows `C:\` path converted to `/c/` for MSYS)
  - Windows cmd / PowerShell (`POWERSHELL_DISTRIBUTION_CHANNEL` / `PSExecutionPolicyPreference`): `http-forge.bat` via `cmd.exe /d /s /c call`
- The launcher ensures the HTTP Forge extension is installed in the target profile before opening VS Code.
- On Windows, launching from Git Bash correctly runs the `.sh` script (previously always used `.bat` and failed on `bash`-only syntax).

---

### `run` command

Execute requests using the positional form `http-forge run <type> <name>`:

```bash
# Run a collection by name
http-forge run collection "Auth Flow" --env staging

# Run a test suite by name or id
http-forge run suite "Regression" --env prod --stop-on-error --exit-code

# Run multiple test suites as a single combined report
http-forge run suite --suites "Login Flow,Token Refresh,Logout" --env prod

# Run all test suites
http-forge run suite --all-suites --env prod

# Run all suites in a folder
http-forge run suite --suite-folder "initialization" --env prod

# Run a single request (needs --collection)
http-forge run request "Login" --collection "Auth" --env dev

# Run all requests under a folder (needs --collection)
http-forge run folder "Auth/Login" --collection "Auth" --env dev
```

If a folder name itself contains `/`, separate folder levels with ` / ` in the user-facing path. Example: `http-forge run folder "agl-page-composition / TRAY/EPG / AVS5-5304 - TRAY/EPG" --collection "reg-agl-sq5" --env dev`.

`--env` is a short form of `--environment`. Both default to `$HTTP_FORGE_ENV` when not set.

`--agent` works in every run mode (`request`, `collection`, `folder`, `suite`, and `run suite --suites/--all-suites/--suite-folder`). It implies `--output json` and prints the shared agent envelope after boundary redaction and byte bounding:

```json
{
  "status": "success",
  "summary": "0/2 passed, 0 warned, 2 failed",
  "data": {
    "summary": { "total": 2, "passed": 0, "warned": 0, "failed": 2, "allPassed": false },
    "failedRequests": [{ "name": "Get user", "method": "GET", "url": "…", "status": 404, "error": "HTTP 404", "suggestion": "" }]
  },
  "artifacts": [],
  "warnings": [],
  "truncated": false,
  "nextActions": [{ "tool": "http-forge", "args": { "command": "http-forge run collection \"Users API\" --env <env> --agent" }, "why": "Fix 2 failed request(s), then re-run to verify." }]
}
```

- `--detail summary|full` — `summary` drops heavy bodies/headers/results (default for `--agent`); `full` keeps them until the 64 KiB budget.
- `--offset <n>` / `--limit <n>` — page `data.failedRequests` (default 50, max 200); truncation is reported in `truncated`/`warnings`.
- Run output is redacted at the CLI boundary (`redactMcpResult`), and `--json` run output uses the same redaction, detail, and byte budget.

#### Suite storage and external content

Suites live in `{suite-id}/suite.json` (legacy flat `{suite-id}.suite.json` files
still load). A suite may store scripts and blocks inline or as external files
beside it:

```
assets/suites/{suite-id}/
├── suite.json
├── scripts/setup.js
└── blocks/auth-flow.block.json
```

`run suite`, `--suites`, `--all-suites`, `--suite-folder`, and path-based dispatch
all resolve external `scripts/*.js` and `blocks/*.block.json` at execution time.
Nested external blocks inside an external block are resolved too, and each suite
in a multi-suite run resolves content relative to its own directory.

### `diagnose` command

Classify failures in a persisted suite run and emit the same deterministic
clusters and value-safe evidence used by MCP and the VS Code suite results view.

```bash
# Human-readable diagnosis
http-forge diagnose --run-id <run-id>

# Agent/CI JSON output
http-forge diagnose --run-id <run-id> --agent

# Restrict the lookup and page through large runs
http-forge diagnose --run-id <run-id> --suite "Payments Regression" --offset 50 --limit 50 --agent
```

The command searches saved suite runs in the workspace. `--limit` is capped at
50, and truncated responses include a next-page command. Exit code `0` means no
failed requests, `3` means failures were diagnosed, and `2` means arguments or
saved-run lookup failed.

Two additions help an agent avoid fixing the wrong thing. Neither removes a
failure from `diagnoses`:

- `cascadeGroups` — a failed request that sets a `{{variable}}` (for example a
  login that stores `token`) and the later failed requests that use it. Fix the
  root first. Requests with more than one possible producer are left ungrouped.
- `flaky` — failed requests whose outcome alternated across at least three
  comparable runs (same environment, target and runner settings). Those
  diagnoses also carry `flaky: true`; re-run before changing assertions.

Both also appear as `warnings` and as sections in the table output. Unknown options/arguments are rejected with exit code 2.

### `proposals` command

Review the proposals that MCP tools record in `.http-forge/proposals`, shared
with the VS Code extension and the web workbench.

```bash
http-forge proposals list --state pending
http-forge proposals get <id> --agent
http-forge proposals reject <id> --reason "the 404 check is intended"

# Structural improvements: preview, then apply exactly that preview
http-forge proposals apply <id> --dry-run --json      # diff + previewHash
http-forge proposals apply <id> --preview-hash <hash>
```

- `list` filters with `--kind assertion_repair|structural_improvement` and
  `--state pending|applying|applied|rejected`.
- `apply` handles `structural_improvement` only. The preview hash covers the
  proposal and the target collection's current requests; if either changed
  after the preview, the apply is refused with exit `3`. A proposal file edited
  after it was created is also refused with exit `3`.
- Assertion repairs are not applied from the CLI: they need the run held by the
  MCP server and the host's approval prompt. Apply them with the MCP tool
  `apply_assertion_repair`, or reject them here.
- `reject` and `apply` are writes: blocked by the read-only profile and recorded
  in `.http-forge/audit/mutations.jsonl`.
- The CLI never rewrites proposal files just by listing them. A proposal left in
  `applying` by a crashed MCP server shows as `applying` until an MCP server
  starts again and resets it to `pending`.

Exit codes: `0` success, `1` not found or not applicable (not pending, assertion
repair), `2` usage, `3` preview missing or stale, or proposal modified.
### `validate-response` command

Validate a JSON response body against an OpenAPI success-response schema using
the shared deterministic JSON-schema validator.

```bash
http-forge validate-response --spec openapi.json --method GET --path /users/1 \
  --body-file response.json --output json
```

Options: `--spec <file>`, `--method <METHOD>`, `--path <path>`, `--body <json>`
or `--body-file <file>`, optional `--status <code>`, `--workspace <path>`, and
`--output json|table`. Exit code `0` valid, `1` invalid response, `2` invalid
input or file error.

### `maintain` command

Opt-in, report-only drift-maintenance workflow. It never auto-applies suite
changes and blocks proposals with user-edit conflicts.

```bash
http-forge maintain --policy maintenance-policy.json --output json \
  --report maintenance-report.json
```

The policy must set `enabled: true`; fields include `projectPath`,
`storedGitHash`, `storedScannedAt`, `staleEndpointIds`, `suites`,
`baseContent`, `regeneratedContent`, `reportPath`, and `timeoutMs`. Exit code
`0` clean/disabled, `1` conflicts or actionable failures, `2` invalid input or
timeout.

### `mock` command

Serve a local mock API from a collection, an OpenAPI spec, or a natural-language description:

```bash
http-forge mock --collection "Payments API" --port 3001
http-forge mock --collection "Payments API" --ai --port 4000
http-forge mock --spec ./openapi.yaml
http-forge mock --intent "A todo list API with list, create and delete"
http-forge mock --collection "Payments API" --json
```

**Options:**
- `--collection <ref>` — Collection name or ID; one route per request (JSON request bodies become example responses; `{{base_url}}` template prefixes and query strings are stripped)
- `--spec <file>` — OpenAPI spec (JSON/YAML) to generate routes + responses from (via AI)
- `--intent <text>` — Describe the API to mock; routes and responses are generated via AI
- `--ai` — With `--collection`, ask the AI for realistic response bodies (falls back to deterministic placeholders)
- `--port <number>` — Port to listen on (default: `3001`)
- `--workspace <path>` — Workspace folder (default: cwd)
- `--json` — Print the resolved route table as JSON and exit

`--collection`, `--spec`, and `--intent` are mutually exclusive. `--spec`/`--intent` (and `--collection --ai`) require `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`. Routes match by method + path, `:param` / `{param}` segments match any non-empty value, `OPTIONS` returns `204` with CORS headers, and unknown paths return 404 JSON.

### `init` command

Scaffold a new HTTP Forge workspace:

```bash
http-forge init
http-forge init --template examples
http-forge init --template openapi
http-forge init --examples
```

**Options:**
- `--workspace <path>` — Workspace folder (default: cwd)
- `--template <name>` — `default`, `examples`, or `openapi` (default: `default`)
- `--examples` — Shorthand for `--template examples`

Every template creates `.http-forge/` with `AGENTS.md`, `assets/collections`, `assets/environments` (`dev.json`, `_global.json`), `assets/suites`, `.http-forge/knowledge/README.md`, and `.http-forge/skills/README.md`. `examples` additionally seeds an idempotent **Example API** collection (List users / Create user requests) and an **Example Suite** referencing the list request. `openapi` writes a minimal OpenAPI 3.0 starter spec to `.http-forge/openapi/starter.json`.

### `skills` command

List and print AI agent skills stored in `.http-forge/skills/**/*.md` (README files are ignored):

```bash
http-forge skills list
http-forge skills run generate-tests
http-forge skills run auth/login
http-forge skills list --workspace ./my-project
```

**Subcommands:**
- `list` (default) — Print each skill's name, description, and relative path
- `run <name>` — Print a skill's content by display name or relative path (case-insensitive name fallback)

**Options:**
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `-h, --help` — Show help

Skills are parsed from optional `name:` / `description:` frontmatter (falling back to the file name). The same helpers back the MCP `list_skills` / `get_skill` tools and the VS Code `HTTP Forge: Skills (AI Agent)` command.

#### Path-based dispatch

You can also pass a workspace-relative **directory or marker file** instead of a type + name pair. HTTP Forge detects the run type from the target:

```bash
# Run by pointing at the suite directory (contains suite.json)
http-forge run suites/regression --env prod

# Run a specific suite file directly
http-forge run suites/regression/suite.json --env prod --exit-code

# Legacy flat suite file
http-forge run suites/regression.suite.json --env prod --exit-code

# Run by pointing at the collection directory (contains collection.json)
http-forge run collections/auth-flow --env staging

# Run a folder — collection is resolved automatically from the ancestor collection.json
http-forge run collections/auth-flow/Login --env dev

# Run a single request — collection is resolved automatically
http-forge run collections/auth-flow/Login/get-token --env dev
```

| Target file found | Equivalent command |
|---|---|
| `suite.json` | `run suite <name>` |
| `{suite-id}.suite.json` (legacy) | `run suite <name>` |
| `collection.json` | `run collection <name>` |
| `folder.json` (or directory inside a collection) | `run folder <path>` |
| `request.json` | `run request <name>` |

Path-based dispatch is useful when navigating a workspace in a terminal — `cd` into a folder and pass its relative path directly.

WebSocket and Socket.IO requests stored in collections are supported by `run request`, `run collection`, `run folder`, and `run suite`; they execute headlessly with the same transcript, script, and assertion semantics as the extension.

---

### 1. `run request`

```bash
http-forge run request "get-users" \
  --collection my-api \
  --environment production
```

**Required:**
- `--collection <ref>` — Collection id, slug, or display name
- First positional arg — Request id, slug, or display name

**Optional:**
- `--folder <path>` — Scope resolution to a sub-folder (slash-separated)
- `--workspace <path>` — Workspace folder (default: current directory)
- `--environment <name>` — Environment to activate
- `--var <KEY=VALUE>` — Override a variable (repeatable; highest priority)
- `--include <field>` — Extra response fields: `headers`, `cookies`, `tests`, `consoleOutput`
- `--reporter <spec>` — Generate a report (see [Reporters](#reporters))
- `--exit-code` — Exit 1 when any assertion fails
- `--agent` — shared redacted/bounded agent envelope (`status`, `summary`, `data`, `artifacts`, `warnings`, `truncated`, `nextActions`); implies `--output json`
- `--detail summary|full` — detail projection for run results
- `--offset <n>` / `--limit <n>` — page `data.failedRequests` in `--agent` output
- `--output <fmt>` — `json` (default) or `table`

### 2. `run collection`

```bash
http-forge run collection my-api \
  --environment dev \
  --include perRequest
```

**Required:**
- First positional arg — Collection id, slug, or display name

**Optional:**
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--environment <name>` — Environment to activate (default: `$HTTP_FORGE_ENV`)
- `--env <name>` — Short form of `--environment`
- `--var <KEY=VALUE>` — Override a variable (repeatable)
- `--iterations <num>` — Number of iterations (default: 1)
- `--concurrency <num>` — Parallel virtual users (default: 1)
- `--stop-on-error` — Stop on first failure
- `--delay <ms>` — Delay between requests in milliseconds
- `--include <field>` — Extra fields: `perRequest`, `failedOnly`, `consoleOutput`
- `--reporter <spec>` — Generate a report (see [Reporters](#reporters))
- `--exit-code` — Exit 1 when any assertion fails
- `--agent` — shared redacted/bounded agent envelope (`status`, `summary`, `data`, `artifacts`, `warnings`, `truncated`, `nextActions`); implies `--output json`
- `--detail summary|full` — detail projection for run results
- `--offset <n>` / `--limit <n>` — page `data.failedRequests` in `--agent` output
- `--output <fmt>` — `json` or `table`

### 3. `run folder`

Run all requests under a specific folder within a collection.

```bash
http-forge run folder "Auth/Login" \
  --collection my-api \
  --environment staging
```

**Required:**
- First positional arg — Folder path (slash-separated, e.g. `"Auth/Login"`; if a folder name itself contains `/`, use ` / ` between folder levels, e.g. `"agl-page-composition / TRAY/EPG / AVS5-5304 - TRAY/EPG"`)
- `--collection <ref>` — Collection id, slug, or display name

**Optional:**
- `--no-recursive` — Run only direct children of the folder (default includes sub-folders)
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--environment <name>` — Environment to activate (default: `$HTTP_FORGE_ENV`)
- `--env <name>` — Short form of `--environment`
- `--var <KEY=VALUE>` — Override a variable (repeatable)
- `--iterations <num>` — Number of iterations (default: 1)
- `--concurrency <num>` — Parallel virtual users (default: 1)
- `--stop-on-error` — Stop on first failure
- `--delay <ms>` — Delay between requests in milliseconds
- `--include <field>` — Extra fields: `perRequest`, `failedOnly`, `consoleOutput`
- `--reporter <spec>` — Generate a report (see [Reporters](#reporters))
- `--exit-code` — Exit 1 when any assertion fails
- `--agent` — shared redacted/bounded agent envelope (`status`, `summary`, `data`, `artifacts`, `warnings`, `truncated`, `nextActions`); implies `--output json`
- `--detail summary|full` — detail projection for run results
- `--offset <n>` / `--limit <n>` — page `data.failedRequests` in `--agent` output
- `--output <fmt>` — `json` or `table`

```bash
http-forge run suite smoke-tests \
  --environment staging \
  --reporter junit:results/junit.xml \
  --exit-code
```

**Required:**
- First positional arg — Suite name or id (case-insensitive name matching supported)

**Optional:**
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--environment <name>` — Environment to activate (default: `$HTTP_FORGE_ENV`)
- `--env <name>` — Short form of `--environment`
- `--var <KEY=VALUE>` — Override a variable (repeatable)
- `--iterations <num>` — Number of iterations
- `--concurrency <num>` — Parallel virtual users (default: 1)
- `--stop-on-error` — Stop on first failure
- `--delay <ms>` — Delay between requests in milliseconds
- `--include <field>` — Extra fields: `perRequest`, `failedOnly`, `consoleOutput`
- `--reporter <spec>` — Generate a report (see [Reporters](#reporters))
- `--exit-code` — Exit 1 when any assertion fails
- `--agent` — shared redacted/bounded agent envelope (`status`, `summary`, `data`, `artifacts`, `warnings`, `truncated`, `nextActions`); implies `--output json`
- `--detail summary|full` — detail projection for run results
- `--offset <n>` / `--limit <n>` — page `data.failedRequests` in `--agent` output
- `--output <fmt>` — `json` or `table`

> **Suite flow notes:** `if`/`switch`/`for`/`while` condition expressions and script nodes all accept `pm`/`ctx`/`hf` interchangeably (`hf.variables.get('x')` ≡ `pm.variables.get('x')` ≡ `ctx.variables.get('x')`). The performance helper `http-forge run` respects the same alias parity – e.g. a `for` loop with `hf.variables.get("__i") < 100` behaves identically to `pm`/`ctx`.

---

### `collection` import target

Create an HTTP Forge collection from a **curl command**, a **Postman Collection** export, an **OpenAPI spec**, or a **HAR archive**. Optionally enhance the resulting collection with AI or derive assertions from captured responses.

```bash
# From a curl command
http-forge import collection --curl "curl -X POST https://api.example.com/users \
  -H 'Authorization: Bearer sk-abc123' \
  -d '{\"name\":\"Alice\"}'" \
  --env dev

# From a Postman Collection v2.x export
http-forge import collection --postman ./MyApi.postman_collection.json

# From an OpenAPI spec — creates a collection and an environment from server URLs
http-forge import collection --openapi ./openapi.yaml \
  --name "Payments API" --create-envs --env staging

# From a HAR archive — matched captures become request history; unmatched captures
# are imported as a new collection. Derive assertions for unmatched requests too.
http-forge import collection --har ./capture.har --name "Session Traces" --assertions

# Any source + AI enhancement (requires OPENAI_API_KEY or ANTHROPIC_API_KEY)
http-forge import collection --postman ./MyApi.postman_collection.json --ai
http-forge import collection --openapi ./openapi.yaml --create-envs --ai
```

**Sources (exactly one required):**
- `--curl <cmd>` — curl command string (quote the whole thing)
- `--postman <file>` — Postman Collection v2.x JSON file
- `--openapi <file>` — OpenAPI 3.0 spec (`.json`, `.yaml`, `.yml`)
- `--har <file>` — HAR 1.2 archive file

**Options:**
- `--assertions` — HAR: derive a post-response script per request from the observed status, content type, and JSON body shape
- `--name <name>` — Collection name (default: derived from source). HAR: name of the new collection for unmatched captures (matched captures are recorded as history on existing requests under the host-matching environment; a new environment is created if none matches)
- `--env <name>` — `curl`: write detected vars to this env · `openapi`: create env from server URLs
- `--create-envs` — `openapi`: create environments from all server URLs
- `--ai` — Enhance the collection with AI after import (writes realistic example bodies and `pm.test()` assertions).  
  Requires `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`. Override model via `OPENAI_MODEL` / `ANTHROPIC_MODEL`. Force provider with `HTTP_FORGE_AI_PROVIDER=openai|anthropic`.
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--output json|table` — Output format (default: `json`)

**Exit codes:** `0` current or unknown, `2` usage error, `3` stale (the project drifted).

---

### `suggest-env`

Scan a collection for hardcoded values (API keys, base URLs, tokens, IDs) and suggest replacing them with `{{ENV_VAR}}` placeholders. Runs dry-run by default; add `--apply` to write changes.

```bash
# Dry-run (heuristic rules) — see what would be replaced
http-forge suggest-env --collection my-api --output table

# Dry-run with AI detection (better recall for complex collections)
OPENAI_API_KEY=sk-... http-forge suggest-env --collection my-api --ai --output table

# Apply: replace in collection and write original values to "staging" env
http-forge suggest-env --collection my-api --apply --env staging

# Apply with AI detection
http-forge suggest-env --collection my-api --ai --apply --env staging

# Only flag values appearing in 3+ requests
http-forge suggest-env --collection my-api --min-occurrences 3 --output table
```

**Required:**
- `--collection <ref>` — Collection name, slug, or id

**Options:**
- `--apply` — Replace hardcoded values in the collection and write originals to the target env
- `--env <name>` — Target environment for `--apply` (default: active env)
- `--ai` — Use AI for detection instead of heuristic rules.  
  Requires `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`. Ignores `--min-occurrences` (AI determines relevance).
- `--min-occurrences <n>` — Only suggest values appearing in ≥ N request locations (default: 1; heuristic mode only)
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--output json|table` — Output format (default: `json`)

**Exit codes:** `0` current or unknown, `2` usage error, `3` stale (the project drifted).

---

### `discover`

Scan a backend project **from source code** and list the API endpoints it exposes (methods, paths, params, bodies, auth) with file:line provenance. Supports six frameworks: Express, NestJS, Fastify, Lambda, Spring, FastAPI.

```bash
# Scan the current directory (or $HTTP_FORGE_WORKSPACE)
http-forge discover

# Scan a specific project root
http-forge discover --path ./backend

# Restrict to one framework
http-forge discover --path ./backend --framework spring

# Human-readable table output
http-forge discover --path ./backend --output table
```

**Options:**
- `--path <path>` — Project root to scan (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--framework <name>` — Restrict to one framework: `express`, `nestjs`, `fastify`, `lambda`, `spring`, `fastapi` (default: all)
- `--output json|table` — Output format (default: `json`)
- `--generate-collection <ref>` — After scanning, create requests in the given collection (no suite)
- `--base-url <url>` — Base URL to prefix discovered paths (with `--generate-collection`)
- `--dry-run` — Preview without creating requests (with `--generate-collection`)

---

### `inventory`

Build or inspect a **source-agnostic API inventory**. One deterministic endpoint
shape is merged from source code, imported collections, OpenAPI specs, HAR
captures, inline cURL commands, and manual annotations. Duplicate endpoints are
collapsed by method + normalized path; provenance is preserved for every source.

```bash
# Source code only
http-forge inventory build --path ./backend

# Combine source code, an OpenAPI spec, and a HAR capture
http-forge inventory build --path ./backend --openapi ./openapi.yaml --har ./capture.har

# Include an existing collection and write a snapshot
http-forge inventory build --collection "Legacy API" --out .http-forge/inventory.json

# Merge an OpenAPI source into an existing snapshot
http-forge inventory add --openapi ./openapi.yaml

# Inspect a saved snapshot
http-forge inventory list --inventory .http-forge/inventory.json --output table
```

**Actions:**
- `build` — Build and print an inventory
- `add` — Merge new sources into an existing inventory snapshot (default `.http-forge/inventory.json`)
- `list` — Read a saved inventory JSON file

**Build/add options:**
- `--path <path>` — Source-code project root (default: workspace)
- `--collection <ref>` — Include an existing collection (id, slug, or name)
- `--openapi <file|url>` — Include an OpenAPI 3.x spec
- `--har <file>` — Include a HAR 1.2 capture
- `--curl <command>` — Include an inline cURL request
- `--graphql <file>` — Include GraphQL operations from a document
- `--graphql-endpoint <url>` — GraphQL endpoint URL (default: `/graphql`)
- `--name <name>` — Collection name for OpenAPI/HAR/cURL/GraphQL sources
- `--out <file>` — Write the inventory JSON snapshot

**Inventory-file options:**
- `--inventory <file>` — Existing inventory to merge (`add`) or read (`list`) (default: `.http-forge/inventory.json`)
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--output json|table` — Output format (default: `json`)

**Exit codes:** `0` current or unknown, `2` usage error, `3` stale (the project drifted).

---

### `capture`

Record browser traffic into a **HAR 1.2** file using Playwright. Playwright is an
optional peer dependency; install it with `npm install --save-dev playwright`.
Pass `--generate` to also turn the capture into a collection (with assertions derived
from the observed responses), or `--run` to generate and immediately execute it.
For a full setup guide (Playwright install, browser/system dependencies,
troubleshooting), see [docs/capture.md](capture.md).

```bash
http-forge capture --url https://app.example.com --out capture.har
http-forge capture --url https://app.example.com --filter "api.example.com" --out api.har
http-forge capture --url https://app.example.com --all --out everything.har
http-forge capture --url https://app.example.com --interactive --out login.har
http-forge capture --url https://app.example.com --generate --name "Checkout API"
http-forge capture --url https://app.example.com --run
```

Captures are API-only by default (`xhr`/`fetch`); static resources such as images,
scripts, CSS, fonts, and documents are pruned. HAR imports match existing defined
requests first and record matched captures as history under the host-matching
environment (creating one if needed); only unmatched captures create a new collection.

**Options:**
- `--url, -u <url>` — Page URL to open (required)
- `--out, -o <file>` — Output HAR file (default: `capture.har`)
- `--workspace <path>` — Workspace folder used to resolve Playwright
- `--playwright-path <dir>` — Explicit `node_modules` directory containing Playwright
- `--executable-path <file>` — Explicit Chromium executable (advanced)
- `--headed` / `--headless` — Show or hide the browser (headless by default)
- `--interactive` — Keep the browser open until Enter is pressed (implies headed)
- `--wait <ms>` — Wait after page load before closing (default: `1000`)
- `--timeout <ms>` — Navigation timeout (default: `30000`)
- `--all` — Keep all requests instead of only API requests
- `--filter <text>` — Keep only requests whose URL contains `<text>` (case-insensitive)
- `--generate` — Import the capture (matched requests become history; unmatched become a collection) and derive post-response assertions from observed responses
- `--run` — Run the generated collection after import (implies `--generate`)
- `--name, -n <name>` — Collection name for `--generate` (default: `Captured API`)

---

### `generate-from-har`

Generate a collection from a HAR archive without browser capture (legacy/scripted path):

```bash
http-forge generate-from-har --har ./capture.har --collection "Session Traces"
http-forge generate-from-har --har ./capture.har --collection "Session Traces" --assertions
```

**Options:**
- `--har <path>` — HAR file to import (required)
- `--collection <name>` — Collection name (default: `Generated from HAR`)
- `--assertions` — Derive post-response assertions from observed responses
- `--workspace <path>` — Workspace folder (default: cwd)

Duplicate `method + URL` entries are deduplicated; queries and headers are preserved.
Captures matching existing requests are recorded as request history (under the
host-matching environment, creating one when needed); only unmatched captures are added
to the new collection.

---

### `docs`

Generate a **static HTML documentation bundle** for a collection. The bundle is
self-contained (no server, database, or VS Code required) and can be published
to any static host or shared as an artifact.

```bash
http-forge docs --collection "Payments API"
http-forge docs --collection payments --out ./public/docs
```

**Options:**
- `--collection <ref>` — Collection id, slug, or name (required)
- `--out <dir>` — Output directory (default: `.http-forge/docs/<collection>`)
- `--title <title>` — Page title (default: collection name)
- `--generated-at <iso>` — Optional generation timestamp shown in the footer
- `--check` — Verify generated docs are current without writing (exit 1 on drift; use in CI)
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)

---

### `view`

Serve the workspace as a **local web viewer and request workbench**. Every
collection is listed in the tree; the first one (or the one passed with
`--collection`) is selected initially. If the workspace has no collections, the
viewer still starts in an empty state where you can create or import one. The
documentation pages come from the same static bundle as `docs`; `/runner.html`
adds:

- three resizable panes: workspace trees on the left, tabbed request/editor host on the top right, and console logs on the bottom right;
- a concise HTTP Forge console pane (full result payloads stay in the suite page, not the console);
- live run polling for suite/collection/folder runs, with logs and per-request results appearing incrementally;
- editor tabs that embed the separate collection/folder/suite/environment pages inside the top-right pane;
- extension-style collapsible trees for Collections, Test Suites, and Environments;
- collection import from the Collections toolbar `⇩` button or the collection context menu (Postman / HTTP Forge JSON, OpenAPI JSON/YAML, HAR, or cURL text; format auto-detected with an optional name override) and export from the collection context menu (Postman JSON, OpenAPI JSON/YAML, or a single REST Client `.http` download). HAR imports match existing defined requests as request history under the host-matching environment (creating one if needed) and only create a collection for unmatched captures;
- right-click context menus per tree node (collection, folder, request, suite, suite folder, environment), including new request/folder on collections, Run collection / Run folder (opens a suite editor for the temporary suite), Run selected suites (ctrl/cmd-click multi-select) and Run all suites in folder (nested folders included) as temporary composite plans, Duplicate collection/folder/environment, Rename environment, and suite-folder create/rename/delete;
- multi-collection switching and environment selection (loaded from the workspace); Set active updates the tree badge and the runner dropdown from the context menu, the runner dropdown, or the environment editor;
- collection/folder/request create, rename, and delete actions;
- dedicated editor pages with separate scripts:
  - `collection.html`: Overview, Variables, Authorization, Scripts
  - `folder.html`: Overview, Authorization, Scripts
  - `suite.html`: extension-style suite layout with Suites actions, Run/Stop, live progress, a foldable flow-node tree, typed node type/editor modals (including external-suite `suite` nodes), node context menus matching the extension (edit, move up/down, open original, reset to collection, enable/disable, remove, plus `+ Child`/`+ Then`/`+ Else`/`+ Case`/`+ Default` branch actions), a searchable request picker when adding request nodes, result-row menus (edit, open original), HTML/JUnit export, and structured Results (summary cards + per-request rows grouped by collection/folder; runs above 300 rows use a windowed list that creates only rows near the viewport while preserving group headers and collapse; clicking a row opens the extension-style response detail modal: status/name/meta header, Response Body with format selector and Copy, Response Headers, Request URL/method/duration/headers/body, and Tests; live rows without a stored result show their console output there), Statistics (HTTP response-time percentiles + error summary), and History (loadable/deletable runs) tabs. Detail content is read from the persisted run result (`/api/runs/result`), so live and history rows behave the same. Suite folders support create/rename/delete, and runs honour folder-level `_setup`/`_teardown` hook suites.
  - `environment.html`: Variables, Globals
- a filterable workspace tree;
- VS Code dark-theme styling aligned with the extension (header, sidebar, tabs, inputs, buttons, tables, badges, modals, context menus);
- request saving back to the collection;
- editable method, URL, query parameters, headers, body, variables, pre-request
  and post-response scripts, and request settings; the Body tab mirrors the
  extension with `none` / `form-data` / `x-www-form-urlencoded` / `raw` /
  `binary` / `GraphQL` types, a raw format selector, structured field editors,
  and GraphQL Query/Variables editors plus **Fetch Schema** (introspection via
  core `GraphQLSchemaService`, resolving `{{variables}}` in the URL/headers), an
  operation selector that sends `operationName`, and a searchable type explorer;
- WebSocket / Socket.IO requests through the request-type selector, which hides
  the method/body panes, forces `GET`, and adds a Messages pane (subprotocols,
  saved text/binary messages, Socket.IO namespace/handshake path/client
  version/transports/auth payload/event listeners) and connection settings
  (handshake timeout, frame collection timeout, reconnect attempts/interval,
  max message size). Save persists `requestType` + `websocket`; switching back
  to HTTP clears the stored configuration;
- a bottom status bar with an MCP toggle that starts/stops an in-process HTTP Forge MCP server (`MCP ○` stopped, `MCP ● <port>` running), matching the VS Code extension's status bar;
- completion for header names/values, query names, environment variable names
  (including environment editor value fields), JSON body keys, and common `pm`
  script APIs (`Ctrl/Cmd+Space`);
- Monaco script editors (loaded lazily from the CDN, textarea fallback) with
  IntelliSense from `.http-forge/assets/http-forge-globals.d.ts`, in the same
  vertical Pre-request / Post-response tab layout as VS Code;
- explicit request execution through the core runtime; script `console.log`
  output streams to the HTTP Forge Console pane;
- test-suite and collection runs with JSON run output;
- structured response views for status/timing/assertions, response headers,
  body, console output, raw JSON, and a Sent Request tab showing the executed
  request (method, URL, headers, body); WebSocket/Socket.IO runs add a **Frames**
  tab rendering the `{protocol, frames, close}` transcript (direction, type,
  event, size, payload). Timings shown in the console, result
  modal, statistics, and reports are HTTP round-trip time, excluding script
  execution;
- a History modal per request backed by `.http-forge/.cache/histories`, with
  View and Replay, written in the same format as the VS Code extension.

Request edits are in-memory overrides for the next run; use **Save** to persist
them back to the collection, or to the suite request snapshot when the request
was opened from a suite. The server binds to loopback by default.

```bash
http-forge view
http-forge view --port 8080 --env staging --open
http-forge view --app
http-forge view --collection "Payments API"
```

**Options:**
- `--collection <ref>` — Initially selected collection (id, slug, or name; defaults to the first collection in the workspace)
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--host <host>` — Bind host (default: `127.0.0.1`)
- `--port, -p <port>` — Bind port (default: `4173`; `0` picks a free port)
- `--env <name>` — Environment used by the runner
- `--open` — Open the viewer in the default browser
- `--app` — Open the viewer as a standalone app window (Chrome `--app` mode)

The viewer exposes `/`, `/runner.html`, `/health`, `/api/workspace`,
`/api/requests`, `/api/request?id=<requestId>` (detail includes `requestType`
and `websocket`), `POST /api/run` (accepts `requestType` and `websocket`
overrides for unsaved socket edits), and `POST /api/graphql/schema`
(introspection for the runner's Fetch Schema). Collection
transfer is exposed as `POST /api/collections/import` (JSON body with
`content`, optional `filename`, `type` (`auto`/`postman`/`openapi`/`har`/`curl`),
and `name`) and `GET /api/collections/:id/export?format=json|openapi|rest-client`
(`openapi` also accepts `as=yaml`). The suite
editor also exposes `GET /api/suites/:id/external` (external block/script refs),
`POST /api/suites/:id/external` (create a ref), and
`GET`/`PUT /api/suites/:id/external/file?kind=block|script&ref=...` (read/write
file content); `/suite-script.html` edits an external script file. Binding to a
non-loopback host prints a security warning because the runner can execute
requests for anyone who can reach it.

#### Corporate TLS inspection / private CAs (Windows)

Node does not read the OS certificate store, so requests through a TLS-inspecting
proxy can fail with `unable to get local issuer certificate`. Provide the extra
root CA in either way — it is **appended** to Node's bundled roots, so public
hosts keep working:

```bash
# Environment variable: path to a PEM file (all platforms)
export HTTP_FORGE_CA_CERT=/path/to/corp-root.pem        # Windows: set HTTP_FORGE_CA_CERT=C:\certs\corp-root.pem
http-forge view

# Or in http-forge.config.json (applies to every host)
# { "request": { "tls": { "caPath": "C:/certs/corp-root.pem" } } }

# Node's own mechanism also works: NODE_EXTRA_CA_CERTS=/path/to/pem
```

`strictSSL` (default `true`) still verifies the chain; only the trust anchors
change. Do not disable `strictSSL` as a workaround.

---

### `architect`

Design a complete REST API **from a natural-language intent** (Phase 4 / Layer 8). One flow produces a reviewable package: the AI designs an OpenAPI 3.0 spec (endpoints + DTO schemas + auth), it is imported as a new collection, and the byproducts are generated — a test suite (one node per endpoint asserting the designed status code), a legacy `.flow.js` artifact, discovered workflow chains (auth/CRUD), markdown docs, and a round-trip OpenAPI export. Everything is tagged `ai_generated: true`.

By default only the collection is persisted (the design artifact); the suite/flow/docs/OpenAPI are returned for review. Pass `--apply` to also persist the suite and write the byproduct files. Requires an AI provider (`OPENAI_API_KEY` or `ANTHROPIC_API_KEY`).

> The standalone `http-forge.flow` runner is **archived**. `--flow-out` still writes the legacy `.flow.js` artifact, but no maintained package executes it — use the persisted suite with `http-forge run`.

```bash
# Design an API, print the reviewable package (persists the collection only)
http-forge architect "I need a shopping cart"

# Design + approve: persist the suite and write flow/docs/OpenAPI byproducts
http-forge architect "a todo list" --name "Todo API" \
  --base-url https://api.todo.dev --apply \
  --flow-out ./todo.flow.js --docs-out ./todo.md --openapi-out ./todo.openapi.json
```

**Options:**
- `--name <name>` — Collection/API name (default: derived from the designed spec)
- `--base-url <url>` — Base URL for the designed API (default: `http://localhost:3000`)
- `--env <name>` — Environment name to create with the server URL (optional)
- `--apply` — Approve: persist the generated suite and write byproduct files
- `--flow-out <path>` — Write the legacy `.flow.js` artifact (requires `--apply`; no maintained runner)
- `--docs-out <path>` — Write the markdown docs (requires `--apply`)
- `--openapi-out <path>` — Write the round-trip OpenAPI document (requires `--apply`)
- `--output json|table` — Output format (default: `json`)
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)

---

### `generate-collection`

Scan a backend project and create one request per discovered endpoint in a target collection (no suite). Useful when you want the API definitions without a generated test suite.

```bash
http-forge generate-collection --path ./backend --collection "My API" --base-url https://api.example.com
http-forge generate-collection --from-discovery --path ./backend --collection "My API" --dry-run
```

**Options:**
- `--from-discovery` — Generate requests from discovered backend endpoints (no suite)
- `--path, -p <path>` — Project root to scan (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--collection, -c <ref>` — Target collection (id or name; default: first collection)
- `--base-url <url>` — Base URL to prefix discovered paths
- `--dry-run` — Preview without creating requests
- `--workspace, -w <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--output json|table` — Output format (default: `json`)
- `--json` — Short for `--output json`

---

### `generate-suite`

Scan a backend project, create a request per discovered endpoint in a target collection, and generate a **runnable test suite** (persisted as `{suite-id}/suite.json`) — one request node per endpoint, each asserting the discovered status code. Generated suites are tagged `ai_generated: true` + `derived_from: <endpointId>` (the Phase 2b drift hook).

```bash
# Preview the suite without creating anything
http-forge generate-suite --path ./backend --collection "My API" --dry-run

# Create requests + generate the suite
http-forge generate-suite --path ./backend --collection "My API"

# Point the requests at a live base URL, then execute the suite
http-forge generate-suite --path ./backend --collection "My API" \
  --base-url https://api.example.com --run

# Also write the legacy .flow.js artifact (archived http-forge.flow runner; not executable here)
http-forge generate-suite --path ./backend --collection "My API" --flow-out ./flows/backend.flow.js
```

**Options:**
- `--path <path>` — Project root to scan (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--collection <ref>` — Target collection (id or name; default: first collection)
- `--base-url <url>` — Base URL to prefix discovered paths (e.g. `https://api.example.com`)
- `--dry-run` — Preview the generated suite without creating requests or saving
- `--assert-body-schema` — Also assert JSON array response bodies
- `--run` — Execute the generated suite against the configured environment after saving
- `--flow-out <path>` — Write the legacy `.flow.js` artifact to this file (the standalone `http-forge.flow` runner is archived)
- `--output json|table` — Output format (default: `json`)
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)

---

### `generate-workflow`

Scan a backend project and generate a test suite whose **flow graph encodes the discovered workflow chains** (L3): auth chains (token-producer → protected endpoints) and CRUD chains (create → id-scoped operations), emitted as `request` + `if` nodes.

```bash
# Preview the workflow suite
http-forge generate-workflow --path ./backend --collection "My API" --dry-run

# Create requests + generate the workflow suite
http-forge generate-workflow --path ./backend --collection "My API"
```

**Options:**
- `--path <path>` — Project root to scan (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--collection <ref>` — Target collection (id or name; default: first collection)
- `--dry-run` — Preview without creating requests or saving
- `--output json|table` — Output format (default: `json`)
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)

---

### `drift`

Check whether a backend project has drifted since its discovery index was built. In git work trees, compares the git HEAD hash; otherwise degrades to source-file mtime vs the stored scan time.

```bash
# Show current freshness (git HEAD, newest source file)
http-forge drift --path ./backend

# Compare against a stored git hash from a prior scan
http-forge drift --path ./backend --stored-git-hash abc1234...

# Table output
http-forge drift --path ./backend --output table
```

**Options:**
- `--path <path>` — Project root to check (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--stored-git-hash <sha>` — Git HEAD hash from a prior scan (enables git-based drift detection)
- `--stored-scanned-at <iso>` — ScannedAt timestamp from a prior scan (mtime-based drift)
- `--output json|table` — Output format (default: `json`)

**Exit codes:** `0` current or unknown, `2` usage error, `3` stale (the project drifted).

---

### `qa`

One-shot API quality gate: discover endpoints from backend source code, generate (or reuse) requests in the target collection, run the deterministic QA suite against a live server, and report per-endpoint results. Reruns are idempotent — existing requests are matched by method + path and reused, so nothing is duplicated unless the source changed.

```bash
# Preview the plan without creating requests or running
http-forge qa --path ./backend --collection "My API" --base-url http://localhost:3000 --dry-run

# Run the gate and print the table summary
http-forge qa --path ./backend --collection "My API" --base-url http://localhost:3000 --env staging

# CI: fail on drift, archive the machine-readable report
http-forge qa --path ./backend --collection "My API" --base-url $STAGING_URL \
  --env staging --fail-on-drift --report ./qa-report.json --output json
```

**Options:**
- `--path, -p <path>` — Project root to scan (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--collection, -c <ref>` — Target collection (id, slug, or name; default: first collection)
- `--base-url <url>` — Running server to execute against (required unless `--dry-run`)
- `--env, --environment <name>` — Environment for variable resolution (default: selected)
- `--variables <json>` — Extra variables as a JSON object (e.g. `'{"TOKEN":"abc"}'`)
- `--framework, -f <name>` — Restrict discovery (express, nestjs, fastify, lambda, spring, fastapi; default: all)
- `--dry-run` — Preview the plan without creating requests or running
- `--ai-assertions` — Propose LLM-written assertions after the run; advisory only (needs `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`)
- `--assert-body-schema` — Also assert JSON array response bodies
- `--fail-on-drift` — Exit `3` when the project moved since the stored scan
- `--stored-git-hash <sha>` — Git HEAD from a prior scan (enables git-based drift)
- `--stored-scanned-at <iso>` — Scan time from a prior scan (mtime-based drift)
- `--report <path>` — Write the full JSON report to this file
- `--output json|table` — Stdout format (default: `table`)
- `--json` — Short for `--output json`
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)

**Exit codes:** `0` pass/dry-run, `2` infra/usage error (server unreachable, unknown collection/framework), `3` gate failure (assertion failures or drift with `--fail-on-drift`).

---

### `refresh-agents-md` (alias: `ensure-workspace`)

Check whether the versioned `.http-forge/AGENTS.md` AI agent guide is stale. Dry-run by default (nothing is written); pass `--apply` to back up the current guide to `AGENTS.md.bak` and write the latest template. Same refresh as the VS Code `HTTP Forge: Refresh AI Agent Guide` command. `ensure-workspace` is a non-destructive alias that emphasizes it only creates missing support files and refreshes the guide.

```bash
# Status only (guides without a version marker report currentVersion 0 / stale)
http-forge refresh-agents-md --workspace ./my-project

# Back up and rewrite
http-forge refresh-agents-md --apply
```

**Options:**
- `--workspace, -w <path>` — Workspace root (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--apply` — Back up and rewrite the guide (default: status only)
- `--output json|table` — Output format (default: `json`)
- `--json` — Short for `--output json`

---

### `generate-ai-agent`

Alias for `refresh-agents-md`. Checks whether `.http-forge/AGENTS.md` is stale and optionally generates/refreshes it.

```bash
http-forge generate-ai-agent --workspace ./my-project
http-forge generate-ai-agent --apply
http-forge generate-ai-agent --refresh
```

**Options:**
- `--workspace, -w <path>` — Workspace root (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--apply` — Back up and rewrite the guide (default: status only)
- `--refresh` — Alias for `--apply`
- `--output json|table` — Output format (default: `json`)

**Exit codes:** `0` current or unknown, `2` usage error, `3` stale (the project drifted).

---

### `generate-ai-config`

Create thin pointer files so AI tools (Claude Code, GitHub Copilot, OpenCode, Cursor) discover the HTTP Forge guide in `.http-forge/AGENTS.md`. Dry-run by default; pass `--apply` to write files.

```bash
http-forge generate-ai-config --tool claude --apply
http-forge generate-ai-config --tool all --apply
http-forge generate-ai-config --tool copilot
```

**Options:**
- `--tool <name>` — `claude` | `copilot` | `opencode` | `cursor` | `all` (default: `all`)
- `--template` — Write a richer shim with tool-specific frontmatter (default: thin pointer)
- `--workspace, -w <path>` — Workspace root (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--apply` — Write the shim files (default: status only)
- `--output json|table` — Output format (default: `json`)

**Exit codes:** `0` current or unknown, `2` usage error, `3` stale (the project drifted).

---

### `schedule`

Generate a CI schedule configuration for running an HTTP Forge suite automatically. Outputs a **GitHub Actions workflow** file, a **cron entry**, or both — no daemon required.

```bash
# GitHub Actions workflow (default) — runs on push + every 6 hours
http-forge schedule --suite smoke-tests --env staging

# Custom cron schedule and output path
http-forge schedule --suite regression --env prod \
  --cron "0 2 * * *" --output .github/workflows/nightly.yml

# Generate both a GitHub Actions workflow and a cron entry
http-forge schedule --suite smoke-tests --env staging --format both

# Print a cron entry only (no file written)
http-forge schedule --suite smoke-tests --print-cron

# Custom reporter path
http-forge schedule --suite e2e --reporter "junit:test-results/e2e.xml"
```

**Required:**
- `--suite <name>` — Test suite name, slug, or id

**Options:**
- `--env <name>` — Environment to pass to the suite run
- `--cron <expr>` — Cron schedule expression (default: `"0 */6 * * *"` — every 6 hours)
- `--output <path>` — Output file path (default: `.github/workflows/http-forge-<suite>.yml`)
- `--reporter <spec>` — Reporter spec, e.g. `junit:results/junit.xml` (default: `junit`)
- `--no-exit-code` — Do not fail the CI job on assertion failures
- `--format github-actions|cron|both` — Output format (default: `github-actions`)
- `--print-cron` — Print a cron entry to stdout (alias for `--format cron`)
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--mode suite|maintenance` — Generate a suite run workflow or an opt-in maintenance workflow (default: `suite`)
- `--policy <file>` — Maintenance policy file (required for `--mode maintenance`)
- `--timeout-minutes <n>` — Job timeout for maintenance mode (default: `30`)

The generated GitHub Actions workflow includes: Node 20 setup, `npm install -g @http-forge/cli`, the run step with configurable reporter and exit-code gate, artifact upload (30-day retention), and an optional JUnit publish step.

---

### 5. Manage MCP Server

Start, stop, or check the status of an embedded MCP (Model Context Protocol) server for AI agent integration:

```bash
# Uses mcp.port from .http-forge/http-forge.config.json (default 3100)
http-forge mcp start

# Explicitly override port for this run
http-forge mcp start --port 3100
http-forge mcp status
http-forge mcp stop
```

**Actions:** `start` | `stop` | `status`

**Options:**
- `--port <num>` — Port override for this run (otherwise uses `mcp.port` from `.http-forge/http-forge.config.json`, default `3100`)
- `--host <addr>` — Host to bind to (default: 127.0.0.1)
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)

---

### 6. Copy-as Code Snippet

Generate a ready-to-run code snippet for a request in cURL, JavaScript fetch, or Python:

```bash
http-forge copy-as \
  --collection my-api \
  --request get-users \
  --lang curl

http-forge copy-as \
  --collection my-api \
  --request "Create User" \
  --lang python \
  --env staging

http-forge copy-as \
  --collection my-api \
  --request "Create User" \
  --lang fetch \
  --environment staging
```

**Required:**
- `--collection <ref>` — Collection id, slug, or display name
- `--request <ref>` — Request id, slug, or display name
- `--lang <name>` — Target language: `curl`, `fetch`, `python`

**Optional:**
- `--folder <path>` — Scope resolution to a sub-folder
- `--workspace <path>` — Workspace folder (default: current directory)
- `--env <name>` — Environment to resolve variables against
- `--environment <name>` — Same as `--env` (long form)

---

### 7. List Workspace Resources

Inspect collections, suites, environments, and requests without starting a run:

```bash
http-forge list collections
http-forge list suites --output table
http-forge list environments --workspace /path/to/project
http-forge list requests --collection my-api
http-forge list requests --collection my-api --folder Auth --output table
http-forge list folders --collection my-api
http-forge list folders --collection my-api --folder Auth
```

**Subcommands:** `collections` | `suites` | `environments` | `requests` | `folders`

`list suites` resolves external `blocks/*.block.json` content when counting
requests, so suites that keep blocks external still report accurate counts.

**Options:**
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--collection <ref>` — Required for `requests` and `folders` subcommands
- `--folder <path>` — Scope to a sub-folder (for `requests` and `folders`)
- `--output <fmt>` — `json` (default) or `table`

---

### 8. Manage Environment Variables

Read and write environment variables stored in the workspace config files:

```bash
# List all environments
http-forge env list

# Inspect a specific environment
http-forge env get staging
http-forge env env get staging --output table
http-forge env get staging --no-values   # show keys only

# Set a variable permanently (writes to the JSON env file)
http-forge env set staging BASE_URL https://staging.example.com
http-forge env set staging API_KEY=my-secret-key   # key=value syntax

# Remove a variable
http-forge env unset staging OLD_VAR

# Import a Postman environment export
http-forge import env --postman ./MyEnv.postman_environment.json

# Import into a specific env name, replacing existing vars
http-forge import env --postman ./MyEnv.postman_environment.json --env staging --overwrite
```

**Subcommands:** `list` | `get <name>` | `set <env> <key> <value>` | `unset <env> <key>`

**Options:**
- `--workspace <path>` — Workspace folder (default: `$HTTP_FORGE_WORKSPACE` or cwd)
- `--output <fmt>` — `json` (default) or `table` (for `list` and `get`)
- `--no-values` — Show only key names, not values (for `get`)
- `--dry-run` — Preview `set`/`unset` and print a SHA-256 `previewHash` without writing
- `--preview-hash <hash>` — Apply `set`/`unset` only if it still matches the previewed change

> **Note:** `env set` writes permanently to the env JSON file on disk. Changes are picked up immediately by subsequent CLI runs in the same workspace. Preview first with `--dry-run`, then apply with `--preview-hash <hash>` to reject stale changes.
>
> To set the active environment for a session, use the `HTTP_FORGE_ENV` environment variable instead of a CLI subcommand (e.g. `export HTTP_FORGE_ENV=staging`).

---

## Reporters

Reporters generate machine-readable or human-readable files from a run. Pass `--reporter` once per format; use the `name:path` syntax to set an explicit output path.

| Spec | Effect |
|---|---|
| `--reporter html` | HTML report to the default cache location |
| `--reporter html:reports/run.html` | HTML report copied to `reports/run.html` |
| `--reporter junit` | JUnit XML to the default cache location |
| `--reporter junit:results/junit.xml` | JUnit XML copied to `results/junit.xml` |

Reporters are **composable** — pass multiple to produce all formats in one run:

```bash
http-forge run suite smoke-tests \
  --reporter html:reports/run.html \
  --reporter junit:results/junit.xml \
  --exit-code
```

**Notes:**
- HTML reports require successful requests to produce content. Use `--reporter html` or the legacy `--include report` / `HTTP_FORGE_GENERATE_REPORTS=true` env var.
- JUnit XML is always produced when `--reporter junit` is set, even for runs with all failures (so CI tools can parse and display the failures).
- `--out <path>` is a deprecated alias for `--reporter junit:<path>` and still works but prints a warning.

---

## CI/CD Integration

> For a complete step-by-step guide with examples for GitHub Actions, Docker, and bare npm, see **[./ci-guide.md](./ci-guide.md)**.
>
> For **AI-driven failure analysis** (Claude automatically diagnoses failures and posts results as a PR comment), see [Option E — AI-driven analysis](./ci-guide.md#option-e--ai-driven-analysis-mcp--claude) in the CI guide.

### Quick start — GitHub Actions

```yaml
- name: Run API tests
  run: |
    http-forge run suite smoke-tests \
      --workspace ./.http-forge/assets \
      --environment staging \
      --reporter junit:test-results/junit.xml \
      --exit-code
  env:
    API_KEY: ${{ secrets.API_KEY }}

- name: Upload results
  if: always()
  uses: actions/upload-artifact@v4
  with:
    name: api-test-results
    path: test-results/junit.xml
```

### Using the composite action

```yaml
- uses: http-forge/http-forge.cli@main
  with:
    suite: smoke-tests
    workspace: ./.http-forge/assets
    environment: staging
    reporters: 'junit:test-results/junit.xml'
    extra_args: '--var API_KEY=${{ secrets.API_KEY }}'
```

### Using Docker

```bash
docker run --rm \
  -v "$PWD/.http-forge/assets:/workspace" \
  -v "$PWD/results:/results" \
  ghcr.io/http-forge/cli:latest \
  run suite smoke-tests \
    --reporter junit:/results/junit.xml \
    --exit-code
```

---

## Variables & Secrets

**Priority (highest → lowest):**
1. `--var KEY=VALUE` CLI flags
2. `process.env` (CI env vars, shell exports)
3. `<env>.local.json` credential overrides (gitignored)
4. `<env>.json` environment file
5. `_global.json` / `_global.local.json` globals

**Injecting secrets at runtime:**

```bash
http-forge run suite smoke-tests \
  --var API_KEY=$CI_API_KEY \
  --var BASE_URL=https://staging.example.com
```

**Secret providers** — reference secrets from AWS Secrets Manager, Azure Key Vault, GCP Secret Manager, HashiCorp Vault, 1Password, or Doppler using `{{secret:alias/path}}`. Use dot-notation for nested JSON values: `{{secret:alias/secret-name.db.password}}` or `{{secret:alias/secret-name.items[0].name}}`. Credentials come from the environment (env vars, cloud identity, CLI session) — never hardcoded. Raw values are cached with a 5-minute TTL and cleared at the start of each run.

---

## Exit Codes

| Code | Meaning |
|---|---|
| `0` | Success |
| `1` | Runtime or operation error |
| `2` | Invalid arguments, missing required options, or configuration error |
| `3` | Check/gate failed — assertion failures (`--exit-code`), review findings, drift (`check drift`, `check qa --fail-on-drift`), a stale preview hash, or an overwrite refused without `--force` |

---

## Output Format

### JSON (default)

```json
{
  "suite": "Smoke Tests",
  "environment": "staging",
  "summary": {
    "total": 12,
    "passed": 11,
    "failed": 1,
    "allPassed": false
  },
  "failedRequests": [
    {
      "name": "Create Order",
      "status": 500,
      "duration": "312ms",
      "failedTests": [{ "name": "Status is 201", "message": "expected 500 to equal 201" }]
    }
  ],
  "junitReport": { "path": "/tmp/.http-forge/.cache/results/smoke-tests/run-20260626-141501/junit.xml" }
}
```

### Table

```
Result: { suite: 'Smoke Tests', summary: { total: 12, passed: 11, failed: 1 } }
```

---

## MCP Server — JSON-RPC Usage

After starting the server with `http-forge mcp start`, call `POST /`.

By default, the server listens on `mcp.port` from `.http-forge/http-forge.config.json` (default `3100`).
If you start with `--port`, use that value in the URLs below.

```bash
# Initialize
curl -X POST http://127.0.0.1:3100 \
  -H "Content-Type: application/json" \
  -d '{ "jsonrpc":"2.0","id":1,"method":"initialize" }'

# List tools
curl -X POST http://127.0.0.1:3100 \
  -H "Content-Type: application/json" \
  -d '{ "jsonrpc":"2.0","id":2,"method":"tools/list" }'

# Call a tool
curl -X POST http://127.0.0.1:3100 \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc":"2.0","id":3,"method":"tools/call",
    "params":{
      "name":"run_request",
      "arguments":{ "collection":"my-api","request":"get-users","environment":"dev" }
    }
  }'

# Health check
curl http://127.0.0.1:3100/health
```

---

## Architecture

The CLI delegates to `@http-forge/core` direct execution APIs. The service container bootstraps Node.js-specific adapters (file I/O, secrets). Output is formatted to JSON or table. All errors go to stderr; the machine-readable result goes to stdout only.

See [@http-forge/core README](../../http-forge.core/README.md) for the full API reference.

