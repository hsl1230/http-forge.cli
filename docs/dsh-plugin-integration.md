# DSH Plugin: Reuse Plan for the HTTP Forge CLI Viewer

Status: **analysis / proposal — no implementation yet.**

This document reviews how a DSH plugin can reuse the existing HTTP Forge
runtime and CLI viewer, how much work that implies, and how the CLI view should
be prepared for reuse. It supersedes an earlier verbal estimate; where that
estimate was optimistic or imprecise, the corrected figure is called out.

Read `workbench-packaging-proposal.md` first for the packaging constraints of
`src/view/` (Monaco weight, optional workbench, localhost-only design).

---

## 1. What is being reused

The workspace already separates concerns in the way a plugin needs:

| Layer | Package | Reuse |
|---|---|---|
| Engine (runtime, collections, suites, discovery, inventory, architect, docs, MCP) | `@http-forge/core` | Direct import; VS Code-free |
| Node bootstrap (`bootstrapNodeRuntime`) | `@http-forge/core` | Direct call for a Node-hosted plugin |
| CLI command handlers (`handle*`) | `@http-forge/cli` | Import as functions, not via subprocess |
| Viewer pages/routes (`src/view/`) | `@http-forge/cli` | Embed the localhost server or mount its handler |
| Static docs generator (`generateCollectionDocs`) | `@http-forge/core` | Pure function, no host coupling |

The plugin therefore does **not** need to reimplement runtime, collections,
suites, scripts, discovery, docs generation, or Monaco integration.

---

## 2. Current boundaries and coupling points (verified)

### 2.1 `viewer-server.ts` is lifecycle + routing + assets in one module

`startViewer(parsed: ViewArgs)` is exported and is the only public entry. It
resolves the collection, builds the static file map, dispatches `/api/*` routes
(via `server/routes/*`), serves files, binds the server, prints to stdout, and
optionally opens a browser. The route handlers themselves are already split per
domain (`collection-routes`, `suite-routes`, `run-routes`, `result-routes`,
`environment-routes`, `meta-routes`, `suite-*`, `collection-import-export`,
`asset-routes`), but the dispatcher that wires them lives inside `startViewer`.

**Implication:** a host cannot mount the viewer on its own HTTP server without
forking `viewer-server.ts`.

### 2.2 No subpath export

`http-forge.cli/package.json` has no `exports` map; `main` is `dist/index.js`.
A plugin that only wants the viewer must depend on the entire CLI package
(binary + all command handlers).

### 2.3 Monaco root is hardcoded

`resolveMonacoRoot()` probes `<dist>/view/monaco/vs` and returns `null` if
missing. There is no option to point at a different asset root, and the copy
step (`scripts/copy-monaco.js`) is a CLI build detail.

### 2.4 `ViewArgs` has no silence / logging / asset hooks

```ts
interface ViewArgs {
  collectionRef?: string;
  workspace: string;
  host: string;
  port: number;
  open: boolean;
  environment?: string;
}
```

`startViewer` always writes several `console.log` lines and, when `--open`, opens
a browser. A plugin wants the server but not the CLI output.

### 2.5 Static file map is built once

The docs bundle and page HTML are assembled once at startup. The workspace tree
is served dynamically, but `/` (the collections index) and per-collection docs
are frozen until restart.

### 2.6 Runner script order is implicit

`renderRunnerPage` concatenates
`RUNNER_CORE_SCRIPT + RUNNER_AUTH_SCRIPT + … + RUNNER_INIT_SCRIPT` inline. There
is no exported bundle constant, so a host rendering the page outside the server
must reproduce that order.

### 2.7 `window.__FORGE_VIEWER__` is injected at render time

`ViewerWorkspace` (`common/types.ts`) is embedded in the HTML. Any host that
renders pages without the server must supply this global or accept the default.

### 2.8 CLI handlers call `process.exit`

There are **111 `process.exit` call sites across 17 `src/commands/*.ts` files**
(not "10–15 handlers"). They are fine for a CLI process but fatal inside a host
plugin. If the plugin imports handlers directly, this must be audited; the safer
v1 approach is to call the underlying services (`container.*`) instead of the
`handle*` wrappers.

---

## 3. Delivery decision: phase the CLI optimization

