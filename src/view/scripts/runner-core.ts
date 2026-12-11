export const RUNNER_CORE_SCRIPT = `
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
                { label: 'pm.collectionVariables', kind: window.monaco.languages.CompletionItemKind.Property, insertText: 'pm.collectionVariables', range },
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
  // Show textarea immediately so the page stays responsive; swap to Monaco when ready.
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
    if (typeof attachCompletionFn === 'function') {
      // disable legacy completion once Monaco is active
    }
    return true;
  };
  if (window.__monacoReady) init();
  else {
    ensureMonacoLoader();
    document.addEventListener('monaco-ready', () => init(), { once: true });
  }
  return textarea;
}

const state = {
  workspace: null,
  tree: null,
  collectionId: null,
  requests: [],
  selectedId: null,
  suiteRequest: null,
  selectedNode: null,
  selectedSuiteId: null,
  selectedSuiteIds: [],
  selectedEnvironment: null,
  expanded: new Set(),
  tabs: [],
  activeTab: null,
  tabSeq: 0,
  mode: 'request',
  detail: null,
  collectionDetail: null,
  suiteDetail: null,
  environmentDetail: null,
  globalDetail: null,
  folderNode: null,
  tab: 'params',
  responseTab: 'body',
  response: null,
  liveRunId: null,
  liveLogIndex: 0,
  liveTimer: null,
};
const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
let variableKeys = [];
const PM_API = [
  { label: 'pm.test', insertText: "pm.test('name', () => {\\n  \\n});", detail: 'assertion block' },
  { label: 'pm.expect', insertText: 'pm.expect(', detail: 'assertion expression' },
  { label: 'pm.response', insertText: 'pm.response', detail: 'response object' },
  { label: 'pm.response.to.have.status', insertText: 'pm.response.to.have.status(200)', detail: 'status assertion' },
  { label: 'pm.response.json()', insertText: 'pm.response.json()', detail: 'parsed response body' },
  { label: 'pm.response.text()', insertText: 'pm.response.text()', detail: 'raw response body' },
  { label: 'pm.response.headers.get', insertText: "pm.response.headers.get('Content-Type')", detail: 'response header' },
  { label: 'pm.environment.get', insertText: "pm.environment.get('name')", detail: 'environment value' },
  { label: 'pm.environment.set', insertText: "pm.environment.set('name', value)", detail: 'set environment value' },
  { label: 'pm.variables.get', insertText: "pm.variables.get('name')", detail: 'local variable' },
  { label: 'pm.variables.set', insertText: "pm.variables.set('name', value)", detail: 'set local variable' },
  { label: 'pm.collectionVariables.get', insertText: "pm.collectionVariables.get('name')", detail: 'collection variable' },
  { label: 'pm.globals.get', insertText: "pm.globals.get('name')", detail: 'global variable' },
  { label: 'pm.request', insertText: 'pm.request', detail: 'request object' },
  { label: 'pm.sendRequest', insertText: "pm.sendRequest({ url: '', method: 'GET' }, (error, response) => {\\n  \\n});", detail: 'send an auxiliary request' },
  { label: 'pm.execution.setNextRequest', insertText: "pm.execution.setNextRequest('request name')", detail: 'flow control' },
  { label: 'console.log', insertText: 'console.log()', detail: 'log' },
  { label: 'JSON.parse', insertText: 'JSON.parse()', detail: 'parse JSON' },
  { label: 'JSON.stringify', insertText: 'JSON.stringify()', detail: 'stringify JSON' },
  { label: 'Object.keys', insertText: 'Object.keys()', detail: 'object keys' },
  { label: 'Array.isArray', insertText: 'Array.isArray()', detail: 'array check' },
  { label: 'require', insertText: "require('')", detail: 'load a module' },
];

async function api(url, options) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({ error: response.statusText }));
  if (!response.ok) throw new Error(data.error || response.statusText);
  return data;
}

function badge(text, kind) { return '<span class="badge ' + kind + '">' + esc(text) + '</span>'; }

function renderList() {
  const query = $('search').value.trim().toLowerCase();
  const list = $('request-list');
  list.innerHTML = '';
  for (const request of state.requests) {
    if (query && !(request.name + ' ' + request.url + ' ' + request.method).toLowerCase().includes(query)) continue;
    const item = document.createElement('li');
    item.className = request.id === state.selectedId ? 'active' : '';
    item.innerHTML = '<span class="method">' + esc(request.method) + '</span> <span class="name">' + esc(request.name) + '</span>' +
      '<div class="path">' + esc(request.url) + '</div>';
    item.addEventListener('click', () => selectRequest(request.id));
    list.appendChild(item);
  }
  if (!list.children.length) list.innerHTML = '<li class="muted">No matching requests</li>';
}

function kvRow(container, key, value, lists) {
  const row = document.createElement('div');
  row.className = 'kv-row';
  const keyInput = document.createElement('input');
  keyInput.className = 'kv-key';
  keyInput.placeholder = 'name';
  keyInput.value = key || '';
  if (lists && lists.keyList) keyInput.setAttribute('list', lists.keyList);
  if (lists && lists.keyProvider) attachCompletion(keyInput, lists.keyProvider);
  const valueInput = document.createElement('input');
  valueInput.className = 'kv-value';
  valueInput.placeholder = 'value';
  valueInput.value = value || '';
  if (lists && lists.valueList) valueInput.setAttribute('list', lists.valueList);
  if (lists && lists.valueProvider) attachCompletion(valueInput, lists.valueProvider);
  const remove = document.createElement('button');
  remove.textContent = '×';
  remove.className = 'secondary';
  remove.title = 'Remove';
  remove.addEventListener('click', () => row.remove());
  row.append(keyInput, valueInput, remove);
  container.appendChild(row);
  return row;
}

function kvEditor(container, rows, lists) {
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

function hint(box, text) {
  const paragraph = document.createElement('p');
  paragraph.className = 'muted';
  paragraph.textContent = text;
  box.appendChild(paragraph);
}

function settingRow(box, key, label, type, value, hintText) {
  const row = document.createElement('label');
  row.className = 'setting-row';
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.id = 'setting-' + key;
  input.type = type;
  if (type === 'checkbox') input.checked = value === true;
  else input.value = value === undefined || value === null ? '' : String(value);
  row.append(name, input);
  if (hintText) {
    const hintTextNode = document.createElement('span');
    hintTextNode.className = 'hint';
    hintTextNode.textContent = hintText;
    row.appendChild(hintTextNode);
  }
  box.appendChild(row);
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

function collectKv(container) {
  const out = {};
  container.querySelectorAll('.kv-row').forEach((row) => {
    const key = row.querySelector('.kv-key').value.trim();
    const value = row.querySelector('.kv-value').value;
    if (key) out[key] = value;
  });
  return out;
}

function collectKvEntries(container) {
  const out = [];
  container.querySelectorAll('.kv-row').forEach((row) => {
    const key = row.querySelector('.kv-key').value.trim();
    if (!key) return;
    out.push({ key, value: row.querySelector('.kv-value').value, enabled: true });
  });
  return out;
}

function parseJsonSafe(text) {
  try { return JSON.parse(text); } catch (error) { return undefined; }
}

function collectJsonKeys(value, out) {
  out = out || new Set();
  if (Array.isArray(value)) value.forEach((entry) => collectJsonKeys(entry, out));
  else if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      out.add(key);
      collectJsonKeys(value[key], out);
    }
  }
  return out;
}

function nodeMatches(node, query) {
  if (!query) return true;
  if (String(node.name || '').toLowerCase().includes(query)) return true;
  return Array.isArray(node.children) && node.children.some((child) => nodeMatches(child, query));
}

function treeRow(label, options) {
  const row = document.createElement('div');
  row.className = 'tree-row' + (options.selected ? ' selected' : '');
  row.style.paddingLeft = ((options.level || 0) * 12) + 'px';
  const twisty = document.createElement('span');
  twisty.className = 'tree-twisty';
  twisty.textContent = options.hasChildren ? (options.expanded ? '▾' : '▸') : '';
  if (options.hasChildren) {
    twisty.addEventListener('click', (event) => {
      event.stopPropagation();
      options.onToggle();
    });
  }
  const icon = document.createElement('span');
  icon.textContent = options.icon || '';
  const text = document.createElement('span');
  text.className = 'tree-label';
  text.textContent = label;
  row.append(twisty, icon, text);
  if (options.badge) {
    const badge = document.createElement('span');
    badge.className = 'tree-badge';
    badge.textContent = options.badge;
    row.appendChild(badge);
  }
  row.addEventListener('click', options.onClick);
  if (options.onContextMenu) {
    row.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      event.stopPropagation();
      options.onContextMenu(event);
    });
  }
  return row;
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
`;
