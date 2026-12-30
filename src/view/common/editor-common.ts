/**
 * Shared shell and browser helpers for the standalone QA editor pages.
 *
 * Each editor page owns its own view/script; this module only provides the
 * common chrome, styles, and small DOM/API helpers so editors do not duplicate
 * each other.
 */

import { EXTENSION_THEME_STYLES } from '../styles/extension-theme';
import { escapeHtml } from './html-utils';
import { MONACO_SCRIPT } from './monaco';
import { COMPLETION_SCRIPT } from './completion';
import { ICON_SCRIPT, brandSvg } from './icons';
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
.progress-bar-container{width:100%;height:6px;background-color:var(--vscode-progressBar-background,#0e70c0);border-radius:3px;overflow:hidden}
.progress-bar{height:100%;width:0%;background:linear-gradient(90deg,var(--success-color,#4caf50) 0 var(--pass-end,0%),var(--warning-color,#ff9800) var(--pass-end,0%) var(--warn-end,0%),var(--error-color,#f44336) var(--warn-end,0%) var(--fail-end,0%),var(--vscode-progressBar-background,#0e70c0) var(--fail-end,0%) 100%);transition:width .3s ease,background .3s ease}
.progress-stats{display:flex;gap:16px;margin-top:8px}
.progress-stats .stat{display:flex;align-items:center;gap:4px;font-size:.85em}
.progress-stats .stat-passed{color:var(--success-color,#4caf50)}
.progress-stats .stat-warned{color:var(--warning-color,#ff9800)}
.progress-stats .stat-failed{color:var(--error-color,#f44336)}
.progress-stats .stat-skipped{color:var(--warning-color,#ff9800)}
.suite-layout{display:grid;grid-template-columns:var(--suite-left-width,360px) 4px minmax(0,1fr);min-height:72vh;border:1px solid var(--line);border-radius:.5rem;overflow:hidden}
.suite-left{border-right:1px solid var(--line);padding:.8rem;display:flex;flex-direction:column;min-width:0}
.resize-handle.resize-v{cursor:ew-resize;width:4px;background:var(--line);flex:0 0 auto}
.resize-handle.resize-v:hover{background:var(--vscode-focusBorder,#007acc)}
.suite-right{padding:.8rem;min-width:0;overflow:auto}
.flow-node{border:1px solid var(--line);border-radius:.4rem;padding:.45rem .55rem;margin-bottom:.35rem;background:var(--bg)}
.flow-title{display:flex;gap:.4rem;align-items:center}.flow-title .method{font-size:.72rem}
.node-badge{flex-shrink:0;font-size:.68em;font-weight:700;text-transform:uppercase;padding:2px 5px;border-radius:3px;color:#fff;line-height:1.3}
.node-label{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.node-summary{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.node-type-card{display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:10px 12px;border:1px solid var(--vscode-panel-border,#424242);border-radius:6px;background:var(--vscode-editor-background,#1e1e1e);cursor:pointer;text-align:left}
.node-type-card:hover{border-color:var(--vscode-focusBorder,#007acc);background:var(--vscode-list-hoverBackground,#2a2d2e)}
.ntc-icon{font-size:1.3em;line-height:1}
.ntc-label{font-size:.9em;font-weight:600;color:var(--vscode-foreground,#ccc)}
.ntc-desc{font-size:.75em;color:var(--vscode-descriptionForeground,#858585)}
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
.summary-cards{display:flex;gap:12px;flex-wrap:wrap;margin:.6rem 0}
.summary-card{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:10px 12px;background-color:var(--vscode-editor-background,#1e1e1e);border-radius:6px;border:1px solid var(--vscode-panel-border,#424242);min-width:80px}
.summary-card .value{font-size:1.4em;font-weight:600;line-height:1.2}
.summary-card .label{font-size:.75em;color:var(--vscode-descriptionForeground,#858585);text-transform:uppercase;letter-spacing:.5px;margin-top:4px}
.summary-card.success .value{color:var(--success-color,#4caf50)}
.summary-card.error .value{color:var(--error-color,#f44336)}
.summary-card.warning .value{color:var(--warning-color,#ff9800)}
.summary-card.warned .value{color:var(--warning-color,#ff9800)}
.results-list{display:flex;flex-direction:column;gap:.15rem}
.results-list.virtualized{display:block;height:min(60vh,600px);overflow-y:auto;position:relative}
.results-list.virtualized .virtual-spacer{position:absolute;top:0;left:0;width:1px;pointer-events:none}
.results-list.virtualized .virtual-items{position:absolute;left:0;right:0}
.results-list.virtualized .result-item,.results-list.virtualized .result-group-header{height:36px;box-sizing:border-box;overflow:hidden}
.result-group-header{display:flex;align-items:center;gap:6px;padding:6px 12px 6px 22px;box-sizing:border-box;font-weight:600;font-size:.85em;color:var(--vscode-descriptionForeground,#858585);background-color:var(--vscode-editorWidget-background,rgba(255,255,255,0.03));border-bottom:1px solid var(--vscode-panel-border,var(--line));cursor:pointer;user-select:none}
.result-group-header:hover{background-color:var(--vscode-list-hoverBackground,#2a2d2e)}
.group-header-toggle,.group-header-icon{flex-shrink:0}
.group-header-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.result-item{display:flex;gap:.5rem;align-items:center;padding:.3rem .4rem;border-bottom:1px solid var(--line);font-size:.85rem}
.result-item .status-icon{width:1rem;text-align:center}.result-item.pass .status-icon{color:#4caf50}.result-item.warned .status-icon{color:#ff9800}.result-item.fail .status-icon{color:#f44336}
.result-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.history-item{display:flex;gap:.5rem;align-items:center;padding:.4rem;border-bottom:1px solid var(--line);font-size:.85rem}
.history-item .grow{flex:1;min-width:0}.history-item .muted{color:#777}
.status-line{min-height:1.2em;color:#777;font-size:.85rem;margin:.3rem 0}.status-line.error{color:var(--bad)}
@media(max-width:900px){.suite-layout{grid-template-columns:1fr}.suite-left{border-right:0;border-bottom:1px solid var(--line)}}
`;

export const EDITOR_COMMON_SCRIPT = `
${ICON_SCRIPT}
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

let editorDirty = false;
function setEditorDirty(dirty) {
  editorDirty = Boolean(dirty);
  if (window.parent && window.parent !== window) {
    try { window.parent.postMessage({ type: 'http-forge-dirty', dirty: editorDirty }, '*'); } catch (error) { /* ignore */ }
  }
}
function editorHasUnsavedChanges() { return editorDirty; }
if (window.parent === window) {
  window.addEventListener('beforeunload', (event) => {
    if (!editorDirty) return;
    event.preventDefault();
    event.returnValue = '';
  });
}

${MONACO_SCRIPT}

/**
 * Set the content of an editor mounted by mountMonacoEditor(), keeping the
 * hidden textarea (read by save handlers) and the Monaco model in sync.
 */
function setMountedEditorValue(container, value) {
  const text = value === undefined || value === null ? '' : String(value);
  if (container && container.__monacoEditor) {
    container.__suppressMonacoChange = true;
    try { container.__monacoEditor.setValue(text); } finally { container.__suppressMonacoChange = false; }
  }
  const textarea = container ? container.querySelector('textarea') : null;
  if (textarea) textarea.value = text;
}

function hint(box, text) {
  const paragraph = document.createElement('p');
  paragraph.className = 'muted';
  paragraph.textContent = text;
  box.appendChild(paragraph);
}

function panelHeading(box, title, subtitle, icon) {
  const heading = document.createElement('h2');
  heading.className = 'panel-title';
  if (icon) {
    const badge = document.createElement('span');
    badge.className = 'panel-title-icon';
    badge.textContent = icon;
    heading.appendChild(badge);
  }
  const label = document.createElement('span');
  label.textContent = title;
  heading.appendChild(label);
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
  remove.addEventListener('click', () => {
    row.remove();
    setEditorDirty(true);
  });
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
    setEditorDirty(true);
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
  typeLabel.textContent = 'Type:';
  const typeSelect = document.createElement('select');
  typeSelect.id = prefix + '-auth-type';
  for (const value of ['inherit', 'apikey', 'basic', 'bearer', 'oauth2', 'none']) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = {
      inherit: 'Inherit from Environment',
      apikey: 'API Key',
      basic: 'Basic Auth',
      bearer: 'Bearer Token',
      oauth2: 'OAuth 2.0',
      none: 'No Auth',
    }[value];
    typeSelect.appendChild(option);
  }
  typeSelect.value = current.type || 'inherit';
  typeRow.append(typeLabel, typeSelect); box.appendChild(typeRow);

  const fields = document.createElement('div'); fields.id = prefix + '-auth-fields'; box.appendChild(fields);

  function buildBearerSection() {
    const section = document.createElement('div');
    section.id = prefix + '-auth-bearer-section';
    section.className = 'auth-section';
    const row = document.createElement('label');
    row.className = 'setting-row';
    const label = document.createElement('span');
    label.textContent = 'Token:';
    const input = document.createElement('input');
    input.id = prefix + '-auth-bearer';
    input.type = 'text';
    input.placeholder = 'Enter token or use {{variable}}';
    input.value = current.bearerToken || '';
    row.append(label, input);
    section.appendChild(row);
    return section;
  }

  function buildBasicSection() {
    const section = document.createElement('div');
    section.id = prefix + '-auth-basic-section';
    section.className = 'auth-section';
    const userRow = document.createElement('label');
    userRow.className = 'setting-row';
    const userLabel = document.createElement('span');
    userLabel.textContent = 'Username:';
    const userInput = document.createElement('input');
    userInput.id = prefix + '-auth-basic-user';
    userInput.type = 'text';
    userInput.placeholder = 'Enter username or use {{variable}}';
    userInput.value = current.basicAuth?.username || '';
    userRow.append(userLabel, userInput);
    section.appendChild(userRow);
    const passRow = document.createElement('label');
    passRow.className = 'setting-row';
    const passLabel = document.createElement('span');
    passLabel.textContent = 'Password:';
    const passInput = document.createElement('input');
    passInput.id = prefix + '-auth-basic-pass';
    passInput.type = 'password';
    passInput.placeholder = 'Enter password or use {{variable}}';
    passInput.value = current.basicAuth?.password || '';
    passRow.append(passLabel, passInput);
    section.appendChild(passRow);
    return section;
  }

  function buildApiKeySection() {
    const section = document.createElement('div');
    section.id = prefix + '-auth-apikey-section';
    section.className = 'auth-section';
    const keyRow = document.createElement('label');
    keyRow.className = 'setting-row';
    const keyLabel = document.createElement('span');
    keyLabel.textContent = 'Key Name:';
    const keyInput = document.createElement('input');
    keyInput.id = prefix + '-auth-apikey-key';
    keyInput.type = 'text';
    keyInput.placeholder = 'Header or query key name, e.g. X-API-Key';
    keyInput.value = current.apikey?.key || '';
    keyRow.append(keyLabel, keyInput);
    section.appendChild(keyRow);
    const valueRow = document.createElement('label');
    valueRow.className = 'setting-row';
    const valueLabel = document.createElement('span');
    valueLabel.textContent = 'Key Value:';
    const valueInput = document.createElement('input');
    valueInput.id = prefix + '-auth-apikey-value';
    valueInput.type = 'text';
    valueInput.placeholder = 'Enter API key or use {{variable}}';
    valueInput.value = current.apikey?.value || '';
    valueRow.append(valueLabel, valueInput);
    section.appendChild(valueRow);
    const inRow = document.createElement('label');
    inRow.className = 'setting-row';
    const inLabel = document.createElement('span');
    inLabel.textContent = 'Add to:';
    const inSelect = document.createElement('select');
    inSelect.id = prefix + '-auth-apikey-in';
    inSelect.appendChild(new Option('Header', 'header'));
    inSelect.appendChild(new Option('Query Param', 'query'));
    inSelect.value = current.apikey?.in || 'header';
    inRow.append(inLabel, inSelect);
    section.appendChild(inRow);
    return section;
  }

  function buildOAuth2Section() {
    const section = document.createElement('div');
    section.id = prefix + '-auth-oauth2-section';
    section.className = 'auth-section';
    const oauth2Form = document.createElement('div');
    oauth2Form.className = 'oauth2-form';

    const grantTypeRow = document.createElement('label');
    grantTypeRow.className = 'setting-row';
    const grantTypeLabel = document.createElement('span');
    grantTypeLabel.textContent = 'Grant Type:';
    const grantTypeSelect = document.createElement('select');
    grantTypeSelect.id = prefix + '-auth-oauth2-grant-type';
    for (const [value, label] of [
      ['authorization_code', 'Authorization Code (PKCE)'],
      ['client_credentials', 'Client Credentials'],
      ['password', 'Password'],
      ['implicit', 'Implicit (Legacy)'],
    ]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      grantTypeSelect.appendChild(option);
    }
    grantTypeSelect.value = (current.oauth2 && current.oauth2.grantType) || 'authorization_code';
    grantTypeRow.append(grantTypeLabel, grantTypeSelect);
    oauth2Form.appendChild(grantTypeRow);

    const authcodeFields = document.createElement('div');
    authcodeFields.id = prefix + '-auth-oauth2-authcode-fields';
    authcodeFields.className = 'oauth2-basic-fields';
    const authUrlRow = document.createElement('label');
    authUrlRow.className = 'field-pair';
    const authUrlLabel = document.createElement('span');
    authUrlLabel.textContent = 'Auth URL:';
    const authUrlInput = document.createElement('input');
    authUrlInput.id = prefix + '-auth-oauth2-auth-url';
    authUrlInput.type = 'text';
    authUrlInput.placeholder = 'https://auth.example.com/authorize';
    authUrlInput.value = (current.oauth2 && current.oauth2.authUrl) || '';
    authUrlRow.append(authUrlLabel, authUrlInput);
    authcodeFields.appendChild(authUrlRow);
    const callbackRow = document.createElement('label');
    callbackRow.className = 'field-pair';
    const callbackLabel = document.createElement('span');
    callbackLabel.textContent = 'Callback URL:';
    const callbackInput = document.createElement('input');
    callbackInput.id = prefix + '-auth-oauth2-callback-url';
    callbackInput.type = 'text';
    callbackInput.placeholder = 'Auto (VS Code URI handler)';
    callbackInput.value = (current.oauth2 && current.oauth2.callbackUrl) || '';
    callbackInput.disabled = true;
    callbackRow.append(callbackLabel, callbackInput);
    authcodeFields.appendChild(callbackRow);
    const pkceRow = document.createElement('div');
    pkceRow.className = 'oauth2-toggle';
    const pkceCheckbox = document.createElement('input');
    pkceCheckbox.id = prefix + '-auth-oauth2-pkce';
    pkceCheckbox.type = 'checkbox';
    pkceCheckbox.checked = (current.oauth2 && current.oauth2.usePkce) !== false;
    const pkceLabel = document.createElement('label');
    pkceLabel.htmlFor = pkceCheckbox.id;
    pkceLabel.textContent = 'Use PKCE (recommended)';
    pkceRow.append(pkceCheckbox, pkceLabel);
    authcodeFields.appendChild(pkceRow);
    oauth2Form.appendChild(authcodeFields);

    const commonFields = document.createElement('div');
    commonFields.className = 'oauth2-basic-fields';
    const tokenUrlRow = document.createElement('label');
    tokenUrlRow.className = 'field-pair';
    const tokenUrlLabel = document.createElement('span');
    tokenUrlLabel.textContent = 'Token URL:';
    const tokenUrlInput = document.createElement('input');
    tokenUrlInput.id = prefix + '-auth-oauth2-token-url';
    tokenUrlInput.type = 'text';
    tokenUrlInput.placeholder = 'https://auth.example.com/token';
    tokenUrlInput.value = (current.oauth2 && current.oauth2.tokenUrl) || '';
    tokenUrlRow.append(tokenUrlLabel, tokenUrlInput);
    commonFields.appendChild(tokenUrlRow);
    const clientIdRow = document.createElement('label');
    clientIdRow.className = 'field-pair';
    const clientIdLabel = document.createElement('span');
    clientIdLabel.textContent = 'Client ID:';
    const clientIdInput = document.createElement('input');
    clientIdInput.id = prefix + '-auth-oauth2-client-id';
    clientIdInput.type = 'text';
    clientIdInput.placeholder = '{{clientId}}';
    clientIdInput.value = (current.oauth2 && current.oauth2.clientId) || '';
    clientIdRow.append(clientIdLabel, clientIdInput);
    commonFields.appendChild(clientIdRow);
    const clientSecretRow = document.createElement('label');
    clientSecretRow.className = 'field-pair';
    const clientSecretLabel = document.createElement('span');
    clientSecretLabel.textContent = 'Client Secret:';
    const clientSecretInput = document.createElement('input');
    clientSecretInput.id = prefix + '-auth-oauth2-client-secret';
    clientSecretInput.type = 'password';
    clientSecretInput.placeholder = '{{clientSecret}}';
    clientSecretInput.value = (current.oauth2 && current.oauth2.clientSecret) || '';
    clientSecretRow.append(clientSecretLabel, clientSecretInput);
    commonFields.appendChild(clientSecretRow);
    const scopeRow = document.createElement('label');
    scopeRow.className = 'field-pair';
    const scopeLabel = document.createElement('span');
    scopeLabel.textContent = 'Scope:';
    const scopeInput = document.createElement('input');
    scopeInput.id = prefix + '-auth-oauth2-scope';
    scopeInput.type = 'text';
    scopeInput.placeholder = 'openid profile email';
    scopeInput.value = (current.oauth2 && current.oauth2.scope) || '';
    scopeRow.append(scopeLabel, scopeInput);
    commonFields.appendChild(scopeRow);
    oauth2Form.appendChild(commonFields);

    const passwordFields = document.createElement('div');
    passwordFields.id = prefix + '-auth-oauth2-password-fields';
    passwordFields.className = 'oauth2-basic-fields';
    const usernameRow = document.createElement('label');
    usernameRow.className = 'field-pair';
    const usernameLabel = document.createElement('span');
    usernameLabel.textContent = 'Username:';
    const usernameInput = document.createElement('input');
    usernameInput.id = prefix + '-auth-oauth2-username';
    usernameInput.type = 'text';
    usernameInput.placeholder = '{{username}}';
    usernameInput.value = (current.oauth2 && current.oauth2.username) || '';
    usernameRow.append(usernameLabel, usernameInput);
    passwordFields.appendChild(usernameRow);
    const passRow = document.createElement('label');
    passRow.className = 'field-pair';
    const passLabel = document.createElement('span');
    passLabel.textContent = 'Password:';
    const passInput = document.createElement('input');
    passInput.id = prefix + '-auth-oauth2-password';
    passInput.type = 'password';
    passInput.placeholder = '{{password}}';
    passInput.value = (current.oauth2 && current.oauth2.password) || '';
    passRow.append(passLabel, passInput);
    passwordFields.appendChild(passRow);
    oauth2Form.appendChild(passwordFields);

    const advancedDetails = document.createElement('details');
    advancedDetails.className = 'oauth2-advanced';
    const advancedSummary = document.createElement('summary');
    advancedSummary.textContent = 'Advanced Options';
    advancedDetails.appendChild(advancedSummary);
    const advancedFields = document.createElement('div');
    advancedFields.className = 'oauth2-advanced-fields';
    const audienceRow = document.createElement('label');
    audienceRow.className = 'field-pair';
    const audienceLabel = document.createElement('span');
    audienceLabel.textContent = 'Audience:';
    const audienceInput = document.createElement('input');
    audienceInput.id = prefix + '-auth-oauth2-audience';
    audienceInput.type = 'text';
    audienceInput.placeholder = 'https://api.example.com';
    audienceInput.value = (current.oauth2 && current.oauth2.audience) || '';
    audienceRow.append(audienceLabel, audienceInput);
    advancedFields.appendChild(audienceRow);
    const tokenPrefixRow = document.createElement('label');
    tokenPrefixRow.className = 'field-pair';
    const tokenPrefixLabel = document.createElement('span');
    tokenPrefixLabel.textContent = 'Token Prefix:';
    const tokenPrefixInput = document.createElement('input');
    tokenPrefixInput.id = prefix + '-auth-oauth2-token-prefix';
    tokenPrefixInput.type = 'text';
    tokenPrefixInput.placeholder = 'Bearer';
    tokenPrefixInput.value = (current.oauth2 && current.oauth2.tokenPrefix) || '';
    tokenPrefixRow.append(tokenPrefixLabel, tokenPrefixInput);
    advancedFields.appendChild(tokenPrefixRow);
    const tokenFieldRow = document.createElement('label');
    tokenFieldRow.className = 'field-pair';
    const tokenFieldLabel = document.createElement('span');
    tokenFieldLabel.textContent = 'Token Field:';
    const tokenFieldInput = document.createElement('input');
    tokenFieldInput.id = prefix + '-auth-oauth2-token-field';
    tokenFieldInput.type = 'text';
    tokenFieldInput.placeholder = 'access_token';
    tokenFieldInput.value = (current.oauth2 && current.oauth2.tokenField) || '';
    tokenFieldRow.append(tokenFieldLabel, tokenFieldInput);
    advancedFields.appendChild(tokenFieldRow);
    const clientAuthRow = document.createElement('label');
    clientAuthRow.className = 'field-pair';
    const clientAuthLabel = document.createElement('span');
    clientAuthLabel.textContent = 'Client Auth:';
    const clientAuthSelect = document.createElement('select');
    clientAuthSelect.id = prefix + '-auth-oauth2-client-auth';
    clientAuthSelect.appendChild(new Option('Send in body', 'body'));
    clientAuthSelect.appendChild(new Option('Send as Basic Auth header', 'header'));
    clientAuthSelect.value = (current.oauth2 && current.oauth2.clientAuthentication) || 'body';
    clientAuthRow.append(clientAuthLabel, clientAuthSelect);
    advancedFields.appendChild(clientAuthRow);
    advancedDetails.appendChild(advancedFields);
    oauth2Form.appendChild(advancedDetails);

    const tokenStatus = document.createElement('div');
    tokenStatus.className = 'oauth2-token-status';
    const getTokenBtn = document.createElement('button');
    getTokenBtn.id = prefix + '-auth-oauth2-get-token';
    getTokenBtn.className = 'oauth2-btn oauth2-btn-primary';
    getTokenBtn.textContent = 'Get New Token';
    const refreshTokenBtn = document.createElement('button');
    refreshTokenBtn.id = prefix + '-auth-oauth2-refresh-token';
    refreshTokenBtn.className = 'oauth2-btn oauth2-btn-secondary hidden';
    refreshTokenBtn.textContent = 'Refresh';
    const clearTokenBtn = document.createElement('button');
    clearTokenBtn.id = prefix + '-auth-oauth2-clear-token';
    clearTokenBtn.className = 'oauth2-btn oauth2-btn-secondary hidden';
    clearTokenBtn.textContent = 'Clear';
    const tokenInfo = document.createElement('div');
    tokenInfo.id = prefix + '-auth-oauth2-token-info';
    tokenInfo.className = 'hidden';
    const tokenLabel = document.createElement('span');
    tokenLabel.className = 'oauth2-token-label';
    tokenLabel.textContent = 'Token:';
    const tokenPreview = document.createElement('code');
    tokenPreview.id = prefix + '-auth-oauth2-token-preview';
    tokenPreview.className = 'oauth2-token-preview';
    const tokenExpires = document.createElement('span');
    tokenExpires.id = prefix + '-auth-oauth2-token-expires';
    tokenExpires.className = 'oauth2-token-expires';
    tokenInfo.append(tokenLabel, tokenPreview, tokenExpires);
    const tokenError = document.createElement('div');
    tokenError.id = prefix + '-auth-oauth2-token-error';
    tokenError.className = 'oauth2-token-error hidden';
    tokenStatus.append(getTokenBtn, refreshTokenBtn, clearTokenBtn, tokenInfo, tokenError);
    oauth2Form.appendChild(tokenStatus);
    section.appendChild(oauth2Form);

    function switchGrantType() {
      const grantType = grantTypeSelect.value;
      const showAuthCode = grantType === 'authorization_code' || grantType === 'implicit';
      const showPassword = grantType === 'password';
      const showTokenUrl = grantType !== 'implicit';
      authcodeFields.classList.toggle('hidden', !showAuthCode);
      const pkceWrap = pkceCheckbox.closest('.oauth2-toggle');
      if (pkceWrap) pkceWrap.classList.toggle('hidden', grantType !== 'authorization_code');
      passwordFields.classList.toggle('hidden', !showPassword);
      tokenUrlInput.classList.toggle('hidden', !showTokenUrl);
      const tokenUrlWrapped = tokenUrlInput.closest('.field-pair');
      if (tokenUrlWrapped) tokenUrlWrapped.classList.toggle('hidden', !showTokenUrl);
    }
    grantTypeSelect.addEventListener('change', switchGrantType);
    switchGrantType();

    return section;
  }

  function renderFields() {
    fields.innerHTML = '';
    const type = typeSelect.value;
    if (type === 'bearer') fields.appendChild(buildBearerSection());
    else if (type === 'basic') fields.appendChild(buildBasicSection());
    else if (type === 'apikey') fields.appendChild(buildApiKeySection());
    else if (type === 'oauth2') fields.appendChild(buildOAuth2Section());
  }
  typeSelect.addEventListener('change', renderFields);
  renderFields();
}

function collectAuth(prefix, existing) {
  const type = $(prefix + '-auth-type')?.value;
  if (!type) return undefined;
  const auth = { type };
  if (type === 'bearer') {
    auth.bearerToken = $(prefix + '-auth-bearer')?.value || '';
  } else if (type === 'basic') {
    auth.basicAuth = {
      username: $(prefix + '-auth-basic-user')?.value || '',
      password: $(prefix + '-auth-basic-pass')?.value || '',
    };
  } else if (type === 'apikey') {
    auth.apikey = {
      key: $(prefix + '-auth-apikey-key')?.value || '',
      value: $(prefix + '-auth-apikey-value')?.value || '',
      in: $(prefix + '-auth-apikey-in')?.value === 'query' ? 'query' : 'header',
    };
  } else if (type === 'oauth2') {
    const grantType = $(prefix + '-auth-oauth2-grant-type')?.value || 'authorization_code';
    const oauth2 = {};
    if (grantType === 'authorization_code' || grantType === 'implicit') {
      oauth2.authUrl = $(prefix + '-auth-oauth2-auth-url')?.value || '';
      oauth2.usePkce = $(prefix + '-auth-oauth2-pkce')?.checked !== false;
    }
    oauth2.tokenUrl = $(prefix + '-auth-oauth2-token-url')?.value || '';
    oauth2.clientId = $(prefix + '-auth-oauth2-client-id')?.value || '';
    oauth2.clientSecret = $(prefix + '-auth-oauth2-client-secret')?.value || '';
    oauth2.scope = $(prefix + '-auth-oauth2-scope')?.value || '';
    oauth2.clientAuthentication = $(prefix + '-auth-oauth2-client-auth')?.value || 'body';
    if (grantType === 'password') {
      oauth2.username = $(prefix + '-auth-oauth2-username')?.value || '';
      oauth2.password = $(prefix + '-auth-oauth2-password')?.value || '';
    }
    const audience = $(prefix + '-auth-oauth2-audience')?.value;
    if (audience) oauth2.audience = audience;
    const tokenPrefix = $(prefix + '-auth-oauth2-token-prefix')?.value;
    if (tokenPrefix) oauth2.tokenPrefix = tokenPrefix;
    const tokenField = $(prefix + '-auth-oauth2-token-field')?.value;
    if (tokenField) oauth2.tokenField = tokenField;
    oauth2.grantType = grantType;
    auth.oauth2 = oauth2;
  }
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
  preBtn.innerHTML = '<span class="script-tab-label">Pre-request</span>';
  const postBtn = document.createElement('button');
  postBtn.className = 'script-tab-vertical';
  postBtn.innerHTML = '<span class="script-tab-label">Post-response</span>';
  tabs.append(preBtn, postBtn);

  const panels = document.createElement('div');
  panels.className = 'script-panels';

  const prePanel = document.createElement('div');
  prePanel.className = 'script-tab-panel active';
  const pre = mountMonacoEditor(prePanel, prefix + '-pre-script', (scripts && scripts.preRequest) || '', 'javascript', (textarea) => attachCompletion(textarea, scriptCompletionProvider));

  const postPanel = document.createElement('div');
  postPanel.className = 'script-tab-panel';
  const post = mountMonacoEditor(postPanel, prefix + '-post-script', (scripts && scripts.postResponse) || '', 'javascript', (textarea) => attachCompletion(textarea, scriptCompletionProvider));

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
    api('/api/environments/' + encodeURIComponent(requestedEnv) + '/select', { method: 'POST' })
      .then(() => refreshHttpForgeCompletionState())
      .catch(() => {});
  } else if (workspace.selectedEnvironment) {
    select.value = workspace.selectedEnvironment;
  }
  if (!select.__forgeEnvironmentChangeWired) {
    select.__forgeEnvironmentChangeWired = true;
    select.addEventListener('change', () => {
      api('/api/environments/' + encodeURIComponent(select.value) + '/select', { method: 'POST' })
        .then(() => refreshHttpForgeCompletionState())
        .catch(() => {});
    });
  }
}

initEnvironmentSelect().catch((error) => showStatus(String(error), true));

// Resolved environment/collection/global/session scopes power template
// completion and hover on every editor page, matching the extension state.
refreshHttpForgeCompletionState().catch(() => {});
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
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <style>${RUNNER_STYLES}${EDITOR_STYLES}${EXTENSION_THEME_STYLES}</style>
</head>
<body>
  <header class="editor-header">
    <div><span class="editor-brand">${brandSvg(18, 'editor-brand')}<strong>HTTP Forge</strong></span> &nbsp; <a href="/runner.html">← Workspace</a> &nbsp; <strong>${escapeHtml(options.title)}</strong>${options.subtitle ? ` <span class="muted">${escapeHtml(options.subtitle)}</span>` : ''}</div>
    <label class="env">Environment <select id="environment"></select></label>
  </header>
  <main class="editor-page">
    <div id="status" class="status-line"></div>
    ${options.body}
  </main>
  <div id="completion-popup" class="completion-popup" hidden></div>
  <script>${COMPLETION_SCRIPT}</script>
  <script>${EDITOR_COMMON_SCRIPT}</script>
  <script>${options.script}</script>
</body>
</html>`;
}
