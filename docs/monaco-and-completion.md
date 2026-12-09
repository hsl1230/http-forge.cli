# Monaco Editor & Code Completion Parity

Saved for later. Goal: use Monaco for all script editors in the CLI runner, with
code completion consistent with VS Code (non-AI completion only).

## Scope
- Script editors: request pre/post-response scripts, collection/folder/suite
  scripts, node scripts. Currently plain `<textarea>`.
- Completion: variable, header, URL, query, body, and HTTP Forge API
  completions (pm.*, console, etc.) matching VS Code's IntelliSense, excluding
  AI-powered suggestions.

## Approach options
1. Load Monaco from CDN (jsdelivr/unpkg) when online; fall back to textarea.
2. Bundle Monaco locally (increases CLI size significantly).
3. Use a lighter editor (CodeMirror) — not VS Code parity.

Recommend option 1 for parity with offline fallback.

## Status
Implemented. Monaco loads from CDN (jsdelivr) with textarea fallback.
Script editors in runner request pane and collection/folder/suite/node editors
now use Monaco (vs-dark, JS language). Change events sync to hidden textareas so
existing save paths work. Basic completion provider registered for pm/console
and common snippets. The workspace's `.http-forge/assets/http-forge-globals.d.ts`
is fetched from `/api/http-forge-globals.d.ts` and added via
`monaco.languages.typescript.javascriptDefaults.addExtraLib`, so all declared
globals/interfaces are available for IntelliSense.

## Remaining
- Port full variable/header/query/body completion lists into Monaco providers.
- Read-only handling and layout on tab/iframe visibility.
- Environment page script editors (none currently).

## Risks
- CDN dependency for offline users.
- Monaco bundle size if vendored.
- Completion parity requires porting TS/JS language service snippets.

## References
- Extension: `http-forge/resources/features/request-tester/modules/*` (Monaco init).
- CLI: `src/view/runner-script.ts` `attachCompletion`, script editors.
