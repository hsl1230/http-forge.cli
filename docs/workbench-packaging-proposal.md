# Web QA Workbench Packaging: Split vs. Single-Package

Status: **proposal — no decision implemented yet.**

This document records the options considered for how the `http-forge view`
workbench is packaged and delivered, the measurements behind each recommendation,
and the open decision. Read this before changing how the workbench or Monaco is
shipped.

---

## 1. The problem being solved

The workbench is currently inside `http-forge.cli` (`src/view/`, ~9,400 lines
across 51 files). Two pressures motivate reconsidering that:

1. **Monaco is a heavy optional capability.** Every script editor depends on
   `monaco-editor`, which today is loaded from jsdelivr at runtime. Making it
   work offline means vendoring assets, which grows the shipped package roughly
   4x. Not every user needs a code editor with IntelliSense.
2. **Installing the CLI is mandatory; using the workbench is not.** Most CLI
   commands (`discover`, `generate-suite`, `drift`, `architect`, `run`) are
   headless and never touch `src/view/`.

Making the workbench optional is therefore attractive on first principles. The
question is *how* to make it optional without breaking the property that makes it
useful in the first place: it runs entirely on `localhost`.

---

## 2. Measured baseline

All numbers measured on this workspace (Node 24, `http-forge.*` at `1.2.0`).

### Package sizes

| Artifact | Size |
|---|---|
| `http-forge.cli/dist` (all of `src/view/` included) | 2.3 MB |
| `http-forge.cli/node_modules` (total install) | 170 MB |
| `java-parser` alone | 2.0 MB |
| `typescript` (existing, lazy-loaded) | 23 MB |
| `socket.io-client` | 1.6 MB |

Context: a 2.3 MB published package sitting next to a 170 MB `node_modules` is
already the *smallest* part of the install. Package size is not currently the
binding constraint.

### Monaco vendoring cost (`monaco-editor@0.44.0`)

| Set | Raw | Files | gzip |
|---|---|---|---|
| npm tarball | 16 MB | — | — |
| unpacked | 90 MB | — | — |
| `min/vs` full | 13 MB | — | — |
| **Option A: keep TS service** | **8.7 MB** | 24 | 2.2 MB |
| Option B: drop TS service | 4.1 MB | 20 | 1.1 MB |

Pruning for Option A removes: 9 non-English NLS bundles (1.7 MB), `language/css`
+ `language/html` services (1.3 MB), and 75 of 80 basic-language worker targets
(0.9 MB).

### Verified capability parity (real Chrome, Playwright)

Serving `/vs/` from a local static root works with **no** change to
`MonacoEnvironment` — the AMD loader derives the worker URL from its own script
base. Browser-confirmed:

| Capability | A (keep TS) | B (drop TS) |
|---|---|---|
| Editor initializes, typing works | yes | yes |
| Syntax highlighting | yes | yes |
| `pm.` member completion | `environment` / `response` / `test` | **none — widget never opens** |
| Syntax diagnostics | 3 markers | **0 markers** |
| Custom `registerCompletionItemProvider` | yes | yes (main-thread, worker-independent) |
| Failed requests | 0 | `tsMode.js` 404 |

**Decision consequence:** Option B silently removes `addExtraLib` global
IntelliSense and all diagnostics — both documented as implemented in
[monaco-and-completion.md](monaco-and-completion.md). B is a functional
regression, not a size optimization. If Monaco is vendored at all, it must be
Option A.

### Current offline behavior (CDN blocked, measured)

With `cdn.jsdelivr.net` aborted, after the 8s fallback window:

| Surface | Result |
|---|---|
| Monaco loaded | `false` |
| Textarea visible / editable | yes / yes (220px, monospace) |
| Legacy completion popup | **never opens** — 0 items, even on Ctrl+Space |
| `pageerror` | none (fails silently) |
| Failed request | `loader.js` only |

So the present fallback is not "degraded but usable" on the runner page — it is a
bare textarea. See §5 for the underlying defects.