**Do not "optimize the whole viewer first, then build the plugin."** A
big-bang refactor of `viewer-server.ts` (~1,100 lines) with no consumer cannot
validate the new seams and risks building the wrong abstraction.

Instead, fold the optimization into the plugin solution as **Phase 0**, limited
to changes that are behavior-neutral and clearly right for any host. Everything
else is deferred until the plugin demonstrates it is needed.

Decision rule for extracting a seam:

> Extract when (a) a concrete caller exists, or (b) the change is
> behavior-neutral and tiny. Otherwise defer.

Phase 0 qualifies on (b). The deferred items in Phase 3 qualify on neither yet.

Note: an MVP could ship **without** Phase 0 by starting `startViewer` as-is and
embedding `http://127.0.0.1:<port>/runner.html`. Phase 0 is not a hard
prerequisite; it is cheap de-risking that removes fork/lock-in risk before
significant plugin work.

---

## 4. Phased plan

### Phase 0 — CLI seam extraction (~3–4 days, behavior-neutral)

Only these four changes. Each keeps the CLI's observable behavior identical;
`startViewer` remains the CLI lifecycle wrapper and the existing viewer smoke
test is the contract.

#### 0.1 Split `viewer-server.ts` into handler factory + lifecycle — 1–2 days

Extract:

```ts
// server/viewer-handler.ts (new)
export interface ViewerHandlerOptions { container; collection; environments; selectedEnvironment; variableKeys; /* … */ }
export function createViewerHandler(options): (req, res) => void
```

and keep `startViewer()` as a thin wrapper that calls
`http.createServer(createViewerHandler(...))`, prints, and opens the browser.
A host can then mount the same handler on its own server or invoke it
in-process. This is the single biggest enabler.

#### 0.2 Expose a subpath export — ~1 day

Add an `exports` map to `http-forge.cli/package.json`:

```json
"exports": {
  ".": "./dist/index.js",
  "./view": "./dist/view/index.js"
}
```

with a small `src/view/index.ts` barrel exporting page renderers, the handler
factory, `ViewArgs`, and `ViewerWorkspace`. If the surface later outgrows a
subpath, the barrel makes extraction to `@http-forge/view` mechanical. Do not
split a package now: the CLI's runtime dependency set is light
(`@http-forge/core`, `@http-forge/codegen`, `java-parser`, `socket.io-client`,
`ws`; `playwright` is an optional peer).

#### 0.3 Configurable Monaco root and silent mode — ~0.5 day

Extend `ViewArgs`:

```ts
monacoRoot?: string;   // default: probe dist/view/monaco/vs
silent?: boolean;      // suppress startup console lines
openBrowser?: boolean; // alias of existing `open`
```

`resolveMonacoRoot()` takes the override first. All new fields are optional, so
existing callers are unaffected.

#### 0.4 Export the runner script bundle — ~0.5 day

Add `export const RUNNER_SCRIPT_BUNDLE = RUNNER_CORE_SCRIPT + …` in
`pages/runner-page.ts` and use it inside `renderRunnerPage`. Consumers no longer
reproduce the concatenation order.

**Phase 0 acceptance criteria**

- `http-forge view` output, exit behavior, and routes are unchanged; the viewer
  smoke test is green.
- `@http-forge/cli/view` can be imported without importing CLI command code.
- `ViewArgs` additions are optional and backward compatible.

---

### Phase 1 — Walking skeleton plugin (~1–2 days)

Consume `@http-forge/cli/view` from a throwaway host: mount
`createViewerHandler` on a minimal server and embed `/runner.html`. This is the
falsification test for the two unknowns that actually gate the design.

**Exit criteria (all must pass before Phase 2):**

1. The host can load `/` and `/runner.html` (native webview, iframe, or custom
   scheme) — resolves the localhost-policy question.
2. One request executes end-to-end from the embedded runner against a test
   collection.
3. Monaco loads from the host-served asset path, or the documented CDN
   fallback is acceptable.
4. No `process.exit` from imported code can terminate the host (services path
   verified).

If criterion 1 fails, switch the plan to in-process routing via
`createViewerHandler` (already built in Phase 0) and a custom scheme; the rest
of the plan is unchanged.

---

### Phase 2 — MVP plugin (~3–5 weeks, one engineer)

