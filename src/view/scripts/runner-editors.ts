export const RUNNER_EDITORS_SCRIPT = `
function bodyRawLanguage(format) {
  if (format === 'json') return 'json';
  if (format === 'xml') return 'xml';
  if (format === 'html') return 'html';
  if (format === 'javascript') return 'javascript';
  return 'plaintext';
}

function bodyEntryRow(container, entry, kind) {
  const item = entry || {};
  const row = document.createElement('div');
  row.className = 'param-row' + (kind === 'form-data' ? ' form-data-row' : '');

  const enabled = document.createElement('input');
  enabled.type = 'checkbox';
  enabled.className = 'param-checkbox';
  enabled.checked = item.enabled !== false;
  enabled.title = 'Include in request';

  const key = document.createElement('input');
  key.type = 'text';
  key.className = 'key';
  key.placeholder = 'Key';
  key.value = typeof item.key === 'string' ? item.key : '';

  row.append(enabled, key);

  if (kind === 'form-data') {
    const type = document.createElement('select');
    type.className = 'type-select';
    for (const value of ['text', 'file']) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value === 'file' ? 'File' : 'Text';
      type.appendChild(option);
    }
    type.value = item.type === 'file' ? 'file' : 'text';

    const textValue = document.createElement('input');
    textValue.type = 'text';
    textValue.className = 'text-value';
    textValue.placeholder = 'Value';
    textValue.value = typeof item.value === 'string' && item.type !== 'file' ? item.value : '';

    const fileValue = document.createElement('div');
    fileValue.className = 'file-value';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.className = 'file-input';
    fileInput.hidden = true;
    const selectFile = document.createElement('button');
    selectFile.type = 'button';
    selectFile.className = 'secondary select-file-btn';
    selectFile.textContent = 'Select';
    const fileName = document.createElement('span');
    fileName.className = 'file-name';
    fileName.textContent = item.type === 'file' && typeof item.value === 'string' && item.value
      ? item.value
      : 'No file selected';
    selectFile.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      if (!fileInput.files || !fileInput.files.length) return;
      row.__file = fileInput.files[0];
      fileName.textContent = row.__file.name;
    });
    fileValue.append(fileInput, selectFile, fileName);
    row.append(type, textValue, fileValue);

    const syncType = () => row.classList.toggle('file-type', type.value === 'file');
    type.addEventListener('change', syncType);
    syncType();
  } else {
    const value = document.createElement('input');
    value.type = 'text';
    value.className = 'value';
    value.placeholder = 'Value';
    value.value = typeof item.value === 'string' ? item.value : '';
    row.append(value);
  }

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'secondary remove-btn';
  remove.title = 'Remove';
  remove.textContent = '×';
  remove.addEventListener('click', () => {
    row.remove();
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });
  row.appendChild(remove);
  container.appendChild(row);
  return row;
}

function collectBodyRows(container, kind) {
  const entries = [];
  if (!container) return entries;
  container.querySelectorAll('.param-row').forEach((row) => {
    const key = row.querySelector('.key').value.trim();
    if (!key) return;
    const enabled = row.querySelector('.param-checkbox').checked;
    if (kind === 'form-data') {
      const type = row.querySelector('.type-select').value === 'file' ? 'file' : 'text';
      const fileName = row.querySelector('.file-name');
      const value = type === 'file'
        ? (row.__file ? row.__file.name : (fileName && fileName.textContent !== 'No file selected' ? fileName.textContent : ''))
        : row.querySelector('.text-value').value;
      entries.push({ key, value, type, enabled });
    } else {
      entries.push({ key, value: row.querySelector('.value').value, enabled });
    }
  });
  return entries;
}

function collectRequestBody() {
  const checked = document.querySelector('input[name="body-type"]:checked');
  const type = checked ? checked.value : 'none';
  if (type === 'none') return { type: 'none', content: null };
  if (type === 'raw') {
    const editor = $('body-editor');
    const format = $('raw-format');
    return { type, format: format ? format.value : 'json', content: editor ? editor.value : '' };
  }
  if (type === 'form-data') return { type, content: collectBodyRows($('form-data-list'), 'form-data') };
  if (type === 'x-www-form-urlencoded') return { type, content: collectBodyRows($('urlencoded-list'), 'urlencoded') };
  if (type === 'binary') {
    const name = $('selected-file-name');
    return {
      type,
      content: name && name.textContent !== 'No file selected' ? name.textContent : null,
    };
  }
  if (type === 'graphql') {
    const query = $('graphql-query-editor');
    const variables = $('graphql-variables-editor');
    const original = state.detail && state.detail.body && state.detail.body.type === 'graphql'
      && state.detail.body.content && typeof state.detail.body.content === 'object'
      ? state.detail.body.content
      : {};
    return {
      type,
      content: {
        query: query ? query.value : '',
        variables: variables ? variables.value : '',
        ...(original.operationName ? { operationName: original.operationName } : {}),
      },
    };
  }
  return null;
}

function renderBodyPane(box, detail) {
  const body = detail.body && typeof detail.body === 'object' ? detail.body : null;
  const currentType = body && body.type ? body.type : 'none';
  const currentFormat = body && body.format ? body.format : 'json';

  const selector = document.createElement('div');
  selector.className = 'body-type-selector';

  const types = [
    ['none', 'none'],
    ['form-data', 'form-data'],
    ['x-www-form-urlencoded', 'x-www-form-urlencoded'],
    ['raw', 'raw'],
    ['binary', 'binary'],
    ['graphql', 'GraphQL'],
  ];
  for (const [value, label] of types) {
    const option = document.createElement('label');
    option.className = 'body-type-option';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'body-type';
    radio.value = value;
    radio.checked = value === currentType;
    const text = document.createElement('span');
    text.textContent = label;
    option.append(radio, text);
    selector.appendChild(option);
  }

  const formatSelector = document.createElement('div');
  formatSelector.className = 'raw-format-selector';
  const formatSelect = document.createElement('select');
  formatSelect.id = 'raw-format';
  for (const [value, label] of [['json', 'JSON'], ['text', 'Text'], ['xml', 'XML'], ['html', 'HTML'], ['javascript', 'JavaScript']]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    formatSelect.appendChild(option);
  }
  formatSelect.value = currentFormat;
  formatSelector.appendChild(formatSelect);
  selector.appendChild(formatSelector);

  const content = document.createElement('div');
  content.className = 'body-content';
  const panels = {};
  const addPanel = (name) => {
    const panel = document.createElement('div');
    panel.className = 'body-panel';
    panel.dataset.bodyPanel = name;
    content.appendChild(panel);
    panels[name] = panel;
    return panel;
  };

  const nonePanel = addPanel('none');
  const placeholder = document.createElement('div');
  placeholder.className = 'body-placeholder';
  const placeholderText = document.createElement('span');
  placeholderText.textContent = 'This request does not have a body';
  placeholder.appendChild(placeholderText);
  nonePanel.appendChild(placeholder);

  const formPanel = addPanel('form-data');
  const formList = document.createElement('div');
  formList.id = 'form-data-list';
  formList.className = 'param-list';
  formPanel.appendChild(formList);
  const formEntries = body && body.type === 'form-data' && Array.isArray(body.content) ? body.content : [];
  for (const entry of formEntries) bodyEntryRow(formList, entry, 'form-data');
  const addForm = document.createElement('button');
  addForm.type = 'button';
  addForm.className = 'secondary add-param-btn';
  addForm.textContent = '+ Add Field';
  addForm.addEventListener('click', () => {
    bodyEntryRow(formList, {}, 'form-data');
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });
  formPanel.appendChild(addForm);

  const urlencodedPanel = addPanel('x-www-form-urlencoded');
  const urlencodedList = document.createElement('div');
  urlencodedList.id = 'urlencoded-list';
  urlencodedList.className = 'param-list';
  urlencodedPanel.appendChild(urlencodedList);
  const urlencodedEntries = body && body.type === 'x-www-form-urlencoded'
    ? (Array.isArray(body.content) ? body.content : (typeof body.content === 'string' && body.content
        ? body.content.split('&').map((pair) => {
            const parts = pair.split('=');
            return { key: decodeURIComponent(parts[0] || ''), value: decodeURIComponent(parts[1] || ''), enabled: true };
          }).filter((entry) => entry.key)
        : []))
    : [];
  for (const entry of urlencodedEntries) bodyEntryRow(urlencodedList, entry, 'urlencoded');
  const addUrlencoded = document.createElement('button');
  addUrlencoded.type = 'button';
  addUrlencoded.className = 'secondary add-param-btn';
  addUrlencoded.textContent = '+ Add Field';
  addUrlencoded.addEventListener('click', () => {
    bodyEntryRow(urlencodedList, {}, 'urlencoded');
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });
  urlencodedPanel.appendChild(addUrlencoded);

  const rawPanel = addPanel('raw');
  const rawContent = body && body.type === 'raw'
    ? (typeof body.content === 'string' ? body.content : (body.content == null ? '' : JSON.stringify(body.content, null, 2)))
    : '';
  let rawContainer = null;
  let rawTextarea = null;
  const ensureRawEditor = () => {
    if (rawTextarea) return;
    rawContainer = document.createElement('div');
    rawContainer.className = 'body-raw-editor';
    rawTextarea = mountMonacoEditor(rawContainer, 'body-editor', rawContent, bodyRawLanguage(formatSelect.value), null);
    attachCompletion(rawTextarea, bodyCompletionProvider(detail));
    rawPanel.appendChild(rawContainer);
  };

  const binaryPanel = addPanel('binary');
  const binaryUpload = document.createElement('div');
  binaryUpload.className = 'binary-upload';
  const binaryInput = document.createElement('input');
  binaryInput.type = 'file';
  binaryInput.id = 'binary-file-input';
  binaryInput.hidden = true;
  const binarySelect = document.createElement('button');
  binarySelect.type = 'button';
  binarySelect.id = 'select-file-btn';
  binarySelect.className = 'secondary';
  binarySelect.textContent = 'Select File';
  const binaryName = document.createElement('span');
  binaryName.id = 'selected-file-name';
  binaryName.className = 'file-name';
  binaryName.textContent = body && body.type === 'binary' && typeof body.content === 'string' && body.content
    ? body.content
    : 'No file selected';
  binarySelect.addEventListener('click', () => binaryInput.click());
  binaryInput.addEventListener('change', () => {
    if (!binaryInput.files || !binaryInput.files.length) return;
    binaryName.textContent = binaryInput.files[0].name;
  });
  binaryUpload.append(binaryInput, binarySelect, binaryName);
  binaryPanel.appendChild(binaryUpload);

  const graphqlPanel = addPanel('graphql');
  let graphqlReady = false;
  const ensureGraphql = () => {
    if (graphqlReady) return;
    graphqlReady = true;
    const graphqlContent = body && body.type === 'graphql' && body.content && typeof body.content === 'object'
      ? body.content
      : {};
    const graphqlContainer = document.createElement('div');
    graphqlContainer.className = 'scripts-tabs-container';
    graphqlContainer.style.height = '320px';
    const graphqlTabs = document.createElement('div');
    graphqlTabs.className = 'script-tabs-vertical';
    const queryTab = document.createElement('button');
    queryTab.type = 'button';
    queryTab.className = 'script-tab-vertical active';
    queryTab.innerHTML = '<span class="script-tab-icon">\u27e8</span><span class="script-tab-label">Query</span>';
    const variablesTab = document.createElement('button');
    variablesTab.type = 'button';
    variablesTab.className = 'script-tab-vertical';
    variablesTab.innerHTML = '<span class="script-tab-icon">{}</span><span class="script-tab-label">Variables</span>';
    graphqlTabs.append(queryTab, variablesTab);
    const graphqlPanels = document.createElement('div');
    graphqlPanels.className = 'script-panels';
    const queryPanel = document.createElement('div');
    queryPanel.className = 'script-tab-panel active';
    const variablesPanel = document.createElement('div');
    variablesPanel.className = 'script-tab-panel';
    const queryInitial = typeof graphqlContent.query === 'string' ? graphqlContent.query : '';
    const variablesInitial = typeof graphqlContent.variables === 'string'
      ? graphqlContent.variables
      : (graphqlContent.variables ? JSON.stringify(graphqlContent.variables, null, 2) : '');
    const queryTextarea = mountMonacoEditor(queryPanel, 'graphql-query-editor', queryInitial, 'graphql', null);
    const variablesTextarea = mountMonacoEditor(variablesPanel, 'graphql-variables-editor', variablesInitial, 'json', null);
    attachCompletion(queryTextarea, bodyCompletionProvider(detail));
    attachCompletion(variablesTextarea, bodyCompletionProvider(detail));
    graphqlPanels.append(queryPanel, variablesPanel);
    graphqlContainer.append(graphqlTabs, graphqlPanels);
    graphqlPanel.appendChild(graphqlContainer);
    const activateGraphql = (which) => {
      queryTab.classList.toggle('active', which === 'query');
      variablesTab.classList.toggle('active', which === 'variables');
      queryPanel.classList.toggle('active', which === 'query');
      variablesPanel.classList.toggle('active', which === 'variables');
    };
    queryTab.addEventListener('click', () => activateGraphql('query'));
    variablesTab.addEventListener('click', () => activateGraphql('variables'));
  };

  const show = (type) => {
    for (const name of Object.keys(panels)) {
      panels[name].classList.toggle('active', name === type);
    }
    formatSelector.style.display = type === 'raw' ? 'flex' : 'none';
    if (type === 'raw') ensureRawEditor();
    if (type === 'graphql') ensureGraphql();
  };
  selector.querySelectorAll('input[name="body-type"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (radio.checked) show(radio.value);
    });
  });
  formatSelect.addEventListener('change', () => {
    const editor = rawContainer ? rawContainer.__monacoEditor : null;
    const model = editor && editor.getModel ? editor.getModel() : null;
    if (model && window.monaco && window.monaco.editor && window.monaco.editor.setModelLanguage) {
      window.monaco.editor.setModelLanguage(model, bodyRawLanguage(formatSelect.value));
    }
  });

  box.append(selector, content);
  show(currentType);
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
  pane('body', (box) => renderBodyPane(box, detail));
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
    collectionId: detail.collectionId || state.collectionId,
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
    collectionId: data.collectionId || state.collectionId,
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
