/**
 * Shared shell and browser helpers for the standalone QA editor pages.
 *
 * Each editor page owns its own view/script; this module only provides the
 * common chrome, styles, and small DOM/API helpers so editors do not duplicate
 * each other.
 */

import { EXTENSION_THEME_STYLES } from '../styles/extension-theme';
import { escapeHtml } from './html-utils';
import { RUNNER_STYLES } from '../styles/runner-styles';

export const EDITOR_STYLES = `
[hidden]{display:none !important}
.editor-page{max-width:1280px;margin:0 auto;padding:1rem 1.2rem}
.embedded .editor-page{max-width:none;padding:.5rem .8rem}
.editor-header{display:flex;gap:1rem;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line);padding:.7rem 1.2rem;margin-bottom:1rem;flex-wrap:wrap}
.editor-header h1{font-size:1.1rem;margin:0}.editor-header .muted{color:#777;font-size:.85rem}
.suite-toolbar{display:flex;gap:.5rem;align-items:center;margin-bottom:.6rem;flex-wrap:wrap}
.suite-toolbar .context-menu{top:2rem;left:0}
.editor-context-menu{position:fixed;z-index:1000}
.editor-context-menu button.danger{color:var(--vscode-errorForeground,#f48771)}
.progress-section{border:1px solid var(--line);border-radius:.4rem;padding:.5rem .6rem;margin:.6rem 0}
.progress-header{display:flex;justify-content:space-between;font-size:.85rem;margin-bottom:.3rem}
.progress-bar-container{height:10px;background:var(--bg);border-radius:999px;overflow:hidden}
.progress-bar{height:100%;width:0;background:var(--vscode-focusBorder,#007acc);transition:width .2s}
.progress-stats{display:flex;gap:.8rem;margin-top:.3rem;font-size:.8rem;color:#777}
.suite-layout{display:grid;grid-template-columns:var(--suite-left-width,360px) 4px minmax(0,1fr);min-height:72vh;border:1px solid var(--line);border-radius:.5rem;overflow:hidden}
.suite-left{border-right:1px solid var(--line);padding:.8rem;display:flex;flex-direction:column;min-width:0}
.resize-handle.resize-v{cursor:ew-resize;width:4px;background:var(--line);flex:0 0 auto}
.resize-handle.resize-v:hover{background:var(--vscode-focusBorder,#007acc)}
.suite-right{padding:.8rem;min-width:0;overflow:auto}
.flow-node{border:1px solid var(--line);border-radius:.4rem;padding:.45rem .55rem;margin-bottom:.35rem;background:var(--bg)}
.flow-title{display:flex;gap:.4rem;align-items:center}.flow-title .method{font-size:.72rem}
.flow-title .twisty{width:1rem;text-align:center;color:#777;cursor:pointer;flex:0 0 auto;user-select:none}
.flow-actions{margin-left:auto;display:flex;gap:.2rem}.flow-actions button{padding:.1rem .3rem;font-size:.75rem}
.flow-children{margin-left:14px;border-left:1px dashed var(--line);padding-left:8px}
.node-type-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.4rem}
.modal-backdrop{position:fixed;inset:0;background:#0006;display:flex;align-items:center;justify-content:center;z-index:50}
.modal-card{background:Canvas;color:inherit;border:1px solid var(--line);border-radius:.5rem;padding:1rem;max-width:780px;width:calc(100vw - 2rem);max-height:86vh;overflow:auto;box-shadow:0 12px 40px #0005}
.flow-node{}
.scripts-tabs-container{display:flex;flex-direction:row;height:320px;gap:0;border:1px solid var(--vscode-panel-border,#3c3c3c);border-radius:4px;overflow:hidden}
.script-tabs-vertical{display:flex;flex-direction:column;width:120px;min-width:120px;border-right:1px solid var(--vscode-panel-border,#3c3c3c);background:var(--vscode-sideBar-background,#252526)}
.script-tab-vertical{display:flex;align-items:center;gap:8px;padding:12px;border:none;background:transparent;color:var(--vscode-foreground,#cccccc);cursor:pointer;text-align:left;border-left:3px solid transparent;font-size:12px;transition:all .15s ease}
.script-tab-vertical:hover{background:var(--vscode-list-hoverBackground,#2a2d2e)}
.script-tab-vertical.active{background:var(--vscode-list-activeSelectionBackground,#094771);color:var(--vscode-list-activeSelectionForeground,#ffffff);border-left-color:var(--vscode-focusBorder,#007acc)}
.script-tab-icon{font-size:10px;opacity:.7}
.script-tab-label{font-weight:500}
.script-panels{flex:1;display:flex;flex-direction:column;min-width:0;overflow:hidden;background:var(--vscode-editor-background,#1e1e1e)}
.script-tab-panel{display:none;flex:1;flex-direction:column;padding:4px;overflow:hidden}
.script-tab-panel.active{display:flex}
.script-tab-panel .monaco-editor-wrapper{flex:1;min-height:0}
#result-modal{z-index:1000}
.result-detail-modal{display:flex;flex-direction:column;background:var(--vscode-editor-background,Canvas);color:var(--vscode-foreground,inherit);border:1px solid var(--vscode-panel-border,var(--line));border-radius:6px;width:90%;max-width:900px;max-height:85vh;box-shadow:0 8px 32px #0006;overflow:hidden}
.result-modal-header{display:flex;align-items:center;gap:10px;padding:12px 16px;background:var(--vscode-sideBar-background,#252526);border-bottom:1px solid var(--vscode-panel-border,var(--line))}
.result-modal-title{display:flex;align-items:center;gap:10px;font-weight:600;min-width:0;flex:1}
.result-modal-request-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.result-modal-status-icon{font-size:1.1em}
.result-modal-status-icon.passed{color:#4caf50}
.result-modal-status-icon.warned{color:#ff9800}
.result-modal-status-icon.failed{color:#f44336}
.result-modal-meta{font-size:.85em;color:var(--vscode-descriptionForeground,#858585);margin-left:auto;white-space:nowrap}
.result-modal-close{background:none;border:0;color:inherit;font-size:1.3em;line-height:1;padding:2px 8px;cursor:pointer;border-radius:4px;margin-left:8px}
.result-modal-close:hover{background:var(--vscode-list-hoverBackground,#2a2d2e)}
.result-modal-tabs{display:flex;padding:0 12px;background:var(--vscode-sideBar-background,#252526);border-bottom:1px solid var(--vscode-panel-border,var(--line));overflow-x:auto}
.result-modal-tab{background:none;border:0;border-bottom:2px solid transparent;border-radius:0;padding:10px 16px;font-size:.85em;color:var(--vscode-descriptionForeground,#858585);cursor:pointer}
.result-modal-tab:hover{color:var(--vscode-foreground,#ccc)}
.result-modal-tab.active{color:var(--vscode-foreground,#ccc);border-bottom-color:var(--vscode-focusBorder,#007acc)}
.result-modal-content{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column}
.result-modal-panel{display:none;flex:1;min-height:0;overflow:auto;padding:12px 16px}
.result-modal-panel.active{display:block}
.result-panel-toolbar{display:flex;gap:8px;align-items:center;margin-bottom:10px}
.result-body-content{background:var(--vscode-editor-background,#1e1e1e);border:1px solid var(--vscode-panel-border,var(--line));border-radius:4px;padding:12px;margin:0;overflow:auto;max-height:calc(85vh - 220px);white-space:pre-wrap;word-break:break-word;font-family:var(--vscode-editor-font-family,monospace);font-size:.85em}
.result-headers-table{width:100%;border-collapse:collapse;font-size:.85em}
.result-headers-table th,.result-headers-table td{text-align:left;padding:6px 10px;border-bottom:1px solid var(--vscode-panel-border,var(--line));vertical-align:top;word-break:break-word}
.result-headers-table th{background:var(--vscode-sideBar-background,#252526);font-weight:600;position:sticky;top:0}
.result-headers-table td:first-child{font-family:var(--vscode-editor-font-family,monospace);color:var(--vscode-descriptionForeground,#858585);width:40%}
.result-request-info{background:var(--vscode-sideBar-background,#252526);border-radius:4px;padding:12px;margin-bottom:16px}
.result-request-info-row{display:flex;gap:12px;padding:4px 0;align-items:flex-start}
.result-request-info-row .label{font-weight:600;min-width:140px;color:var(--vscode-descriptionForeground,#858585)}
.result-request-info-row .value{word-break:break-all}
.result-request-subtabs{display:flex;gap:8px;margin-bottom:12px;border-bottom:1px solid var(--vscode-panel-border,var(--line))}
.result-request-subtab{background:none;border:0;border-bottom:2px solid transparent;border-radius:0;padding:6px 12px;cursor:pointer;color:var(--vscode-descriptionForeground,#858585)}
.result-request-subtab.active{color:var(--vscode-foreground,#ccc);border-bottom-color:var(--vscode-focusBorder,#007acc)}
.result-request-subpanel{display:none}
.result-request-subpanel.active{display:block}
.result-request-subpanel h4{margin:0 0 8px}
.result-test-summary{display:flex;gap:16px;flex-wrap:wrap;padding:12px;margin-bottom:12px;background:var(--vscode-sideBar-background,#252526);border-radius:4px}
.result-test-summary-item.passed{color:#4caf50}
.result-test-summary-item.warned{color:#ff9800}
.result-test-summary-item.failed{color:#f44336}
.result-test-summary-item.skipped{color:#858585}
.result-test-list{display:flex;flex-direction:column;gap:4px}
.result-test-item{display:flex;gap:8px;padding:8px 12px;border-left:3px solid transparent;border-radius:4px;background:var(--vscode-sideBar-background,#252526)}
.result-test-item.passed{border-left-color:#4caf50}
.result-test-item.warned{border-left-color:#ff9800}
.result-test-item.failed{border-left-color:#f44336}
.result-test-item.skipped{border-left-color:#858585}
.result-test-icon{font-size:1.1em;line-height:1.4}
.result-test-item.passed .result-test-icon{color:#4caf50}
.result-test-item.warned .result-test-icon{color:#ff9800}
.result-test-item.failed .result-test-icon{color:#f44336}
.result-test-item.skipped .result-test-icon{color:#858585}
.result-test-content{flex:1;min-width:0}
.result-test-name{font-weight:500}
.result-test-message{font-size:.85em;color:#f44336;margin-top:4px;word-break:break-word}
.config-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.6rem}
.config-item{display:flex;flex-direction:column;gap:.2rem}.config-item label{font-size:.8rem;color:#777}
.summary-cards{display:flex;gap:.5rem;flex-wrap:wrap;margin:.6rem 0}.summary-card{border:1px solid var(--line);border-radius:.4rem;padding:.4rem .7rem;min-width:80px}
.summary-card .value{font-size:1.2rem;font-weight:700}.summary-card .label{font-size:.75rem;color:#777}
.results-list{display:flex;flex-direction:column;gap:.15rem}
.results-list.virtualized{display:block;height:min(60vh,600px);overflow-y:auto;position:relative}
.results-list.virtualized .virtual-spacer{position:absolute;top:0;left:0;width:1px;pointer-events:none}
.results-list.virtualized .virtual-items{position:absolute;left:0;right:0}
.results-list.virtualized .result-item,.results-list.virtualized .result-group-header{height:36px;box-sizing:border-box;overflow:hidden}
.result-item{display:flex;gap:.5rem;align-items:center;padding:.3rem .4rem;border-bottom:1px solid var(--line);font-size:.85rem}
.result-item .status-icon{width:1rem;text-align:center}.result-item.pass .status-icon{color:#4caf50}.result-item.fail .status-icon{color:#f44336}
.result-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.history-item{display:flex;gap:.5rem;align-items:center;padding:.4rem;border-bottom:1px solid var(--line);font-size:.85rem}
.history-item .grow{flex:1;min-width:0}.history-item .muted{color:#777}
.status-line{min-height:1.2em;color:#777;font-size:.85rem;margin:.3rem 0}.status-line.error{color:var(--bad)}
@media(max-width:900px){.suite-layout{grid-template-columns:1fr}.suite-left{border-right:0;border-bottom:1px solid var(--line)}}
`;

