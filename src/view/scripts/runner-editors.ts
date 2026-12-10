export const RUNNER_EDITORS_SCRIPT = `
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

// The Scripts pane is built lazily (only when its tab is first opened), so the
// script editors are usually absent. Sending empty strings in that case would
// override the scripts stored on disk with nothing — for a run that silently
// skips the request's post-response script, and for a save it erases them.
function collectMountedScripts() {
  const pre = $('pre-script-editor');
  const post = $('post-script-editor');
  if (!pre && !post) return undefined;
  return {
    preRequest: pre ? (pre.value || '') : '',
    postResponse: post ? (post.value || '') : '',
  };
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

`;
