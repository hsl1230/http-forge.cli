/**
 * Shared shell and browser helpers for the standalone QA editor pages.
 *
 * Each editor page owns its own view/script; this module only provides the
 * common chrome, styles, and small DOM/API helpers so editors do not duplicate
 * each other.
 */

import { EXTENSION_THEME_STYLES } from './extension-theme';
import { escapeHtml } from './html-utils';
import { RUNNER_STYLES } from './runner-styles';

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
.suite-layout{display:grid;grid-template-columns:minmax(300px,440px) minmax(0,1fr);min-height:72vh;border:1px solid var(--line);border-radius:.5rem;overflow:hidden}
.suite-left{border-right:1px solid var(--line);padding:.8rem;display:flex;flex-direction:column;min-width:0}
.suite-right{padding:.8rem;min-width:0;overflow:auto}
.flow-node{border:1px solid var(--line);border-radius:.4rem;padding:.45rem .55rem;margin-bottom:.35rem;background:var(--bg)}
.flow-title{display:flex;gap:.4rem;align-items:center}.flow-title .method{font-size:.72rem}
.flow-title .twisty{width:1rem;text-align:center;color:#777;cursor:pointer;flex:0 0 auto;user-select:none}
.flow-actions{margin-left:auto;display:flex;gap:.2rem}.flow-actions button{padding:.1rem .3rem;font-size:.75rem}
.flow-children{margin-left:14px;border-left:1px dashed var(--line);padding-left:8px}
.node-type-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.4rem}
.modal-backdrop{position:fixed;inset:0;background:#0006;display:flex;align-items:center;justify-content:center;z-index:50}
.modal-card{background:Canvas;color:inherit;border:1px solid var(--line);border-radius:.5rem;padding:1rem;max-width:780px;width:calc(100vw - 2rem);max-height:86vh;overflow:auto;box-shadow:0 12px 40px #0005}
.config-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.6rem}
.config-item{display:flex;flex-direction:column;gap:.2rem}.config-item label{font-size:.8rem;color:#777}
.summary-cards{display:flex;gap:.5rem;flex-wrap:wrap;margin:.6rem 0}.summary-card{border:1px solid var(--line);border-radius:.4rem;padding:.4rem .7rem;min-width:80px}
.summary-card .value{font-size:1.2rem;font-weight:700}.summary-card .label{font-size:.75rem;color:#777}
.results-list{display:flex;flex-direction:column;gap:.15rem}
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

function kvRow(container, key, value) {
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
  const remove = document.createElement('button');
  remove.textContent = '×';
  remove.className = 'secondary';
  remove.addEventListener('click', () => row.remove());
  row.append(keyInput, valueInput, remove);
  container.appendChild(row);
}

function kvEditor(container, rows) {
  container.innerHTML = '';
  if (!rows || !rows.length) kvRow(container, '', '');
  for (const row of rows || []) kvRow(container, row.key, row.value);
  const add = document.createElement('button');
  add.textContent = '+ Add';
  add.className = 'secondary';
  add.addEventListener('click', () => kvRow(container, '', ''));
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
  const preLabel = document.createElement('div'); preLabel.className = 'script-label'; preLabel.textContent = 'Pre-request script';
  const pre = document.createElement('textarea'); pre.id = prefix + '-pre-script'; pre.value = (scripts && scripts.preRequest) || '';
  const postLabel = document.createElement('div'); postLabel.className = 'script-label'; postLabel.textContent = 'Post-response script';
  const post = document.createElement('textarea'); post.id = prefix + '-post-script'; post.value = (scripts && scripts.postResponse) || '';
  box.append(preLabel, pre, postLabel, post);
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
  if (workspace.selectedEnvironment) select.value = workspace.selectedEnvironment;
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
  <script>${EDITOR_COMMON_SCRIPT}</script>
  <script>${options.script}</script>
</body>
</html>`;
}