export const EDITOR_COMMON_SCRIPT = `
const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

async function api(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({ error: response.statusText }));
  if (!response.ok) throw new Error(data.error || response.statusText);
  return data;
}

function queryParam(name) { return new URLSearchParams(location.search).get(name); }

if (queryParam('embedded') === '1') {
  document.body.classList.add('embedded');
  const header = document.querySelector('.editor-header');
  if (header) header.style.display = 'none';
}

function showStatus(message, isError) {
  const status = $('status');
  if (!status) return;
  status.textContent = message || '';
  status.classList.toggle('error', Boolean(isError));
}

// Monaco loader (CDN) — best-effort; falls back to textarea if unavailable.
function ensureMonacoLoader() {
  if (window.__monacoLoading) return;
  window.__monacoLoading = true;
  const script = document.createElement('script');
  script.src = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.44.0/min/vs/loader.js';
  script.onload = () => {
    if (window.require) {
      window.require.config({ paths: { vs: 'https://cdn.jsdelivr.net/npm/monaco-editor@0.44.0/min/vs' } });
      window.require(['vs/editor/editor.main'], () => {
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
              ];
              return { suggestions };
            }
          });
        } catch (e) { /* ignore */ }
        document.dispatchEvent(new Event('monaco-ready'));
      });
    }
  };
  document.head.appendChild(script);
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
  textarea.style.display = '';
  wrapper.style.display = 'none';

  const init = () => {
    if (!window.monaco || !window.monaco.editor) return false;
    if (container.__monacoEditor) return true;
    const editor = window.monaco.editor.create(wrapper, {
      value: initial || '',
      language: language || 'javascript',
      theme: 'vs-dark',
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 13,
      scrollBeyondLastLine: false,
      wordWrap: 'on',
    });
    editor.onDidChangeModelContent(() => { textarea.value = editor.getValue(); });
    container.__monacoEditor = editor;
    textarea.style.display = 'none';
    wrapper.style.display = '';
    return true;
  };
  if (window.__monacoReady) {
    init();
  } else {
    ensureMonacoLoader();
    document.addEventListener('monaco-ready', () => init(), { once: true });
  }
  setTimeout(() => {
    if (!container.__monacoEditor) {
      textarea.style.display = '';
      wrapper.style.display = 'none';
      if (typeof attachCompletionFn === 'function') attachCompletionFn(textarea);
    }
  }, 8000);
  return textarea;
}

/**
 * Set the content of an editor mounted by mountMonacoEditor(), keeping the
 * hidden textarea (read by save handlers) and the Monaco model in sync.
 */
function setMountedEditorValue(container, value) {
  const text = value === undefined || value === null ? '' : String(value);
  if (container && container.__monacoEditor) container.__monacoEditor.setValue(text);
  const textarea = container ? container.querySelector('textarea') : null;
  if (textarea) textarea.value = text;
}

function hint(box, text) {
  const paragraph = document.createElement('p');
  paragraph.className = 'muted';
  paragraph.textContent = text;
  box.appendChild(paragraph);
}

function panelHeading(box, title, subtitle) {
  const heading = document.createElement('h2');
  heading.className = 'panel-title';
  heading.textContent = title;
  box.appendChild(heading);
  if (subtitle) {
    const text = document.createElement('p');
    text.className = 'panel-subtitle';
    text.textContent = subtitle;
    box.appendChild(text);
  }
}

function fieldInput(box, id, label, value, type) {
  const row = document.createElement('label');
  row.className = 'setting-row';
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.id = id;
  input.type = type || 'text';
  input.value = value === undefined || value === null ? '' : String(value);
  row.append(name, input);
  box.appendChild(row);
}

function fieldSelect(box, id, label, options, value) {
  const row = document.createElement('label');
  row.className = 'setting-row';
  const name = document.createElement('span');
  name.textContent = label;
  const select = document.createElement('select');
  select.id = id;
  for (const optionValue of options) {
    const option = document.createElement('option');
    option.value = optionValue;
    option.textContent = optionValue;
    select.appendChild(option);
  }
  select.value = value || options[0];
  row.append(name, select);
  box.appendChild(row);
}

function getCompletionContext(text, pos) {
  const before = text.slice(0, pos);
  const open = before.lastIndexOf('{{');
  const close = before.lastIndexOf('}}');
  if (open > close && pos - open <= 80) {
    return { kind: 'variable', start: open + 2, end: pos, token: before.slice(open + 2) };
  }
  const match = before.match(/[A-Za-z0-9_$.]*$/);
  const token = match ? match[0] : '';
  return { kind: 'word', start: pos - token.length, end: pos, token };
}

function variableCompletions(token) {
  const keys = (window.__envVariableKeys || []);
  const lower = (token || '').toLowerCase();
  return keys
    .filter((key) => key.toLowerCase().startsWith(lower))
    .map((key) => ({ label: key, insertText: key, detail: 'variable' }));
}

function inputCompletionProvider(kind) {
  return (text, pos, force) => {
    const context = getCompletionContext(text, pos);
    if (context.kind === 'variable') {
      const items = variableCompletions(context.token);
      return items.length ? { start: context.start, end: context.end, items } : null;
    }
    if (!context.token && !force) return null;
    return null;
  };
}

const completionState = { textarea: null, items: [], index: 0, start: 0, end: 0, blurTimer: null };

function hideCompletion() {
  if (completionState.blurTimer) { clearTimeout(completionState.blurTimer); completionState.blurTimer = null; }
  const popup = $('completion-popup');
  if (popup) { popup.hidden = true; popup.innerHTML = ''; }
  completionState.textarea = null;
  completionState.items = [];
}

function renderCompletion() {
  const popup = $('completion-popup');
  const textarea = completionState.textarea;
  if (!popup || !textarea) return;
  popup.innerHTML = '';
  completionState.items.forEach((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = index === completionState.index ? 'active' : '';
    button.innerHTML = '<strong>' + esc(item.label) + '</strong>' + (item.detail ? '<span class="detail">' + esc(item.detail) + '</span>' : '');
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
      if (completionState.blurTimer) { clearTimeout(completionState.blurTimer); completionState.blurTimer = null; }
      insertCompletion(item);
    });
    popup.appendChild(button);
  });
  const rect = textarea.getBoundingClientRect();
  popup.style.left = Math.max(8, rect.left + window.scrollX) + 'px';
  popup.style.top = (rect.bottom + 260 > window.innerHeight ? Math.max(8, rect.top + window.scrollY - 260) : rect.bottom + window.scrollY + 4) + 'px';
  popup.style.width = Math.min(Math.max(240, rect.width * 0.7), 720) + 'px';
  popup.hidden = false;
}

function insertCompletion(item) {
  const textarea = completionState.textarea;
  if (!textarea) return;
  const before = textarea.value.slice(0, completionState.start);
  const after = textarea.value.slice(completionState.end);
  textarea.value = before + item.insertText + after;
  const caret = completionState.start + item.insertText.length;
  textarea.focus();
  textarea.setSelectionRange(caret, caret);
  hideCompletion();
}

function updateCompletion(textarea, provider, force) {
  if (completionState.blurTimer) { clearTimeout(completionState.blurTimer); completionState.blurTimer = null; }
  const output = provider(textarea.value, textarea.selectionStart, force);
  if (!output || !output.items || !output.items.length) { hideCompletion(); return; }
  completionState.textarea = textarea;
  completionState.items = output.items.slice(0, 60);
  completionState.index = 0;
  completionState.start = output.start;
  completionState.end = output.end;
  renderCompletion();
}

function attachCompletion(textarea, provider) {
  textarea.addEventListener('input', () => updateCompletion(textarea, provider, false));
  textarea.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === ' ') {
      event.preventDefault();
      updateCompletion(textarea, provider, true);
      return;
    }
    if (completionState.textarea !== textarea) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      completionState.index = (completionState.index + delta + completionState.items.length) % completionState.items.length;
      renderCompletion();
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      if (completionState.items.length) {
        event.preventDefault();
        insertCompletion(completionState.items[completionState.index]);
      }
    } else if (event.key === 'Escape') {
      hideCompletion();
    }
  });
  textarea.addEventListener('focus', () => {
    if (completionState.blurTimer) { clearTimeout(completionState.blurTimer); completionState.blurTimer = null; }
    updateCompletion(textarea, provider, true);
  });
  textarea.addEventListener('blur', () => {
    completionState.blurTimer = setTimeout(() => {
      if (completionState.textarea === textarea && document.activeElement !== textarea) hideCompletion();
    }, 150);
  });
}

function kvRow(container, key, value, lists) {
  lists = lists || {};
  const row = document.createElement('div');
  row.className = 'kv-row';
  const keyInput = document.createElement('input');
  keyInput.className = 'kv-key';
  keyInput.placeholder = 'name';
  keyInput.value = key || '';
  const valueInput = document.createElement('input');
  valueInput.className = 'kv-value';
  valueInput.placeholder = 'value';
  valueInput.value = value || '';
  if (lists.valueProvider) {
    attachCompletion(valueInput, lists.valueProvider);
  }
  if (lists.keyProvider) {
    attachCompletion(keyInput, lists.keyProvider);
  }
  const remove = document.createElement('button');
  remove.textContent = '×';
  remove.className = 'secondary';
  remove.addEventListener('click', () => row.remove());
  row.append(keyInput, valueInput, remove);
  container.appendChild(row);
  return row;
}

function kvEditor(container, rows, lists) {
  lists = lists || {};
  container.innerHTML = '';
  if (!rows || !rows.length) kvRow(container, '', '', lists);
  for (const row of rows || []) kvRow(container, row.key, row.value, lists);
  const add = document.createElement('button');
  add.textContent = '+ Add';
  add.className = 'secondary';
  add.addEventListener('click', () => {
    const row = kvRow(container, '', '', lists);
    container.insertBefore(row, add);
  });
  container.appendChild(add);
}

function collectKv(container) {
  const out = {};
  if (!container) return out;
  container.querySelectorAll('.kv-row').forEach((row) => {
    const key = row.querySelector('.kv-key').value.trim();
    if (key) out[key] = row.querySelector('.kv-value').value;
  });
  return out;
}

function tabbedEditor(box, tabs) {
  const bar = document.createElement('div');
  bar.className = 'tabs';
  const content = document.createElement('div');
  const panes = {};
  const buttons = {};
  const activate = (id) => {
    Object.entries(panes).forEach(([key, pane]) => { pane.style.display = key === id ? 'block' : 'none'; });
    Object.entries(buttons).forEach(([key, button]) => { button.classList.toggle('active', key === id); });
  };
  for (const tab of tabs) {
    const button = document.createElement('button');
    button.textContent = tab.label;
    button.dataset.tab = tab.id;
    button.addEventListener('click', () => activate(tab.id));
    bar.appendChild(button);
    buttons[tab.id] = button;
    const pane = document.createElement('div');
    pane.className = 'pane';
    content.appendChild(pane);
    panes[tab.id] = pane;
    tab.render(pane);
  }
  box.append(bar, content);
  if (tabs[0]) activate(tabs[0].id);
  return { activate, panes };
}

function authEditor(box, auth, prefix) {
  const current = auth || { type: 'inherit' };
  const typeRow = document.createElement('label');
  typeRow.className = 'setting-row';
  const typeLabel = document.createElement('span');
  typeLabel.textContent = 'Type';
  const typeSelect = document.createElement('select');
  typeSelect.id = prefix + '-auth-type';
  for (const value of ['inherit', 'none', 'bearer', 'basic', 'apikey', 'oauth2']) {
    const option = document.createElement('option');
    option.value = value; option.textContent = value; typeSelect.appendChild(option);
  }
  typeSelect.value = current.type || 'inherit';
  typeRow.append(typeLabel, typeSelect); box.appendChild(typeRow);
  const fields = document.createElement('div'); fields.id = prefix + '-auth-fields'; box.appendChild(fields);
  const renderFields = () => {
    fields.innerHTML = '';
    const type = typeSelect.value;
    if (type === 'bearer') fieldInput(fields, prefix + '-auth-bearer', 'Token', current.bearerToken || '');
    else if (type === 'basic') {
      fieldInput(fields, prefix + '-auth-basic-user', 'Username', current.basicAuth?.username || '');
      fieldInput(fields, prefix + '-auth-basic-pass', 'Password', current.basicAuth?.password || '', 'password');
    } else if (type === 'apikey') {
      fieldInput(fields, prefix + '-auth-apikey-key', 'Key name', current.apikey?.key || '');
      fieldInput(fields, prefix + '-auth-apikey-value', 'Key value', current.apikey?.value || '');
      fieldSelect(fields, prefix + '-auth-apikey-in', 'Add to', ['header', 'query'], current.apikey?.in || 'header');
    } else if (type === 'oauth2') hint(fields, 'OAuth 2.0 configuration is preserved.');
    else hint(fields, 'No additional fields for this authorization type.');
  };
  typeSelect.addEventListener('change', renderFields);
  renderFields();
}

function collectAuth(prefix, existing) {
  const type = $(prefix + '-auth-type')?.value;
  if (!type) return undefined;
  const auth = { type };
  if (type === 'bearer') auth.bearerToken = $(prefix + '-auth-bearer')?.value || '';
  else if (type === 'basic') auth.basicAuth = {
    username: $(prefix + '-auth-basic-user')?.value || '',
    password: $(prefix + '-auth-basic-pass')?.value || '',
  };
  else if (type === 'apikey') auth.apikey = {
    key: $(prefix + '-auth-apikey-key')?.value || '',
    value: $(prefix + '-auth-apikey-value')?.value || '',
    in: $(prefix + '-auth-apikey-in')?.value === 'query' ? 'query' : 'header',
  };
  else if (type === 'oauth2') auth.oauth2 = (existing && existing.oauth2) || { grantType: 'authorization_code' };
  return auth;
}

function scriptEditors(box, prefix, scripts) {
  const container = document.createElement('div');
  container.className = 'scripts-tabs-container';
  container.style.height = '320px';

  const tabs = document.createElement('div');
  tabs.className = 'script-tabs-vertical';

  const preBtn = document.createElement('button');
  preBtn.className = 'script-tab-vertical active';
  preBtn.innerHTML = '<span class="script-tab-icon">⚙</span><span class="script-tab-label">Pre-request</span>';
  const postBtn = document.createElement('button');
  postBtn.className = 'script-tab-vertical';
  postBtn.innerHTML = '<span class="script-tab-icon">✓</span><span class="script-tab-label">Post-response</span>';
  tabs.append(preBtn, postBtn);

  const panels = document.createElement('div');
  panels.className = 'script-panels';

  const prePanel = document.createElement('div');
  prePanel.className = 'script-tab-panel active';
  const pre = mountMonacoEditor(prePanel, prefix + '-pre-script', (scripts && scripts.preRequest) || '', 'javascript', null);

  const postPanel = document.createElement('div');
  postPanel.className = 'script-tab-panel';
  const post = mountMonacoEditor(postPanel, prefix + '-post-script', (scripts && scripts.postResponse) || '', 'javascript', null);

  panels.append(prePanel, postPanel);
  container.append(tabs, panels);
  box.append(container);

  const activate = (which) => {
    preBtn.classList.toggle('active', which === 'pre');
    postBtn.classList.toggle('active', which === 'post');
    prePanel.classList.toggle('active', which === 'pre');
    postPanel.classList.toggle('active', which === 'post');
    if (which === 'pre' && pre && pre.layout) pre.layout();
    if (which === 'post' && post && post.layout) post.layout();
  };
  preBtn.addEventListener('click', () => activate('pre'));
  postBtn.addEventListener('click', () => activate('post'));
}

function collectScripts(prefix) {
  return { preRequest: $(prefix + '-pre-script')?.value || '', postResponse: $(prefix + '-post-script')?.value || '' };
}

async function initEnvironmentSelect() {
  const workspace = await api('/api/workspace');
  const select = $('environment');
  if (!select) return;
  select.innerHTML = '';
  for (const environment of workspace.environments || []) {
    const option = document.createElement('option');
    option.value = environment; option.textContent = environment; select.appendChild(option);
  }
  // Listen for environment activation from the parent runner (embedded mode).
  if (window.parent && window.parent !== window) {
    window.addEventListener('message', (event) => {
      const data = event.data || {};
      if (data.type === 'http-forge-environment-activated' && data.name) {
        if (Array.from(select.options).some((o) => o.value === data.name)) {
          select.value = data.name;
        }
      }
    });
  }
  const requestedEnv = queryParam('env');
  if (requestedEnv && workspace.environments && workspace.environments.includes(requestedEnv)) {
    select.value = requestedEnv;
    // activate it server-side so runs use it
    api('/api/environments/' + encodeURIComponent(requestedEnv) + '/select', { method: 'POST' }).catch(() => {});
  } else if (workspace.selectedEnvironment) {
    select.value = workspace.selectedEnvironment;
  }
}

initEnvironmentSelect().catch((error) => showStatus(String(error), true));
`;

export interface EditorShellOptions {
  title: string;
  subtitle?: string;
  body: string;
  script: string;
}

export function renderEditorShell(options: EditorShellOptions): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(options.title)}</title>
  <style>${RUNNER_STYLES}${EDITOR_STYLES}${EXTENSION_THEME_STYLES}</style>
</head>
<body>
  <header class="editor-header">
    <div><a href="/runner.html">← Workspace</a> &nbsp; <strong>${escapeHtml(options.title)}</strong>${options.subtitle ? ` <span class="muted">${escapeHtml(options.subtitle)}</span>` : ''}</div>
    <label class="env">Environment <select id="environment"></select></label>
  </header>
  <main class="editor-page">
    <div id="status" class="status-line"></div>
    ${options.body}
  </main>
  <div id="completion-popup" class="completion-popup" hidden></div>
  <script>${EDITOR_COMMON_SCRIPT}</script>
  <script>${options.script}</script>
</body>
</html>`;
}
