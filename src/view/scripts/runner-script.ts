export const RUNNER_SCRIPT = `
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
}

function kvEditor(container, rows, lists) {
  container.innerHTML = '';
  if (!rows || !rows.length) kvRow(container, '', '', lists);
  for (const row of rows || []) kvRow(container, row.key, row.value, lists);
  const add = document.createElement('button');
  add.textContent = '+ Add';
  add.className = 'secondary';
  add.addEventListener('click', () => kvRow(container, '', '', lists));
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

function jsonKeyContext(text, pos) {
  const before = text.slice(0, pos);
  const quote = before.lastIndexOf('"');
  if (quote === -1) return null;
  const quoteCount = before.split('"').length - 1;
  if (quoteCount % 2 === 0) return null;
  const prior = before.slice(0, quote).trimEnd();
  if (!prior.endsWith('{') && !prior.endsWith(',')) return null;
  return { start: quote + 1, end: pos, token: before.slice(quote + 1) };
}

function variableCompletions(token) {
  const lower = token.toLowerCase();
  return variableKeys
    .filter((key) => key.toLowerCase().startsWith(lower))
    .map((key) => ({ label: key, insertText: key, detail: 'variable' }));
}

function bodyCompletionProvider(detail) {
  const originalKeys = detail.body ? collectJsonKeys(parseJsonSafe(detail.body.content)) : new Set();
  const isGraphql = detail.body && detail.body.type === 'graphql';

  return (text, pos, force) => {
    const context = getCompletionContext(text, pos);
    if (context.kind === 'variable') {
      const items = variableCompletions(context.token);
      return items.length ? { start: context.start, end: context.end, items } : null;
    }

    const keyContext = jsonKeyContext(text, pos);
    if (keyContext) {
      const items = [...originalKeys]
        .filter((key) => key.startsWith(keyContext.token))
        .map((key) => ({ label: key, insertText: key, detail: 'JSON key' }));
      if (items.length) return { start: keyContext.start, end: keyContext.end, items };
    }

    const snippets = [
      { label: '{}', insertText: '{}', detail: 'object' },
      { label: '[]', insertText: '[]', detail: 'array' },
      { label: 'true', insertText: 'true', detail: 'boolean' },
      { label: 'false', insertText: 'false', detail: 'boolean' },
      { label: 'null', insertText: 'null', detail: 'null' },
      { label: '"key": "value"', insertText: '"key": "value"', detail: 'property' },
    ];
    if (isGraphql) {
      snippets.push(
        { label: 'query', insertText: "query Name {\\n  \\n}", detail: 'GraphQL query' },
        { label: 'mutation', insertText: "mutation Name {\\n  \\n}", detail: 'GraphQL mutation' },
        { label: 'subscription', insertText: "subscription Name {\\n  \\n}", detail: 'GraphQL subscription' },
        { label: 'fragment', insertText: 'fragment Name on Type {\\n  \\n}', detail: 'GraphQL fragment' },
        { label: '$variables', insertText: '{"variables": {}}', detail: 'GraphQL variables' },
      );
    }

    const token = context.token.toLowerCase();
    if (!token && !force) return null;
    const items = snippets.filter((item) => item.label.toLowerCase().startsWith(token));
    return items.length ? { start: context.start, end: context.end, items } : null;
  };
}

function scriptCompletionProvider(text, pos, force) {
  const context = getCompletionContext(text, pos);
  if (context.kind === 'variable') {
    const items = variableCompletions(context.token);
    return items.length ? { start: context.start, end: context.end, items } : null;
  }
  if (!context.token && !force) return null;
  const token = context.token.toLowerCase();
  const items = PM_API.filter((item) => {
    const label = item.label.toLowerCase();
    return label.startsWith(token) || label.includes(token);
  });
  return items.length ? { start: context.start, end: context.end, items } : null;
}

function inputCompletionProvider(kind) {
  return (text, pos, force) => {
    const context = getCompletionContext(text, pos);
    if (context.kind === 'variable') {
      const items = variableCompletions(context.token);
      return items.length ? { start: context.start, end: context.end, items } : null;
    }
    if (!context.token && !force) return null;

    let values = [];
    if (kind === 'url') values = ['http://', 'https://', '{{baseUrl}}', '/'];
    else if (kind === 'query-key') values = ['page', 'limit', 'offset', 'sort', 'order', 'filter', 'q', 'search', 'include', 'fields'];
    else if (kind === 'query-value') values = ['true', 'false', '1', '10', '100'];
    else if (kind === 'header-key') values = ['Accept', 'Authorization', 'Cache-Control', 'Content-Type', 'Cookie', 'Origin', 'Referer', 'User-Agent', 'X-Api-Key', 'X-Request-Id', 'If-None-Match', 'Accept-Encoding'];
    else if (kind === 'header-value') values = ['application/json', 'application/xml', 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', 'Bearer ', 'Basic ', 'no-cache', 'gzip'];
    else if (kind === 'variable') values = variableKeys;

    const token = context.token.toLowerCase();
    const items = values
      .filter((value) => value.toLowerCase().startsWith(token))
      .map((value) => ({ label: value, insertText: value, detail: kind }));
    return items.length ? { start: context.start, end: context.end, items } : null;
  };
}

const completionState = { textarea: null, items: [], index: 0, start: 0, end: 0, blurTimer: null };

function hideCompletion() {
  if (completionState.blurTimer) {
    clearTimeout(completionState.blurTimer);
    completionState.blurTimer = null;
  }
  const popup = $('completion-popup');
  if (popup) {
    popup.hidden = true;
    popup.innerHTML = '';
  }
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
    button.innerHTML = '<strong>' + esc(item.label) + '</strong>' +
      (item.detail ? '<span class="detail">' + esc(item.detail) + '</span>' : '');
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
      if (completionState.blurTimer) {
        clearTimeout(completionState.blurTimer);
        completionState.blurTimer = null;
      }
      insertCompletion(item);
    });
    popup.appendChild(button);
  });
  const rect = textarea.getBoundingClientRect();
  popup.style.left = Math.max(8, rect.left + window.scrollX) + 'px';
  popup.style.top = (rect.bottom + 260 > window.innerHeight
    ? Math.max(8, rect.top + window.scrollY - 260)
    : rect.bottom + window.scrollY + 4) + 'px';
  popup.style.width = Math.min(Math.max(260, rect.width * 0.7), 720) + 'px';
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
  if (completionState.blurTimer) {
    clearTimeout(completionState.blurTimer);
    completionState.blurTimer = null;
  }
  const output = provider(textarea.value, textarea.selectionStart, force);
  if (!output || !output.items.length) {
    hideCompletion();
    return;
  }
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
  const onFocus = () => {
    if (completionState.blurTimer) {
      clearTimeout(completionState.blurTimer);
      completionState.blurTimer = null;
    }
    updateCompletion(textarea, provider, true);
  };
  if (textarea.tagName === 'INPUT') {
    textarea.addEventListener('focus', onFocus);
  }
  textarea.addEventListener('focus', () => {
    if (completionState.blurTimer) {
      clearTimeout(completionState.blurTimer);
      completionState.blurTimer = null;
    }
  });
  textarea.addEventListener('blur', () => {
    completionState.blurTimer = setTimeout(() => {
      if (completionState.textarea === textarea && document.activeElement !== textarea) {
        hideCompletion();
      }
    }, 150);
  });
}

function renderRequest() {
  const detail = state.detail;
  if (!detail) return;
  const method = String(detail.method || 'GET').toUpperCase();
  $('method-editor').value = METHODS.includes(method) ? method : 'GET';
  $('url-editor').value = detail.url;
  const authType = detail.auth ? detail.auth.type : undefined;
  $('request-meta').textContent = [
    state.suiteRequest ? 'Suite request' : '',
    detail.folderPath,
    authType && authType !== 'none' && authType !== 'inherit' ? 'auth: ' + authType : '',
  ].filter(Boolean).join(' · ');
  document.querySelectorAll('#request-tabs button').forEach((button) => {
    button.classList.toggle('active', button.dataset.tab === state.tab);
  });

  const editor = $('editor');
  editor.innerHTML = '';
  const pane = (name, build) => {
    const box = document.createElement('div');
    box.className = 'pane';
    box.dataset.pane = name;
    box.style.display = state.tab === name ? 'block' : 'none';
    build(box);
    editor.appendChild(box);
  };

  pane('params', (box) => {
    hint(box, 'Query parameters for this run. Empty names are ignored.');
    const kv = document.createElement('div'); kv.id = 'query-editor'; kv.className = 'kv';
    box.appendChild(kv); kvEditor(kv, detail.query, {
      keyProvider: inputCompletionProvider('query-key'),
      valueProvider: inputCompletionProvider('query-value'),
    });

    const pathTitle = document.createElement('h3');
    pathTitle.textContent = 'Path Variables';
    box.appendChild(pathTitle);
    const pathKv = document.createElement('div'); pathKv.id = 'variables-editor'; pathKv.className = 'kv';
    box.appendChild(pathKv);
    const paramValue = (value) => value && typeof value === 'object' && 'value' in value
      ? String(value.value ?? '')
      : String(value ?? '');
    kvEditor(pathKv, Object.entries(detail.params || {}).map(([key, value]) => ({ key, value: paramValue(value) })), {
      keyProvider: inputCompletionProvider('variable'),
      valueProvider: inputCompletionProvider('variable'),
    });
  });
  pane('headers', (box) => {
    hint(box, 'Override or add request headers for this run. Existing headers are kept unless overridden.');
    const kv = document.createElement('div'); kv.id = 'headers-editor'; kv.className = 'kv';
    box.appendChild(kv); kvEditor(kv, detail.headers, {
      keyProvider: inputCompletionProvider('header-key'),
      valueProvider: inputCompletionProvider('header-value'),
    });
  });
  pane('body', (box) => {
    const label = document.createElement('p');
    label.className = 'muted';
    label.textContent = detail.body
      ? 'Body override (' + detail.body.type + (detail.body.format ? '/' + detail.body.format : '') + '). Edit the content sent for this run.'
      : 'This request has no saved body. You can still send a raw body override.';
    const textarea = document.createElement('textarea');
    textarea.id = 'body-editor';
    textarea.placeholder = detail.body ? '' : 'Optional raw body override…';
    textarea.value = detail.body?.content || '';
    attachCompletion(textarea, bodyCompletionProvider(detail));
    box.append(label, textarea);
  });
  pane('auth', (box) => {
    hint(box, 'Request authorization. Changes are saved with the request.');
    authEditor(box, detail.auth, 'request');
  });

  const scriptsBox = document.createElement('div');
  scriptsBox.className = 'pane';
  scriptsBox.dataset.pane = 'scripts';
  scriptsBox.style.display = state.tab === 'scripts' ? 'block' : 'none';
  scriptsBox.dataset.built = '0';
  const buildScriptsPane = () => {
    if (scriptsBox.dataset.built === '1') return;
    scriptsBox.dataset.built = '1';
    hint(scriptsBox, 'Scripts run through the core pipeline. Completion: type or press Ctrl+Space.');
    const container = document.createElement('div');
    container.className = 'scripts-tabs-container';
    container.style.height = '320px';
    const tabs = document.createElement('div');
    tabs.className = 'script-tabs-vertical';
    const preBtn = document.createElement('button');
    preBtn.className = 'script-tab-vertical active';
    preBtn.innerHTML = '<span class="script-tab-icon">\u2699</span><span class="script-tab-label">Pre-request</span>';
    const postBtn = document.createElement('button');
    postBtn.className = 'script-tab-vertical';
    postBtn.innerHTML = '<span class="script-tab-icon">\u2713</span><span class="script-tab-label">Post-response</span>';
    tabs.append(preBtn, postBtn);
    const panels = document.createElement('div');
    panels.className = 'script-panels';
    const prePanel = document.createElement('div');
    prePanel.className = 'script-tab-panel active';
    const pre = mountMonacoEditor(prePanel, 'pre-script-editor', detail.scripts?.preRequest || '', 'javascript', (ta) => attachCompletion(ta, scriptCompletionProvider));
    const postPanel = document.createElement('div');
    postPanel.className = 'script-tab-panel';
    const post = mountMonacoEditor(postPanel, 'post-script-editor', detail.scripts?.postResponse || '', 'javascript', (ta) => attachCompletion(ta, scriptCompletionProvider));
    panels.append(prePanel, postPanel);
    container.append(tabs, panels);
    scriptsBox.append(container);
    const activate = (which) => {
      preBtn.classList.toggle('active', which === 'pre');
      postBtn.classList.toggle('active', which === 'post');
      prePanel.classList.toggle('active', which === 'pre');
      postPanel.classList.toggle('active', which === 'post');
    };
    preBtn.addEventListener('click', () => activate('pre'));
    postBtn.addEventListener('click', () => activate('post'));
  };
  scriptsBox._buildScriptsPane = buildScriptsPane;
  editor.appendChild(scriptsBox);
  if (state.tab === 'scripts') buildScriptsPane();

  pane('settings', (box) => {
    hint(box, 'Per-run request settings. These merge over the saved request settings.');
    const settings = detail.settings || {};
    settingRow(box, 'timeout', 'Timeout (ms)', 'number', settings.timeout, '0 or empty uses the runtime default.');
    settingRow(box, 'maxRedirects', 'Max redirects', 'number', settings.maxRedirects);
    settingRow(box, 'followRedirects', 'Follow redirects', 'checkbox', settings.followRedirects);
    settingRow(box, 'followOriginalMethod', 'Follow original method', 'checkbox', settings.followOriginalMethod);
    settingRow(box, 'followAuthHeader', 'Follow auth header', 'checkbox', settings.followAuthHeader);
    settingRow(box, 'strictSSL', 'Strict SSL', 'checkbox', settings.strictSSL);
    settingRow(box, 'decompress', 'Decompress response', 'checkbox', settings.decompress);
    settingRow(box, 'includeCookies', 'Include cookies', 'checkbox', settings.includeCookies);
  });
}

function renderResponse() {
  const summary = $('response-summary');
  const box = $('response-content');
  const response = state.response;
  if (!response) { summary.textContent = 'No response yet.'; box.innerHTML = ''; return; }
  if (response.error) {
    summary.innerHTML = badge('error', 'error');
    box.innerHTML = '<pre>' + esc(response.error) + '</pre>';
    return;
  }

  summary.innerHTML = [
    badge(response.status, response.ok ? 'ok' : 'error'),
    '<span class="muted">' + esc(response.duration || '') + '</span>',
    response.allPassed === undefined ? '' : badge(response.allPassed ? 'assertions passed' : 'assertions failed', response.allPassed ? 'ok' : (response.warned ? 'warn' : 'error')),
    response.warned ? badge('warned', 'warn') : '',
  ].filter(Boolean).join(' ');

  document.querySelectorAll('#response-tabs button').forEach((button) => {
    button.classList.toggle('active', button.dataset.tab === state.responseTab);
  });

  if (state.responseTab === 'headers') {
    const headers = response.headers || {};
    box.innerHTML = Object.keys(headers).length
      ? '<table><thead><tr><th>Header</th><th>Value</th></tr></thead><tbody>' +
        Object.entries(headers).map(([key, value]) => '<tr><td><code>' + esc(key) + '</code></td><td>' + esc(value) + '</td></tr>').join('') +
        '</tbody></table>'
      : '<p class="muted">No response headers.</p>';
  } else if (state.responseTab === 'cookies') {
    const cookies = response.cookies || [];
    box.innerHTML = cookies.length
      ? '<table><thead><tr><th>Name</th><th>Value</th><th>Domain</th><th>Path</th></tr></thead><tbody>' +
        cookies.map((cookie) => '<tr><td><code>' + esc(cookie.name) + '</code></td><td>' + esc(cookie.value) + '</td><td>' + esc(cookie.domain || '') + '</td><td>' + esc(cookie.path || '') + '</td></tr>').join('') +
        '</tbody></table>'
      : '<p class="muted">No cookies in the response.</p>';
  } else if (state.responseTab === 'tests') {
    const assertions = response.assertions || [];
    box.innerHTML = assertions.length
      ? '<table><thead><tr><th>Assertion</th><th>Status</th><th>Message</th></tr></thead><tbody>' +
        assertions.map((a) => '<tr><td>' + esc(a.name) + '</td><td>' + badge(a.status || (a.passed ? 'passed' : 'failed'), a.passed ? 'ok' : 'error') + '</td><td>' + esc(a.message || '') + '</td></tr>').join('') +
        '</tbody></table>'
      : '<p class="muted">No assertions were reported.</p>';
  } else if (state.responseTab === 'sent-request') {
    const req = response.executedRequest || {};
    const headers = req.headers || {};
    const body = req.body && req.body.content !== undefined ? req.body.content : req.body;
    const bodyText = typeof body === 'string' ? body : (body ? JSON.stringify(body, null, 2) : '');
    box.innerHTML =
      '<p><strong>' + esc(req.method || '') + ' ' + esc(req.url || '') + '</strong></p>' +
      '<h4>Headers</h4>' +
      (Object.keys(headers).length
        ? '<table><thead><tr><th>Header</th><th>Value</th></tr></thead><tbody>' +
          Object.entries(headers).map(([k, v]) => '<tr><td><code>' + esc(k) + '</code></td><td>' + esc(v) + '</td></tr>').join('') +
          '</tbody></table>'
        : '<p class="muted">No headers.</p>') +
      '<h4>Body</h4>' +
      (bodyText ? '<pre>' + esc(bodyText) + '</pre>' : '<p class="muted">No body.</p>');
  } else if (state.responseTab === 'raw') {
    box.innerHTML = '<pre>' + esc(JSON.stringify(response, null, 2)) + '</pre>';
  } else {
    const body = response.body;
    const text = typeof body === 'string' ? body : JSON.stringify(body, null, 2);
    box.innerHTML = '<pre>' + esc(text === undefined ? '' : text) + '</pre>';
  }
}

async function selectRequest(id) {
  state.suiteRequest = null;
  state.selectedId = id;
  state.detail = await api('/api/request?collectionId=' + encodeURIComponent(state.collectionId) + '&id=' + encodeURIComponent(id));
  state.response = null;
  state.tab = 'params';
  state.responseTab = 'body';
  renderList();
  renderRequest();
  renderResponse();
}

async function openSuiteRequest(suiteId, slug) {
  const detail = await api('/api/suites/' + encodeURIComponent(suiteId) + '/requests/' + encodeURIComponent(slug));
  await loadCollectionForRequest(detail.collectionId);
  state.suiteRequest = { suiteId, slug, name: detail.name };
  state.selectedId = detail.requestId;
  state.detail = detail;
  state.response = null;
  state.tab = 'params';
  state.responseTab = 'body';
  renderList();
  renderRequest();
  renderResponse();
  openEditorTab({
    key: 'suite-request:' + suiteId + ':' + slug,
    title: 'Suite: ' + (detail.name || slug),
    type: 'request',
    requestId: detail.requestId,
    suiteId,
    slug,
  });
}

async function loadCollectionForRequest(collectionId) {
  if (!collectionId || collectionId === state.collectionId) return;
  state.selectedNode = null;
  await loadTree(collectionId);
  await loadRequests({ selectFirst: false });
}

async function openRequestTarget(data) {
  await loadCollectionForRequest(data.collectionId);
  if (data.mode === 'suite' && data.suiteId && data.slug) {
    await openSuiteRequest(data.suiteId, data.slug);
    return;
  }
  if (!data.requestId) return;
  await selectRequest(data.requestId);
  const summary = state.requests.find((request) => request.id === data.requestId);
  openEditorTab({
    key: 'request:' + state.collectionId + ':' + data.requestId,
    title: summary ? summary.method + ' ' + summary.name : (data.name || 'Request'),
    type: 'request',
    requestId: data.requestId,
  });
}

function collectSettings() {
  const out = {};
  const numberValue = (key) => {
    const input = $('setting-' + key);
    if (!input || input.value === '') return undefined;
    const value = Number(input.value);
    return Number.isFinite(value) ? value : undefined;
  };
  const timeout = numberValue('timeout');
  if (timeout !== undefined) out.timeout = timeout;
  const maxRedirects = numberValue('maxRedirects');
  if (maxRedirects !== undefined) out.maxRedirects = maxRedirects;
  for (const key of ['followRedirects', 'followOriginalMethod', 'followAuthHeader', 'strictSSL', 'decompress', 'includeCookies']) {
    const input = $('setting-' + key);
    if (input) out[key] = input.checked;
  }
  return out;
}

async function runSelected() {
  if (!state.selectedId) return;
  const payload = {
    collectionId: state.collectionId,
    requestId: state.selectedId,
    environment: $('environment').value || undefined,
    method: $('method-editor').value,
    url: $('url-editor').value,
    headers: collectKv($('headers-editor') || document.createElement('div')),
    query: collectKv($('query-editor') || document.createElement('div')),
    variables: collectKv($('variables-editor') || document.createElement('div')),
    scripts: {
      preRequest: ($('pre-script-editor') || {}).value || '',
      postResponse: ($('post-script-editor') || {}).value || '',
    },
    settings: collectSettings(),
  };
  const bodyEditor = $('body-editor');
  if (bodyEditor) payload.body = bodyEditor.value;
  const runButton = $('run');
  runButton.disabled = true;
  runButton.textContent = 'Running…';
  try {
    state.response = await api('/api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    state.responseTab = 'body';
    if (Array.isArray(state.response.consoleOutput)) {
      for (const line of state.response.consoleOutput) {
        setRunOutput(line, 'info');
      }
    }
    setRunOutput(
      payload.method + ' ' + payload.url + ' → ' + state.response.status + ' (' + (state.response.responseTime ?? state.response.duration) + 'ms)',
      state.response.ok ? 'info' : 'warn',
    );
  } catch (error) {
    state.response = { error: String(error && error.message ? error.message : error) };
    setRunOutput(state.response.error, 'error');
  } finally {
    runButton.disabled = false;
    runButton.textContent = 'Run request';
    renderResponse();
  }
}

async function showRequestHistory() {
  if (!state.collectionId || !state.selectedId) {
    setRunOutput('Select a request first.', 'warn');
    return;
  }
  const environment = $('environment').value || state.selectedEnvironment;
  const data = await api('/api/history?collectionId=' + encodeURIComponent(state.collectionId) + '&requestId=' + encodeURIComponent(state.selectedId) + '&environment=' + encodeURIComponent(environment));
  const entries = (data && Array.isArray(data.requests)) ? data.requests : [];
  const box = $('history-list');
  box.innerHTML = '';
  if (!entries.length) {
    box.textContent = 'No history for this request.';
    $('history-modal').hidden = false;
    return;
  }
  for (const entry of entries.slice().reverse()) {
    const row = document.createElement('div');
    row.className = 'history-item';
    const label = document.createElement('span');
    label.className = 'grow';
    const time = entry.timestamp ? new Date(entry.timestamp).toLocaleString() : '';
    const status = entry.response ? entry.response.status : '';
    label.textContent = time + ' · ' + status + ' · ' + (entry.environment || '');
    const viewBtn = document.createElement('button');
    viewBtn.className = 'secondary';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', async () => {
      try {
        const full = await api('/api/history/response?collectionId=' + encodeURIComponent(state.collectionId) + '&requestId=' + encodeURIComponent(state.selectedId) + '&entryId=' + encodeURIComponent(entry.id) + '&environment=' + encodeURIComponent(environment));
        state.response = full ? { status: full.status, statusText: full.statusText, headers: full.headers, cookies: full.cookies, body: full.body, duration: full.time, consoleOutput: [] } : state.response;
        state.responseTab = 'body';
        renderResponse();
        $('history-modal').hidden = true;
        setRunOutput('Loaded history entry.', 'info');
      } catch (error) {
        setRunOutput(String(error && error.message ? error.message : error), 'error');
      }
    });
    const replayBtn = document.createElement('button');
    replayBtn.className = 'secondary';
    replayBtn.textContent = 'Replay';
    replayBtn.addEventListener('click', () => {
      const sent = entry.sentRequest;
      if (sent) {
        $('method-editor').value = sent.method || 'GET';
        $('url-editor').value = sent.url || '';
        // headers
        const headersBox = $('headers-editor');
        if (headersBox && sent.headers) {
          headersBox.innerHTML = '';
          for (const [k, v] of Object.entries(sent.headers)) {
            // reuse kvRow via DOM
          }
        }
      }
      $('history-modal').hidden = true;
      showStatus('Replayed from history.');
    });
    row.append(label, viewBtn, replayBtn);
    box.appendChild(row);
  }
  $('history-modal').hidden = false;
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

function hideContextMenu() {
  const menu = $('context-menu');
  if (menu) {
    menu.hidden = true;
    menu.innerHTML = '';
  }
}

function showContextMenu(event, items) {
  const menu = $('context-menu');
  if (!menu) return;
  menu.innerHTML = '';
  for (const item of items) {
    const button = document.createElement('button');
    button.textContent = item.label;
    button.addEventListener('click', async (clickEvent) => {
      clickEvent.stopPropagation();
      hideContextMenu();
      try {
        await item.action();
      } catch (error) {
        showError(error);
      }
    });
    menu.appendChild(button);
  }
  menu.style.left = event.pageX + 'px';
  menu.style.top = event.pageY + 'px';
  menu.hidden = false;
}

document.addEventListener('click', hideContextMenu);
document.addEventListener('contextmenu', (event) => {
  if (!event.target.closest('#context-menu')) hideContextMenu();
});

function renderCollectionNodes(nodes, parent, collectionId, level, query) {
  for (const node of nodes || []) {
    if (!nodeMatches(node, query)) continue;
    const li = document.createElement('li');
    const children = Array.isArray(node.children) ? node.children : [];
    const key = 'col:' + collectionId + ':' + node.type + ':' + (node.id || node.name);
    const expanded = state.expanded.has(key) || Boolean(query);
    const selected = state.selectedNode
      && state.selectedNode.type === node.type
      && state.selectedNode.id === node.id
      && state.selectedNode.collectionId === collectionId;
    const row = treeRow(node.name, {
      level,
      hasChildren: children.length > 0,
      expanded,
      icon: node.type === 'collection' ? '🗂' : node.type === 'folder' ? '📁' : '',
      badge: node.type === 'request' ? node.method : (children.length ? String(children.length) : ''),
      selected,
      onToggle: () => {
        if (state.expanded.has(key)) state.expanded.delete(key);
        else state.expanded.add(key);
        renderCollectionTree();
      },
      onClick: () => { selectTreeNode(node, collectionId).catch(showError); },
      onContextMenu: (event) => collectionContextMenu(event, node, collectionId),
    });
    li.appendChild(row);
    if (children.length && expanded) {
      const ul = document.createElement('ul');
      renderCollectionNodes(children, ul, collectionId, level + 1, query);
      li.appendChild(ul);
    }
    parent.appendChild(li);
  }
}

function renderCollectionTree() {
  const root = $('collection-tree');
  if (!root) return;
  root.innerHTML = '';
  const query = $('search').value.trim().toLowerCase();
  if (!state.tree || !state.tree.collections.length) {
    root.innerHTML = '<li class="tree-empty">No collections</li>';
    return;
  }
  for (const collection of state.tree.collections) {
    if (!nodeMatches(collection, query)) continue;
    const li = document.createElement('li');
    const key = 'col-root:' + collection.id;
    const expanded = state.expanded.has(key) || Boolean(query);
    const selected = state.selectedNode
      && state.selectedNode.collectionId === collection.id
      && state.selectedNode.type === 'collection';
    li.appendChild(treeRow(collection.name, {
      level: 0,
      hasChildren: collection.children.length > 0,
      expanded,
      icon: '🗂',
      badge: String(collection.children.length),
      selected,
      onToggle: () => {
        if (state.expanded.has(key)) state.expanded.delete(key);
        else state.expanded.add(key);
        renderCollectionTree();
      },
      onClick: () => { selectTreeNode({ type: 'collection', id: collection.id, name: collection.name }, collection.id).catch(showError); },
      onContextMenu: (event) => collectionContextMenu(
        event,
        { type: 'collection', id: collection.id, name: collection.name },
        collection.id,
      ),
    }));
    if (expanded) {
      const ul = document.createElement('ul');
      renderCollectionNodes(collection.children, ul, collection.id, 1, query);
      li.appendChild(ul);
    }
    root.appendChild(li);
  }
}

function renderSuiteNodes(nodes, parent, level, query) {
  for (const node of nodes || []) {
    if (!nodeMatches(node, query)) continue;
    const li = document.createElement('li');
    const children = Array.isArray(node.children) ? node.children : [];
    const key = 'suite:' + node.type + ':' + (node.path || node.id || node.name);
    const expanded = state.expanded.has(key) || Boolean(query);
    const selected = state.selectedNode
      && state.selectedNode.type === node.type
      && state.selectedNode.id === (node.id || node.path);
    li.appendChild(treeRow(node.name, {
      level,
      hasChildren: children.length > 0,
      expanded,
      icon: node.type === 'suite-folder' ? '📁' : '🧪',
      badge: node.type === 'suite' ? String(node.nodeCount ?? '') : (children.length ? String(children.length) : ''),
      selected,
      onToggle: () => {
        if (state.expanded.has(key)) state.expanded.delete(key);
        else state.expanded.add(key);
        renderSuiteTree();
      },
      onClick: () => {
        if (node.type === 'suite') {
          state.selectedSuiteId = node.id;
          openEditorTab({ key: 'suite:' + node.id, title: 'Suite: ' + node.name, type: 'iframe', url: '/suite.html?id=' + encodeURIComponent(node.id) + '&embedded=1' });
        }
      },
      onContextMenu: (event) => suiteContextMenu(event, node),
    }));
    if (children.length && expanded) {
      const ul = document.createElement('ul');
      renderSuiteNodes(children, ul, level + 1, query);
      li.appendChild(ul);
    }
    parent.appendChild(li);
  }
}

function renderSuiteTree() {
  const root = $('suite-tree');
  if (!root) return;
  root.innerHTML = '';
  const query = $('search').value.trim().toLowerCase();
  if (!state.tree || !state.tree.suites.length) {
    root.innerHTML = '<li class="tree-empty">No test suites</li>';
    return;
  }
  renderSuiteNodes(state.tree.suites, root, 0, query);
}

function renderEnvironmentTree() {
  const root = $('environment-tree');
  if (!root) return;
  root.innerHTML = '';
  const environments = state.tree ? state.tree.environments : [];
  if (!environments.length) {
    root.innerHTML = '<li class="tree-empty">No environments</li>';
    return;
  }
  for (const environment of environments) {
    const li = document.createElement('li');
    li.appendChild(treeRow(environment.name, {
      level: 0,
      hasChildren: false,
      expanded: false,
      icon: '🌐',
      badge: environment.active ? 'active' : '',
      selected: state.selectedEnvironment === environment.name,
      onToggle: () => undefined,
      onClick: () => { openEditorTab({ key: 'environment:' + environment.name, title: 'Env: ' + environment.name, type: 'iframe', url: '/environment.html?name=' + encodeURIComponent(environment.name) + '&embedded=1' }); },
      onContextMenu: (event) => environmentContextMenu(event, environment),
    }));
    root.appendChild(li);
  }
}

function syncEnvironmentSelect() {
  const select = $('environment');
  if (!select || !state.tree) return;
  select.innerHTML = '';
  for (const environment of state.tree.environments) {
    const option = document.createElement('option');
    option.value = environment.name;
    option.textContent = environment.name;
    select.appendChild(option);
  }
  if (!select.options.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = '(no environments)';
    select.appendChild(option);
  }
  if (state.tree.selectedEnvironment) select.value = state.tree.selectedEnvironment;
}

async function loadTree(preferredCollectionId) {
  state.tree = await api('/api/tree');
  if (preferredCollectionId) state.collectionId = preferredCollectionId;
  if (!state.collectionId && state.tree.collections[0]) state.collectionId = state.tree.collections[0].id;
  if (!state.tree.collections.some((collection) => collection.id === state.collectionId)) {
    state.collectionId = state.tree.collections[0] ? state.tree.collections[0].id : null;
  }
  if (state.expanded.size === 0 && state.collectionId) {
    state.expanded.add('col-root:' + state.collectionId);
  }
  state.selectedEnvironment = state.tree.selectedEnvironment;
  state.workspace = {
    ...(state.workspace || {}),
    collections: state.tree.collections.map((collection) => ({ id: collection.id, name: collection.name })),
    environments: state.tree.environments.map((environment) => environment.name),
    selectedEnvironment: state.tree.selectedEnvironment,
  };
  syncEnvironmentSelect();
  renderCollectionTree();
  renderSuiteTree();
  renderEnvironmentTree();
  const current = state.tree.collections.find((collection) => collection.id === state.collectionId);
  $('collection-name').textContent = current ? current.name : '';
}

async function selectTreeNode(node, collectionId) {
  state.selectedNode = {
    type: node.type,
    id: node.id,
    name: node.name,
    collectionId,
    ...(node.type === 'folder' ? { folderPath: node.path } : {}),
    ...(node.type === 'request' ? { requestId: node.id, folderPath: node.folderPath } : {}),
  };
  state.selectedSuiteId = null;
  state.collectionId = collectionId;
  const current = state.tree.collections.find((collection) => collection.id === collectionId);
  $('collection-name').textContent = current ? current.name : '';

  if (node.type === 'collection') {
    openEditorTab({ key: 'collection:' + collectionId, title: 'Collection: ' + node.name, type: 'iframe', url: '/collection.html?id=' + encodeURIComponent(collectionId) + '&embedded=1' });
    return;
  } else if (node.type === 'folder') {
    openEditorTab({ key: 'folder:' + collectionId + ':' + node.id, title: 'Folder: ' + node.name, type: 'iframe', url: '/folder.html?collectionId=' + encodeURIComponent(collectionId) + '&id=' + encodeURIComponent(node.id) + '&embedded=1' });
    return;
  } else if (node.type === 'request') {
    openEditorTab({ key: 'request:' + collectionId + ':' + node.id, title: node.method + ' ' + node.name, type: 'request', requestId: node.id });
  }

  renderCollectionTree();
  renderSuiteTree();
}

async function selectEnvironment(name) {
  await api('/api/environments/' + encodeURIComponent(name) + '/select', { method: 'POST' });
  state.selectedEnvironment = name;
  if (state.tree) {
    state.tree.selectedEnvironment = name;
    for (const environment of state.tree.environments) {
      environment.active = environment.name === name;
    }
  }
  $('environment').value = name;
  renderEnvironmentTree();
  syncEnvironmentSelect();
}

function showError(error) {
  setRunOutput(String(error && error.message ? error.message : error), 'error');
}

function setMode(mode) {
  state.mode = mode;
  const isRequest = mode === 'request';
  $('request-line').style.display = isRequest ? '' : 'none';
  $('request-tabs').style.display = isRequest ? '' : 'none';
  $('request-meta').style.display = isRequest ? '' : 'none';
  $('response-section').style.display = isRequest ? '' : 'none';
  if (!isRequest) $('editor').innerHTML = '';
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
    option.value = value;
    option.textContent = value;
    typeSelect.appendChild(option);
  }
  typeSelect.value = current.type || 'inherit';
  typeRow.append(typeLabel, typeSelect);
  box.appendChild(typeRow);

  const fields = document.createElement('div');
  fields.id = prefix + '-auth-fields';
  box.appendChild(fields);
  const renderFields = () => {
    fields.innerHTML = '';
    const type = typeSelect.value;
    if (type === 'bearer') {
      fieldInput(fields, prefix + '-auth-bearer', 'Token', current.bearerToken || '');
    } else if (type === 'basic') {
      fieldInput(fields, prefix + '-auth-basic-user', 'Username', current.basicAuth?.username || '');
      fieldInput(fields, prefix + '-auth-basic-pass', 'Password', current.basicAuth?.password || '', 'password');
    } else if (type === 'apikey') {
      fieldInput(fields, prefix + '-auth-apikey-key', 'Key name', current.apikey?.key || '');
      fieldInput(fields, prefix + '-auth-apikey-value', 'Key value', current.apikey?.value || '');
      fieldSelect(fields, prefix + '-auth-apikey-in', 'Add to', ['header', 'query'], current.apikey?.in || 'header');
    } else if (type === 'oauth2') {
      hint(fields, 'OAuth 2.0 configuration is preserved. Token acquisition is handled by the HTTP Forge extension.');
    } else {
      hint(fields, 'No additional fields for this authorization type.');
    }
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

async function runCollectionById(collectionId, collectionName) {
  try {
    const created = await api('/api/suites/temp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ collectionId }),
    });
    openEditorTab({
      key: 'suite:' + created.id,
      title: 'Suite: ' + (collectionName || created.name || 'Collection'),
      type: 'iframe',
      url: '/suite.html?id=' + encodeURIComponent(created.id) + '&embedded=1',
    });
  } catch (error) {
    setRunOutput(String(error && error.message ? error.message : error), 'error');
  }
}

async function runFolderFor(collectionId, folderPath) {
  try {
    const created = await api('/api/suites/temp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ collectionId, folderPath, recursive: true }),
    });
    openEditorTab({
      key: 'suite:' + created.id,
      title: 'Suite: ' + (created.name || 'Folder'),
      type: 'iframe',
      url: '/suite.html?id=' + encodeURIComponent(created.id) + '&embedded=1',
    });
  } catch (error) {
    setRunOutput(String(error && error.message ? error.message : error), 'error');
  }
}

function collectionContextMenu(event, node, collectionId) {
  const scoped = { ...node, collectionId };
  const items = [];
  if (node.type === 'collection') {
    items.push({ label: 'Open collection editor', action: () => openEditorTab({ key: 'collection:' + collectionId, title: 'Collection: ' + node.name, type: 'iframe', url: '/collection.html?id=' + encodeURIComponent(collectionId) + '&embedded=1' }) });
    items.push({ label: 'New request', action: () => { state.selectedNode = scoped; return createRequest(); } });
    items.push({ label: 'New folder', action: () => { state.selectedNode = scoped; return createFolder(); } });
    items.push({ label: 'Run collection', action: () => runCollectionById(collectionId, node.name) });
    items.push({ label: 'Duplicate collection', action: () => duplicateCollection(collectionId, node.name) });
  } else if (node.type === 'folder') {
    items.push({ label: 'Open folder editor', action: () => openEditorTab({ key: 'folder:' + collectionId + ':' + node.id, title: 'Folder: ' + node.name, type: 'iframe', url: '/folder.html?collectionId=' + encodeURIComponent(collectionId) + '&id=' + encodeURIComponent(node.id) + '&embedded=1' }) });
    items.push({ label: 'New request here', action: () => { state.selectedNode = scoped; return createRequest(); } });
    items.push({ label: 'New folder here', action: () => { state.selectedNode = scoped; return createFolder(); } });
    items.push({ label: 'Run folder', action: () => runFolderFor(collectionId, node.path) });
    items.push({ label: 'Duplicate folder', action: () => duplicateFolder(collectionId, node.id, node.name) });
  } else if (node.type === 'request') {
    items.push({ label: 'Open request', action: () => selectTreeNode(node, collectionId) });
    items.push({
      label: 'Run request',
      action: async () => { await selectTreeNode(node, collectionId); await runSelected(); },
    });
  }
  items.push({ label: 'Rename', action: () => { state.selectedNode = scoped; return renameItem(); } });
  items.push({ label: 'Delete', action: () => { state.selectedNode = scoped; return deleteItem(); } });
  showContextMenu(event, items);
}

function suiteContextMenu(event, node) {
  if (node.type === 'suite') {
    showContextMenu(event, [
      { label: 'Open suite editor', action: () => openEditorTab({ key: 'suite:' + node.id, title: 'Suite: ' + node.name, type: 'iframe', url: '/suite.html?id=' + encodeURIComponent(node.id) + '&embedded=1' }) },
      { label: 'Run suite', action: () => { state.selectedSuiteId = node.id; return runSelectedSuite(); } },
      { label: 'Rename suite', action: () => { state.selectedSuiteId = node.id; state.selectedNode = { type: 'suite', id: node.id, name: node.name }; return renameSuite(); } },
      { label: 'Delete suite', action: () => { state.selectedSuiteId = node.id; return deleteSuite(); } },
    ]);
    return;
  }
  // suite folder
  const folderPath = node.path || node.id;
  showContextMenu(event, [
    { label: 'New suite here', action: () => { state.selectedNode = { type: 'suite-folder', path: folderPath }; return createSuite(folderPath); } },
    { label: 'New subfolder', action: () => createSuiteFolder(folderPath) },
    { label: 'Rename folder', action: () => renameSuiteFolder(folderPath) },
    { label: 'Delete folder', action: () => deleteSuiteFolder(folderPath) },
  ]);
}

function environmentContextMenu(event, environment) {
  showContextMenu(event, [
    { label: 'Edit environment', action: () => openEditorTab({ key: 'environment:' + environment.name, title: 'Env: ' + environment.name, type: 'iframe', url: '/environment.html?name=' + encodeURIComponent(environment.name) + '&embedded=1' }) },
    { label: 'Set active', action: () => selectEnvironment(environment.name) },
    { label: 'Rename environment', action: () => renameEnvironment(environment.name) },
    { label: 'Duplicate environment', action: () => duplicateEnvironment(environment.name) },
    { label: 'Delete environment', action: () => { state.selectedEnvironment = environment.name; return deleteEnvironment(); } },
  ]);
}

async function renameEnvironment(oldName) {
  const newName = window.prompt('New environment name', oldName);
  if (!newName || !newName.trim() || newName.trim() === oldName) return;
  await api('/api/environments/' + encodeURIComponent(oldName) + '/rename', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  if (state.selectedEnvironment === oldName) state.selectedEnvironment = newName.trim();
  if (state.tree && state.tree.selectedEnvironment === oldName) state.tree.selectedEnvironment = newName.trim();
  await loadTree(state.collectionId);
  syncEnvironmentSelect();
  showStatus('Environment renamed.');
}

async function duplicateCollection(collectionId, name) {
  const newName = window.prompt('Duplicate collection name', name + ' (Copy)');
  if (!newName || !newName.trim()) return;
  await api('/api/collections/' + encodeURIComponent(collectionId) + '/duplicate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  await loadTree(state.collectionId);
  showStatus('Collection duplicated.');
}

async function duplicateFolder(collectionId, folderId, name) {
  const newName = window.prompt('Duplicate folder name', name + ' (Copy)');
  if (!newName || !newName.trim()) return;
  await api('/api/collections/' + encodeURIComponent(collectionId) + '/folders/' + encodeURIComponent(folderId) + '/duplicate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  await loadTree(state.collectionId);
  showStatus('Folder duplicated.');
}

async function duplicateEnvironment(name) {
  const newName = window.prompt('Duplicate environment name', name + ' (Copy)');
  if (!newName || !newName.trim()) return;
  await api('/api/environments/' + encodeURIComponent(name) + '/duplicate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  await loadTree(state.collectionId);
  syncEnvironmentSelect();
  showStatus('Environment duplicated.');
}

async function duplicateCollection(collectionId, name) {
  const newName = window.prompt('Duplicate collection name', name + ' (Copy)');
  if (!newName || !newName.trim()) return;
  await api('/api/collections/' + encodeURIComponent(collectionId) + '/duplicate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  await loadTree(state.collectionId);
  showStatus('Collection duplicated.');
}

async function duplicateFolder(collectionId, folderId, name) {
  const newName = window.prompt('Duplicate folder name', name + ' (Copy)');
  if (!newName || !newName.trim()) return;
  await api('/api/collections/' + encodeURIComponent(collectionId) + '/folders/' + encodeURIComponent(folderId) + '/duplicate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  await loadTree(state.collectionId);
  showStatus('Folder duplicated.');
}

async function duplicateEnvironment(name) {
  const newName = window.prompt('Duplicate environment name', name + ' (Copy)');
  if (!newName || !newName.trim()) return;
  await api('/api/environments/' + encodeURIComponent(name) + '/duplicate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  await loadTree(state.collectionId);
  syncEnvironmentSelect();
  showStatus('Environment duplicated.');
}

async function loadRequests(options) {
  if (!state.collectionId) {
    state.requests = [];
    state.selectedId = null;
    state.detail = null;
    state.response = null;
    renderList();
    renderRequest();
    renderResponse();
    return;
  }
  state.requests = await api('/api/requests?collectionId=' + encodeURIComponent(state.collectionId));
  state.selectedId = null;
  state.detail = null;
  state.response = null;
  renderList();
  renderRequest();
  renderResponse();
  const selectFirst = !options || options.selectFirst !== false;
  if (selectFirst && state.requests[0]) await selectRequest(state.requests[0].id);
}

async function saveSelected() {
  if (!state.selectedId || !state.detail) return;
  const bodyEditor = $('body-editor');
  const payload = {
    method: $('method-editor').value,
    url: $('url-editor').value,
    headers: collectKvEntries($('headers-editor') || document.createElement('div')),
    query: collectKvEntries($('query-editor') || document.createElement('div')),
    params: collectKv($('variables-editor') || document.createElement('div')),
    scripts: {
      preRequest: ($('pre-script-editor') || {}).value || '',
      postResponse: ($('post-script-editor') || {}).value || '',
    },
    settings: collectSettings(),
  };
  const auth = collectAuth('request', state.detail.auth);
  if (auth) payload.auth = auth;
  if (bodyEditor) {
    payload.body = {
      type: (state.detail.body && state.detail.body.type) || 'raw',
      format: (state.detail.body && state.detail.body.format) || 'json',
      content: bodyEditor.value,
    };
  }
  if (state.suiteRequest) {
    await api(
      '/api/suites/' + encodeURIComponent(state.suiteRequest.suiteId) +
      '/requests/' + encodeURIComponent(state.suiteRequest.slug),
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request: payload }),
      },
    );
    state.detail = await api(
      '/api/suites/' + encodeURIComponent(state.suiteRequest.suiteId) +
      '/requests/' + encodeURIComponent(state.suiteRequest.slug),
    );
    renderRequest();
    $('save-status').textContent = 'Saved to suite';
    setTimeout(() => { $('save-status').textContent = 'Ctrl/Cmd+Enter to run'; }, 1500);
    return;
  }
  await api(
    '/api/collections/' + encodeURIComponent(state.collectionId) +
    '/requests/' + encodeURIComponent(state.selectedId),
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  state.detail = await api(
    '/api/request?collectionId=' + encodeURIComponent(state.collectionId) +
    '&id=' + encodeURIComponent(state.selectedId),
  );
  renderRequest();
  $('save-status').textContent = 'Saved';
  setTimeout(() => { $('save-status').textContent = 'Ctrl/Cmd+Enter to run'; }, 1500);
}

function selectedCollectionId() {
  return state.selectedNode?.collectionId || state.collectionId;
}

async function createCollection() {
  const name = window.prompt('Collection name');
  if (!name || !name.trim()) return;
  const created = await api('/api/collections', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim() }),
  });
  state.collectionId = created.id;
  state.selectedNode = { type: 'collection', id: created.id, name: created.name, collectionId: created.id };
  await loadTree(created.id);
  await loadRequests();
}

async function renameItem() {
  const node = state.selectedNode;
  if (!node) {
    setRunOutput('Select a collection, folder, or request first.');
    return;
  }
  const name = window.prompt('New name', node.name || '');
  if (!name || !name.trim()) return;
  if (node.type === 'collection') {
    await api('/api/collections/' + encodeURIComponent(node.collectionId), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim() }),
    });
  } else if (node.type === 'folder') {
    await api(
      '/api/collections/' + encodeURIComponent(node.collectionId) +
      '/folders/' + encodeURIComponent(node.id),
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      },
    );
  } else if (node.type === 'request') {
    await api(
      '/api/collections/' + encodeURIComponent(node.collectionId) +
      '/requests/' + encodeURIComponent(node.id),
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      },
    );
  } else {
    return;
  }
  await loadTree(node.collectionId);
  await loadRequests();
}

async function deleteItem() {
  const node = state.selectedNode;
  if (!node) {
    setRunOutput('Select a collection, folder, or request first.');
    return;
  }
  if (node.type === 'collection') {
    if (!window.confirm('Delete collection "' + node.name + '" and all of its requests?')) return;
    await api('/api/collections/' + encodeURIComponent(node.collectionId), { method: 'DELETE' });
    state.collectionId = null;
    state.selectedNode = null;
    await loadTree();
    await loadRequests();
    return;
  }
  if (node.type === 'folder') {
    if (!window.confirm('Delete folder "' + node.name + '"?')) return;
    await api(
      '/api/collections/' + encodeURIComponent(node.collectionId) +
      '/folders/' + encodeURIComponent(node.id),
      { method: 'DELETE' },
    );
  } else if (node.type === 'request') {
    if (!window.confirm('Delete request "' + node.name + '"?')) return;
    await api(
      '/api/collections/' + encodeURIComponent(node.collectionId) +
      '/requests/' + encodeURIComponent(node.id),
      { method: 'DELETE' },
    );
  } else {
    return;
  }
  state.selectedNode = null;
  await loadTree(node.collectionId);
  await loadRequests();
}

async function createFolder() {
  const collectionId = selectedCollectionId();
  if (!collectionId) return;
  const name = window.prompt('Folder name');
  if (!name || !name.trim()) return;
  const parentId = state.selectedNode?.type === 'folder' ? state.selectedNode.id : undefined;
  await api('/api/collections/' + encodeURIComponent(collectionId) + '/folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim(), ...(parentId ? { parentId } : {}) }),
  });
  await loadTree(collectionId);
  await loadRequests();
}

async function createRequest() {
  const collectionId = selectedCollectionId();
  if (!collectionId) return;
  const name = window.prompt('Request name', 'New Request');
  if (!name || !name.trim()) return;
  const parentId = state.selectedNode?.type === 'folder' ? state.selectedNode.id : undefined;
  const created = await api('/api/collections/' + encodeURIComponent(collectionId) + '/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim(), ...(parentId ? { parentId } : {}) }),
  });
  await loadTree(collectionId);
  await loadRequests();
  await selectRequest(created.id);
}

async function createSuite(folderPath) {
  const name = window.prompt('Test suite name');
  if (!name || !name.trim()) return;
  await api('/api/suites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim(), folderPath: folderPath || '' }),
  });
  await loadTree();
}

async function createSuiteFolder(parentPath) {
  const name = window.prompt('New folder name');
  if (!name || !name.trim()) return;
  const fullPath = parentPath ? parentPath + '/' + name.trim() : name.trim();
  await api('/api/suite-folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: fullPath }),
  });
  await loadTree();
  showStatus('Folder created.');
}

async function renameSuiteFolder(folderPath) {
  const current = folderPath.split('/').pop() || folderPath;
  const newName = window.prompt('New folder name', current);
  if (!newName || !newName.trim() || newName.trim() === current) return;
  const parts = folderPath.split('/');
  parts[parts.length - 1] = newName.trim();
  const newPath = parts.join('/');
  await api('/api/suite-folders/rename', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldPath: folderPath, newPath }),
  });
  await loadTree();
  showStatus('Folder renamed.');
}

async function deleteSuiteFolder(folderPath) {
  if (!window.confirm('Delete folder "' + folderPath + '"? Suites inside will be moved to the parent folder.')) return;
  await api('/api/suite-folders/delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: folderPath, deleteSuites: false }),
  });
  await loadTree();
  showStatus('Folder deleted.');
}

async function renameSuite() {
  if (!state.selectedSuiteId) {
    setRunOutput('Select a test suite first.');
    return;
  }
  const name = window.prompt('New suite name', state.selectedNode?.name || '');
  if (!name || !name.trim()) return;
  await api('/api/suites/' + encodeURIComponent(state.selectedSuiteId), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim() }),
  });
  await loadTree();
}

async function deleteSuite() {
  if (!state.selectedSuiteId) {
    setRunOutput('Select a test suite first.');
    return;
  }
  if (!window.confirm('Delete this test suite?')) return;
  await api('/api/suites/' + encodeURIComponent(state.selectedSuiteId), { method: 'DELETE' });
  state.selectedSuiteId = null;
  state.selectedNode = null;
  await loadTree();
}

async function createEnvironment() {
  const name = window.prompt('Environment name');
  if (!name || !name.trim()) return;
  await api('/api/environments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim() }),
  });
  await loadTree();
  await selectEnvironment(name.trim());
}

async function deleteEnvironment() {
  const name = state.selectedEnvironment || $('environment').value;
  if (!name || !window.confirm('Delete environment "' + name + '"?')) return;
  await api('/api/environments/' + encodeURIComponent(name), { method: 'DELETE' });
  state.selectedEnvironment = null;
  await loadTree();
}

function setRunOutput(value, level) {
  const output = $('console-output');
  if (!output) return;
  const line = document.createElement('div');
  line.className = 'console-line ' + (level || 'info');
  line.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  output.appendChild(line);
  output.scrollTop = output.scrollHeight;
}

function logRunSummary(label, result) {
  const summary = result && result.summary ? result.summary : {};
  const total = summary.total !== undefined ? ' (' + summary.total + ' total)' : '';
  setRunOutput(
    label + ': ' + (summary.passed || 0) + ' passed, ' + (summary.failed || 0) + ' failed, ' +
    (summary.warned || 0) + ' warned' + total,
    (summary.failed || 0) > 0 ? 'warn' : 'info',
  );
}

function logLiveSummary(record) {
  const summary = record.summary || record.progress || {};
  const total = summary.total !== undefined ? ' (' + summary.total + ' total)' : '';
  setRunOutput(
    'Live run ' + record.status + ': ' + (summary.passed || 0) + ' passed, ' +
    (summary.failed || 0) + ' failed, ' + (summary.warned || 0) + ' warned' + total,
    record.status === 'error' ? 'error' : ((summary.failed || 0) > 0 ? 'warn' : 'info'),
  );
}

async function startLiveRun(url, payload, label) {
  const started = await api(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  state.liveRunId = started.runId;
  state.liveLogIndex = 0;
  setRunOutput('Started ' + label);
  pollLiveRun();
}

function pollLiveRun() {
  if (!state.liveRunId) return;
  if (state.liveTimer) clearTimeout(state.liveTimer);
  state.liveTimer = setTimeout(async () => {
    const runId = state.liveRunId;
    if (!runId) return;
    try {
      const record = await api('/api/live/' + encodeURIComponent(runId));
      for (let i = state.liveLogIndex; i < record.logs.length; i++) {
        setRunOutput(record.logs[i], record.status === 'error' && i === record.logs.length - 1 ? 'error' : 'info');
      }
      state.liveLogIndex = record.logs.length;
      if (record.status === 'running') {
        pollLiveRun();
      } else {
        logLiveSummary(record);
        state.liveRunId = null;
      }
    } catch (error) {
      setRunOutput(String(error && error.message ? error.message : error), 'error');
      state.liveRunId = null;
    }
  }, 500);
}

async function runSelectedSuite() {
  const suiteId = state.selectedSuiteId;
  if (!suiteId) {
    setRunOutput('Select a test suite in the tree first.');
    return;
  }
  $('run-suite').disabled = true;
  try {
    await startLiveRun(
      '/api/live/run/suite',
      { suiteId, environment: $('environment').value || undefined },
      'suite run',
    );
  } catch (error) {
    setRunOutput(String(error && error.message ? error.message : error), 'error');
  } finally {
    $('run-suite').disabled = false;
  }
}

async function runSelectedCollection() {
  if (!state.collectionId) return;
  $('run-collection').disabled = true;
  try {
    await runCollectionById(state.collectionId);
  } finally {
    $('run-collection').disabled = false;
  }
}

function openEditorTab(tab) {
  const existing = state.tabs.find((entry) => entry.key === tab.key);
  if (existing) {
    state.activeTab = existing.id;
  } else {
    const entry = { ...tab, id: state.tabSeq++ };
    state.tabs.push(entry);
    state.activeTab = entry.id;
  }
  renderEditorTabs();
}

function closeEditorTab(id) {
  state.tabs = state.tabs.filter((tab) => tab.id !== id);
  if (state.activeTab === id) {
    state.activeTab = state.tabs.length ? state.tabs[state.tabs.length - 1].id : null;
  }
  renderEditorTabs();
}

function renderEditorTabs() {
  const bar = $('editor-tabs');
  if (!bar) return;
  bar.innerHTML = '';
  for (const tab of state.tabs) {
    const button = document.createElement('button');
    button.className = 'editor-tab' + (tab.id === state.activeTab ? ' active' : '');
    const label = document.createElement('span');
    label.textContent = tab.title;
    const close = document.createElement('button');
    close.className = 'close';
    close.textContent = '×';
    close.title = 'Close';
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      closeEditorTab(tab.id);
    });
    button.append(label, close);
    button.addEventListener('click', () => {
      state.activeTab = tab.id;
      renderEditorTabs();
    });
    bar.appendChild(button);
  }
  renderEditorContent();
}

function renderEditorContent() {
  const active = state.tabs.find((tab) => tab.id === state.activeTab);
  const requestPane = $('request-pane');
  const frame = $('editor-frame');
  if (!requestPane || !frame) return;
  if (!active || active.type === 'request') {
    requestPane.hidden = false;
    frame.hidden = true;
    frame.removeAttribute('src');
    if (active && active.suiteId && active.slug) {
      if (
        !state.suiteRequest
        || state.suiteRequest.suiteId !== active.suiteId
        || state.suiteRequest.slug !== active.slug
      ) {
        openSuiteRequest(active.suiteId, active.slug).catch(showError);
      }
    } else if (active && active.requestId && active.requestId !== state.selectedId) {
      selectRequest(active.requestId).catch(showError);
    }
    return;
  }
  requestPane.hidden = true;
  frame.hidden = false;
  frame.src = active.url;
}

function initResizers() {
  const layout = $('layout');
  const sidebar = $('sidebar');
  const consoleArea = $('console-area');
  if (!layout || !sidebar || !consoleArea) return;

  try {
    const saved = JSON.parse(localStorage.getItem('hf-viewer-layout') || '{}');
    if (saved.sidebar) layout.style.setProperty('--sidebar-width', saved.sidebar + 'px');
    if (saved.console) layout.style.setProperty('--console-height', saved.console + 'px');
  } catch (error) { /* ignore corrupt layout state */ }

  let drag = null;
  $('resize-v').addEventListener('mousedown', (event) => {
    drag = { type: 'v', start: event.clientX, size: sidebar.offsetWidth };
    document.body.style.cursor = 'ew-resize';
    document.body.classList.add('resizing');
    event.preventDefault();
  });
  $('resize-h').addEventListener('mousedown', (event) => {
    drag = { type: 'h', start: event.clientY, size: consoleArea.offsetHeight };
    document.body.style.cursor = 'ns-resize';
    document.body.classList.add('resizing');
    event.preventDefault();
  });
  document.addEventListener('mousemove', (event) => {
    if (!drag) return;
    if (drag.type === 'v') {
      const width = Math.max(200, Math.min(window.innerWidth - 300, drag.size + event.clientX - drag.start));
      layout.style.setProperty('--sidebar-width', width + 'px');
    } else {
      const height = Math.max(80, Math.min(window.innerHeight - 200, drag.size - (event.clientY - drag.start)));
      layout.style.setProperty('--console-height', height + 'px');
    }
  });
  document.addEventListener('mouseup', () => {
    if (!drag) return;
    drag = null;
    document.body.style.cursor = '';
    document.body.classList.remove('resizing');
    localStorage.setItem('hf-viewer-layout', JSON.stringify({
      sidebar: sidebar.offsetWidth,
      console: consoleArea.offsetHeight,
    }));
  });
}

async function init() {
  state.workspace = window.__FORGE_VIEWER__;
  $('collection-name').textContent = state.workspace.collectionName;

  const methodEditor = $('method-editor');
  for (const method of METHODS) {
    const option = document.createElement('option');
    option.value = method; option.textContent = method;
    methodEditor.appendChild(option);
  }
  attachCompletion($('url-editor'), inputCompletionProvider('url'));

  const variablePayload = await api('/api/variables').catch(() => ({ variables: [] }));
  variableKeys = variablePayload.variables || [];

  await loadTree();
  await loadRequests({ selectFirst: false });
  initResizers();
  const initialParams = new URLSearchParams(location.search);
  const initialSuiteId = initialParams.get('suiteId');
  const initialSlug = initialParams.get('slug');
  const initialRequestId = initialParams.get('requestId');
  if (initialSuiteId && initialSlug) {
    await openSuiteRequest(initialSuiteId, initialSlug);
  } else if (initialRequestId) {
    await openRequestTarget({ collectionId: state.collectionId, requestId: initialRequestId });
  } else if (state.requests[0]) {
    const first = state.requests[0];
    openEditorTab({ key: 'request:' + state.collectionId + ':' + first.id, title: first.method + ' ' + first.name, type: 'request', requestId: first.id });
  }

  $('clear-console').addEventListener('click', () => { $('console-output').innerHTML = ''; });
  window.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.type === 'http-forge-log') setRunOutput(data.line);
    if (data.type === 'http-forge-open-request') openRequestTarget(data).catch(showError);
    if (data.type === 'http-forge-environment-activated' && data.name) selectEnvironment(data.name).catch(showError);
  });
  $('search').addEventListener('input', () => {
    renderCollectionTree();
    renderSuiteTree();
  });
  $('environment').addEventListener('change', () => { selectEnvironment($('environment').value).catch(showError); });
  $('run').addEventListener('click', runSelected);
  $('save').addEventListener('click', saveSelected);
  $('reset').addEventListener('click', () => {
    if (state.suiteRequest) openSuiteRequest(state.suiteRequest.suiteId, state.suiteRequest.slug).catch(showError);
    else if (state.selectedId) selectRequest(state.selectedId).catch(showError);
  });
  $('history').addEventListener('click', () => showRequestHistory().catch(showError));
  $('history-close').addEventListener('click', () => { $('history-modal').hidden = true; });
  $('history-modal').addEventListener('click', (event) => { if (event.target === $('history-modal')) $('history-modal').hidden = true; });
  $('new-collection').addEventListener('click', createCollection);
  $('new-folder').addEventListener('click', createFolder);
  $('new-request').addEventListener('click', createRequest);
  $('rename-item').addEventListener('click', renameItem);
  $('delete-item').addEventListener('click', deleteItem);
  $('new-suite').addEventListener('click', createSuite);
  $('rename-suite').addEventListener('click', renameSuite);
  $('delete-suite').addEventListener('click', deleteSuite);
  $('new-environment').addEventListener('click', createEnvironment);
  $('delete-environment').addEventListener('click', deleteEnvironment);
  $('refresh-collections').addEventListener('click', () => loadTree().catch(showError));
  $('refresh-suites').addEventListener('click', () => loadTree().catch(showError));
  $('refresh-environments').addEventListener('click', () => loadTree().catch(showError));
  $('run-suite').addEventListener('click', runSelectedSuite);
  $('run-collection').addEventListener('click', runSelectedCollection);
  document.querySelectorAll('#request-tabs button').forEach((button) => {
    button.addEventListener('click', () => {
      state.tab = button.dataset.tab;
      document.querySelectorAll('#request-tabs button').forEach((candidate) => {
        candidate.classList.toggle('active', candidate.dataset.tab === state.tab);
      });
      document.querySelectorAll('#editor .pane').forEach((pane) => {
        pane.style.display = pane.dataset.pane === state.tab ? 'block' : 'none';
      });
      if (state.tab === 'scripts') {
        const box = document.querySelector('#editor .pane[data-pane="scripts"]');
        if (box && box.dataset.built !== '1' && typeof box._buildScriptsPane === 'function') box._buildScriptsPane();
      }
    });
  });
  document.querySelectorAll('#response-tabs button').forEach((button) => {
    button.addEventListener('click', () => { state.responseTab = button.dataset.tab; renderResponse(); });
  });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); runSelected(); }
  });
}

init().catch((error) => {
  console.error(error);
  document.body.innerHTML = '<pre style="padding:1rem;color:#b91c1c">' + esc(String(error && error.stack ? error.stack : error)) + '</pre>';
});
`;
