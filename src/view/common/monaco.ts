/**
 * Shared Monaco Editor bootstrap for every viewer surface that hosts a code
 * editor (the runner page and the collection/folder/environment/suite editor
 * pages).
 *
 * This module exists so the loader and mount logic live in exactly one place.
 * Before it, `runner-core.ts` and `editor-common.ts` each carried a copy, and
 * the copies had silently diverged: only one of them attached the legacy
 * completion popup when Monaco was unavailable, and neither handled load
 * failure at all.
 *
 * Contract:
 * - `ensureMonacoLoader()` loads the AMD loader at most once and always settles
 *   the outcome by dispatching exactly one of `monaco-ready` or `monaco-failed`
 *   on `document`. Failure is detected from `script.onerror`, from the AMD
 *   `require` error callback, and from a timeout, so the page never waits
 *   forever.
 * - `mountMonacoEditor()` always returns the `<textarea>` that backs the editor.
 *   Callers keep reading/writing that textarea, so save/collect paths are
 *   unchanged whether Monaco is active or not.
 *
 * The `vs` base URL is defined once in `MONACO_BASE_URL`; switching to a
 * vendored local build is a one-line change here rather than an edit in every
 * page.
 */

/**
 * AMD base URL for the Monaco build.
 *
 * The CLI ships a pruned copy of Monaco under `dist/view/monaco/vs` (see
 * `scripts/copy-monaco.js`), served by the viewer at `/monaco/vs`. Using the
 * local build makes the workbench work offline and removes the page-load
 * dependency on a third-party CDN.
 *
 * `MONACO_CDN_BASE_URL` is the fallback used when the assets are absent (a build
 * that skipped the copy step). Detection happens in the browser: the loader
 * probes the local entry point and only falls back on failure, so the common
 * case never touches the network.
 */
const MONACO_LOCAL_BASE_URL = '/monaco/vs';
const MONACO_CDN_BASE_URL = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.44.0/min/vs';

/** How long to show the plain textarea before giving up on a slow Monaco load. */
const MONACO_FALLBACK_TIMEOUT_MS = 8000;