---

## 3. Options

### Option A — Optional npm dependency (`optionalDependencies`)

CLI declares `@http-forge/qa-workbench` as an **optional** dependency. A normal
install pulls both; `--no-optional` (or a failed postinstall) leaves only the CLI.
At runtime `http-forge view` resolves the workbench package and either starts it
or prints the exact install command and exits non-zero.

- Offline: works once installed (no runtime network).
- Security: no install-time code execution beyond what npm already does.
- Cost: two packages, two version streams, a compatibility matrix, and every CLI
  release must state its workbench range.

### Option B — Single package, Monaco optional (recommended)

Keep one package. Treat Monaco as the one heavy asset and make *it* optional, not
the whole workbench. `http-forge view` stays a single command with a single
version number.

- Offline: works when Monaco is present; falls back to the editor path otherwise.
- Security: unchanged.
- Cost: one release process. Adds a build step (copy + prune assets).
- Requires §5 fixes so the fallback is genuinely usable.

### Option C — Runtime auto-install (the original suggestion)

`http-forge view` detects a missing workbench and executes `npm install` for the
user, then opens the Runner page.

- Offline: **fails by construction** — the users who need an air-gapped
  workbench are exactly the ones who cannot run `npm install`. This is a
  structural contradiction, not an implementation detail.
- Security: turns a read-only CLI command into an arbitrary-code-execution
  trigger (`postinstall` of any resolved package). Not acceptable as a default.
- Cost: registry/proxy/private-scope/cache/permission handling; no progress UI;
  30–60s cold start; elevated support burden.
- Only defensible as an explicit `--install` opt-in, installing to
  `~/.http-forge/workbench/` via `execFileSync('npm', [...])` (never a shell).

### Option D — Vendor Monaco into the CLI (current working tree direction)

Fold `min/vs` (Option A pruned set) into `http-forge.cli/dist` and serve it from
the existing local server.

- Offline: full parity, zero CDN trust, version pinned.
- Cost: `dist` 2.3 MB → ~11 MB; new asset route with MIME + gzip handling.

### Option E — Lean Monaco + custom provider

Vendor the 4.1 MB set and reimplement `pm.*` completion as a main-thread
`registerCompletionItemProvider`. Verified feasible (the main-thread provider
path works without a TS worker) but requires writing and maintaining a provider,
and still loses all diagnostics. Poor value versus A.

---

## 4. Comparison

| | CLI size | Offline | First-run UX | Maintenance | Security |
|---|---|---|---|---|---|
| A. optional dep | 2.3 MB | yes (if installed) | one install | **high** (2 packages, matrix) | ok |
| **B. single pkg + optional Monaco** | **2.3 MB base** | **yes** | one install | **low** | ok |
| C. runtime auto-install | 2.3 MB | **no** | 30–60s, no progress | high | **risky** |
| D. vendor Monaco | ~11 MB | yes | one install | low | ok |
| E. lean + custom provider | ~4.1 MB | partial (no diagnostics) | one install | medium | ok |

---

## 5. Pre-existing defects that block any "fallback" story

Any option that keeps Monaco off the critical path depends on the fallback
actually working. It does not, today:

1. **`runner-core.ts` never calls `attachCompletionFn`.**
   `mountMonacoEditor` receives the callback and does nothing with it:

   ```js
   if (typeof attachCompletionFn === 'function') {
     // disable legacy completion once Monaco is active
   }
   ```

   `runner-editors.ts` passes a real `attachCompletion(pre, scriptCompletionProvider)`,
   so the runner's pre/post script editors lose *all* completion when Monaco is
   unavailable. `editor-common.ts` does call it — the two copies have diverged.

2. **`runner-core.ts` has no timeout and no `onerror`.** `grep` finds no
   `setTimeout` and no `onerror` in that file. If the CDN is unreachable,
   `monaco-ready` never fires, so the fallback never runs at all.