| Work item | Notes | Estimate |
|---|---|---|
| Platform adapters | `IFileSystem`, `IConsoleService`, `INotificationService`, `IKeyValueStore`, `IExternalBrowserService`, `IFileWatcherFactory`, `ISecretStore`; wire `bootstrapNodeRuntime`/`registerCoreServices` | 3–5 days |
| Service-backed commands | Call `container.*` services rather than `handle*` to avoid `process.exit`/`console.log`. Do not audit all 111 exit sites; use the services path | 4–6 days |
| Runner via embedded localhost | Use the Phase 1 integration; manage server lifecycle and port | 2–3 days |
| Discovery / inventory / architect / docs | Thin service calls (`ApiDiscoveryService`, `ApiInventoryService`, `ApiArchitectService`, `generateCollectionDocs`) | 3–5 days |
| Packaging + smoke tests | tsc, asset copy/Monaco, host packaging, version alignment with `@http-forge/core` | 3–5 days |

**Corrected estimate:** ~15–24 working days sequentially ≈ **3–5 weeks**, not
the earlier 2–3 weeks. The lower bound holds only when the host adapters are
thin and the command surface is limited to services.

Primary risks: host webview policy vs localhost; missing secret-store/file-watcher
equivalents (both optional adapters); `process.exit` in any handler you do import;
per-channel log levels if the host exposes a `LogOutputChannel`-like console.

---

### Phase 3 — Parity and consumer-driven refactors (deferred)

Only do these after the MVP proves the need.

| Item | Trigger | Estimate |
|---|---|---|
| AI features (`createEnvAiProvider` or host model adapter) | MVP needs AI commands | 1–2 days |
| MCP (`dispatchGenericTool` in-process preferred) | MVP needs MCP tools | 2–3 days |
| 3.1 Export viewer API types (`view/common/api-types.ts`) | a non-TS or typed host consumer needs them | 1–2 days |
| 3.2 Rebuildable static map (`refreshStaticFiles()`) | collections must change without a restart | 1–2 days |
| 3.3 Document `window.__FORGE_VIEWER__` contract | a host renders pages statically | 0.5 day |
| 3.4 Extract `@http-forge/view` package | dependency footprint becomes a real problem | 2–3 days |
| Native UI (reimplement pages) | host forbids embedding **and** in-process routing is insufficient | 4–6 weeks — not recommended |

Full parity (Phases 0–3 without native UI): roughly **5–7 weeks**; with native UI,
add 4–6 weeks. Reuse removes roughly 60–70% of the work versus a clean
reimplementation.

---

## 5. What not to change

- Page renderers are already pure functions — leave them.
- `server/routes/*` split is a good boundary — leave it.
- `generateCollectionDocs` stays per-collection in core; the viewer aggregates
  (it generates a namespaced bundle per collection and a workspace index).
- Do not add host-specific branches to core. Use `PlatformAdapters`.
- Do not split a `@http-forge/view` package in Phase 0; defer to Phase 3.

---

## 6. Suggested plugin shape

```text
dsh-http-forge-plugin/
  src/
    index.ts            # registers commands + panels
    adapters/           # IConsoleService, IFileSystem, ... for the DSH host
    bootstrap.ts        # bootstrapNodeRuntime() + adapter wiring
    commands/           # thin wrappers around container.* services
    panels/             # webview embedding /runner.html (or mounted handler)
  package.json          # depends on @http-forge/core (+ @http-forge/cli/view)
```

Commands should call services (`container.collection`, `container.testSuite`,
`container.collectionRequestExecutorFactory`, `ApiDiscoveryService`, …) rather
than the CLI `handle*` wrappers, to avoid `process.exit` and `console.log`
side effects.

---

## 7. Open questions

1. Does the DSH host allow iframes/webviews pointed at `http://127.0.0.1:<port>`?
   If not, use the in-process handler from Phase 0 and a custom scheme (Phase 1
   exit criterion 1).
2. Does the host provide a secret store and file watcher? If not, the optional
   adapters can be omitted (OAuth2 and live file refresh degrade gracefully).
3. Does the host expose log levels? If not, `IConsoleService` is trivial; the
   debug-level ModuleLoader diagnostics simply route to the host logger.
4. Bundle core or depend on the published `@http-forge/core@^1.2.3`? Bundle for
   a self-contained plugin; depend for tighter version alignment.