export const MONACO_SCRIPT = `
const MONACO_LOCAL_BASE_URL = '${MONACO_LOCAL_BASE_URL}';
const MONACO_CDN_BASE_URL = '${MONACO_CDN_BASE_URL}';
const MONACO_FALLBACK_TIMEOUT_MS = ${MONACO_FALLBACK_TIMEOUT_MS};

function ensureMonacoLoader() {
  // The loading flag guards concurrent mounts on a live load; the failed flag
  // is terminal so a dead CDN is probed once, not once per editor.
  if (window.__monacoLoading || window.__monacoFailed || window.__monacoReady) return;
  window.__monacoLoading = true;

  // Two distinct outcomes, because they need different handling:
  // - giveUp():   Monaco will never arrive (fetch failed). Terminal.
  // - timeOut():  Monaco is merely slow. We show the textarea now and let the
  //               load finish in the background; if it succeeds we upgrade,
  //               preserving whatever the user typed in the meantime.
  const giveUp = (reason) => {
    if (window.__monacoReady || window.__monacoFailed) return;
    window.__monacoFailed = true;
    try { console.warn('[http-forge] Monaco unavailable (' + reason + '); using plain text editor.'); } catch (e) { /* ignore */ }
    document.dispatchEvent(new Event('monaco-failed'));
  };

  const timeOut = () => {
    if (window.__monacoReady || window.__monacoFailed || window.__monacoTimedOut) return;
    window.__monacoTimedOut = true;
    try { console.warn('[http-forge] Monaco is slow (' + MONACO_FALLBACK_TIMEOUT_MS + 'ms); showing plain text editor while it loads.'); } catch (e) { /* ignore */ }
    document.dispatchEvent(new Event('monaco-timeout'));
  };

  setTimeout(timeOut, MONACO_FALLBACK_TIMEOUT_MS);

  const loadFrom = (baseUrl, onUnavailable) => {
    const script = document.createElement('script');
    script.src = baseUrl + '/loader.js';
    script.onerror = onUnavailable;
    script.onload = () => {
      if (!window.require || !window.require.config) { onUnavailable(); return; }
      window.require.config({ paths: { vs: baseUrl } });
      window.require(['vs/editor/editor.main'], () => {
        if (window.__monacoFailed) return;
        window.__monacoReady = true;
        try {
          fetch('/api/http-forge-globals.d.ts').then((r) => r.text()).then((content) => {
            if (content && window.monaco && window.monaco.languages && window.monaco.languages.typescript) {
              window.monaco.languages.typescript.javascriptDefaults.addExtraLib(content, 'http-forge-globals.d.ts');
            }
          }).catch(() => {});
        } catch (e) { /* ignore */ }
        try {
          window.monaco.languages.registerCompletionItemProvider('javascript', {
            provideCompletionItems: (model, position) => {
              const word = model.getWordUntilPosition(position);
              const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
              const suggestions = [
                { label: 'pm', kind: window.monaco.languages.CompletionItemKind.Variable, insertText: 'pm', range, detail: 'HTTP Forge request/response API' },
                { label: 'console', kind: window.monaco.languages.CompletionItemKind.Variable, insertText: 'console', range, detail: 'Console logging' },
                { label: 'pm.test', kind: window.monaco.languages.CompletionItemKind.Method, insertText: 'pm.test("\${1:name}", function () {\\n  $0\\n});', insertTextRules: window.monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, range },
                { label: 'pm.expect', kind: window.monaco.languages.CompletionItemKind.Method, insertText: 'pm.expect($1)', insertTextRules: window.monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet, range },
                { label: 'pm.response', kind: window.monaco.languages.CompletionItemKind.Property, insertText: 'pm.response', range },
                { label: 'pm.environment', kind: window.monaco.languages.CompletionItemKind.Property, insertText: 'pm.environment', range },
                { label: 'pm.collectionVariables', kind: window.monaco.languages.CompletionItemKind.Property, insertText: 'pm.collectionVariables', range },
              ];
              return { suggestions };
            }
          });
        } catch (e) { /* ignore */ }
        document.dispatchEvent(new Event('monaco-ready'));
      }, () => onUnavailable('editor.main failed to load'));
    };
    document.head.appendChild(script);
  };

  // Prefer the bundled build; fall back to the CDN only when it is missing.
  loadFrom(MONACO_LOCAL_BASE_URL, (detail) => {
    try { console.warn('[http-forge] Local Monaco assets unavailable (' + (detail || 'probe failed') + '); falling back to CDN.'); } catch (e) { /* ignore */ }
    loadFrom(MONACO_CDN_BASE_URL, () => giveUp('no local assets and the CDN is unreachable'));
  });
}

function mountMonacoEditor(container, id, initial, language, attachCompletionFn) {
  const wrapper = document.createElement('div');
  wrapper.className = 'monaco-editor-wrapper';
  wrapper.style.height = '220px';
  wrapper.style.border = '1px solid var(--line)';
  wrapper.style.borderRadius = '.25rem';
  const textarea = document.createElement('textarea');
  textarea.id = id;
  textarea.value = initial || '';
  container.append(wrapper, textarea);
  // Show the textarea immediately so the page stays responsive; swap to Monaco when ready.
  textarea.style.display = '';
  wrapper.style.display = 'none';

  const useFallback = () => {
    if (container.__monacoEditor) return;
    textarea.style.display = '';
    wrapper.style.display = 'none';
    // Wire the legacy completion popup exactly once, and only when Monaco is
    // genuinely unavailable — otherwise inputs would carry two popups.
    if (!container.__fallbackWired) {
      container.__fallbackWired = true;
      if (typeof attachCompletionFn === 'function') {
        try { attachCompletionFn(textarea); } catch (e) { /* ignore */ }
      }
    }
  };

  // Detach the legacy popup handlers when Monaco takes over, otherwise the
  // textarea stays wired to a popup that never shows again.
  const teardownFallback = () => {
    if (!container.__fallbackWired) return;
    container.__fallbackWired = false;
    if (typeof container.__fallbackTeardown === 'function') {
      try { container.__fallbackTeardown(); } catch (e) { /* ignore */ }
      container.__fallbackTeardown = null;
    }
  };

  const init = () => {
    if (!window.monaco || !window.monaco.editor) return false;
    if (container.__monacoEditor) return true;
    const editor = window.monaco.editor.create(wrapper, {
      // Read from the textarea, not from the initial value: the user may have
      // typed while Monaco was still loading and that input must not be lost.
      value: textarea.value,
      language: language || 'javascript',
      theme: 'vs-dark',
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 13,
      scrollBeyondLastLine: false,
      wordWrap: 'on',
    });
    editor.onDidChangeModelContent(() => {
      textarea.value = editor.getValue();
      if (container.__suppressMonacoChange) return;
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    container.__monacoEditor = editor;
    textarea.style.display = 'none';
    wrapper.style.display = '';
    teardownFallback();
    return true;
  };

  if (window.__monacoReady) {
    if (!init()) useFallback();
    return textarea;
  }
  if (window.__monacoFailed) {
    useFallback();
    return textarea;
  }
  ensureMonacoLoader();
  if (window.__monacoTimedOut) useFallback();
  // Slow load: show the textarea at the deadline, then upgrade in place. The
  // upgrade reads textarea.value, so anything typed in the meantime survives.
  document.addEventListener('monaco-timeout', useFallback, { once: true });
  document.addEventListener('monaco-ready', () => { if (!init()) useFallback(); }, { once: true });
  document.addEventListener('monaco-failed', useFallback, { once: true });
  return textarea;
}
`;