3. **The documented "8s fallback" is only half true.**
   [monaco-and-completion.md](monaco-and-completion.md) claims the hidden
   textarea is shown and legacy completion attached after 8s. Only
   `editor-common.ts` implements that; the runner page does not.

4. **Late-load edit loss.** Both `mountMonacoEditor` implementations create the
   editor with `value: initial || ''`, discarding anything the user typed into the
   textarea while waiting. A slow load silently erases input.

Items 1–3 must be fixed before Option A/B/C can claim a usable offline mode.
Item 4 should be fixed regardless.

---

## 6. Recommendation

**Adopt Option B. Do not split the package, and do not auto-install at runtime.**

Reasoning:

- The only heavy asset is Monaco (~8.7 MB). Splitting a package to remove one
  asset doubles release overhead for a size win that is invisible next to a
  170 MB `node_modules`.
- Option C's offline failure mode contradicts the reason the workbench exists. A
  `localhost` QA tool that needs internet access to install itself is a
  contradiction worth avoiding by construction.
- Option B → Option A is a *gradual* migration (move `src/view/` into its own
  package later, unchanged). Option C is a one-way architecture decision that is
  hard to unwind.
- YAGNI: revisit the split only when a second heavy capability appears
  (Playwright browser binaries, Electron shell), or when the workbench needs an
  independent release cadence.

### Suggested sequencing

1. Fix §5 items 1–4 (small, independent of the packaging decision). — **Done.**
2. Implement Monaco artifact handling: `monaco-editor` as a **devDependency**,
   a `scripts/copy-monaco.js` build step that prunes to the Option A set and
   writes to `dist/view/monaco/`, and an asset route with `.js` / `.css` /
   `.ttf` / `.json` MIME types plus gzip and `Cache-Control: immutable`.
   Keep it additive under `server/routes/` (new module, registered by
   `viewer-server.ts`) rather than adding branches to the dispatcher. — **Done.**
   Delivered as `scripts/copy-monaco.js` (27 files, 8.9 MB raw) and
   `src/view/server/routes/asset-routes.ts` serving `/monaco/vs/*`. The loader
   prefers the local build and keeps jsdelivr as a fallback, so a build without
   the assets still works online. Published tarball: 2.6 MB (349 files).
3. Repoint the two loader call sites (`runner-core.ts`, `editor-common.ts`) at
   the local base and add `script.onerror` for corrupt-asset recovery. — **Done**
   as part of item 2, in the single shared `src/view/common/monaco.ts` (the two
   call sites were unified by the earlier defect fix).
4. Only then evaluate making the Monaco asset set an install-time option.

### Rejected

- **Option C as a default.** Retained only as an explicit `--install` opt-in if
  strong demand appears.
- **Option E.** Loses diagnostics for a 4.6 MB saving that issue 1 does not
  consider binding.
- **Option D's unpruned form.** 13 MB for assets that pruning halves.

---

## 7. Open questions

- Should the workbench have its own semver stream at all, or track the CLI
  version exactly? (Recommendation: track exactly until there is a reason not to.)
- Is a first-run *progress* indicator worth adding for any download path?
  (Moot under Option B, where nothing is downloaded at runtime.)
- Does `http-forge view` need a `--no-editor` flag to force the textarea path for
  debugging or low-bandwidth terminals?

## 8. References

- Loader/mount and the defects: `src/view/common/monaco.ts`
  (`ensureMonacoLoader`, `mountMonacoEditor`). The former divergent second copy
  in `editor-common.ts` was removed by the §5 fix.
- Documented-but-incomplete behavior:
  [monaco-and-completion.md](monaco-and-completion.md).
- Asset pipeline (implemented): `scripts/copy-monaco.js` and
  `src/view/server/routes/asset-routes.ts`.
- Static file serving to extend: `src/view/server/viewer-server.ts` (in-memory
  `files` map, `Content-Type` + `Content-Length` only).
- Packaging surface: `package.json` (`files`, `scripts.build`), `.gitignore`.
