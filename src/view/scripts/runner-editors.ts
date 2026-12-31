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
    const operationName = typeof state.graphqlOperationName === 'string' ? state.graphqlOperationName : '';
    return {
      type,
      content: {
        query: query ? query.value : '',
        variables: variables ? variables.value : '',
        ...(operationName ? { operationName } : {}),
      },
    };
  }
  return null;
}

function currentRequestType() {
  const value = $('request-type-select') ? $('request-type-select').value : 'http';
  return value === 'websocket' || value === 'socketio' ? 'websocket' : 'http';
}

function currentWebSocketProtocol() {
  const value = $('request-type-select') ? $('request-type-select').value : 'http';
  return value === 'socketio' ? 'socketio' : 'websocket';
}

function setRequestTabVisible(name, visible) {
  const button = document.querySelector('#request-tabs button[data-tab="' + name + '"]');
  if (!button) return false;
  button.hidden = !visible;
  button.classList.toggle('ws-hidden', !visible);
  return true;
}

function setResponseTabVisible(name, visible) {
  const button = document.querySelector('#response-tabs button[data-tab="' + name + '"]');
  if (!button) return;
  button.hidden = !visible;
}

function activateRequestTab(name) {
  state.tab = name;
  document.querySelectorAll('#request-tabs button').forEach((candidate) => {
    candidate.classList.toggle('active', candidate.dataset.tab === name);
  });
  document.querySelectorAll('#editor .pane').forEach((pane) => {
    const active = pane.dataset.pane === name;
    pane.style.display = active ? (pane.classList.contains('schema-tab-content') ? 'flex' : 'block') : 'none';
  });
  if (name === 'scripts') {
    const box = document.querySelector('#editor .pane[data-pane="scripts"]');
    if (box && box.dataset.built !== '1' && typeof box._buildScriptsPane === 'function') box._buildScriptsPane();
  }
  const schemaHost = document.querySelector('#editor .pane[data-pane="' + name + '"] .schema-editor-wrapper');
  const schemaEditor = schemaHost && schemaHost.__monacoEditor;
  if (schemaEditor && typeof schemaEditor.layout === 'function') {
    setTimeout(() => schemaEditor.layout(), 0);
  }
}

function applyWsProtocolUi(protocol) {
  const socketio = protocol === 'socketio';
  const fields = $('ws-socketio-fields');
  if (fields) fields.hidden = !socketio;
  const listeners = $('ws-listeners-section');
  if (listeners) listeners.hidden = !socketio;
  const subprotocols = $('ws-subprotocols-field');
  if (subprotocols) subprotocols.hidden = socketio;
  document.querySelectorAll('#ws-message-list .ws-message-row').forEach((row) => {
    const socketioFields = row.querySelector('.ws-msg-socketio');
    if (socketioFields) socketioFields.hidden = !socketio;
  });
}

function applyRequestTypeUi(type, protocol) {
  const isWebSocket = type === 'websocket';
  const method = $('method-editor');
  if (method) {
    method.disabled = isWebSocket;
    method.hidden = isWebSocket;
  }
  const url = $('url-editor');
  if (url) {
    url.placeholder = isWebSocket
      ? 'wss://example.com/socket or {{baseUrl}}/socket'
      : 'Enter request URL or path';
  }
  const schemasHidden = isWebSocket || Boolean(state.suiteRequest);
  setRequestTabVisible('body', !isWebSocket);
  setRequestTabVisible('scripts', !isWebSocket);
  setRequestTabVisible('body-schema', !schemasHidden);
  setRequestTabVisible('response-schema', !schemasHidden);
  setRequestTabVisible('messages', isWebSocket);
  setResponseTabVisible('frames', isWebSocket);
  if (isWebSocket) {
    if (state.tab === 'body' || state.tab === 'scripts' || state.tab === 'body-schema' || state.tab === 'response-schema') activateRequestTab('messages');
    if (['body', 'headers', 'cookies', 'sent-request', 'tests'].includes(state.responseTab)) {
      state.responseTab = 'frames';
    }
  } else {
    if (state.tab === 'messages') activateRequestTab('params');
    if (state.tab === 'body-schema' || state.tab === 'response-schema') activateRequestTab('params');
    if (state.responseTab === 'frames') state.responseTab = 'body';
  }
  applyWsProtocolUi(protocol);
}

function onRequestTypeChange() {
  const value = $('request-type-select').value;
  const type = value === 'http' ? 'http' : 'websocket';
  const protocol = value === 'socketio' ? 'socketio' : 'websocket';
  if (state.detail) {
    state.detail.requestType = type;
    if (type === 'websocket') {
      state.detail.websocket = state.detail.websocket || {};
      state.detail.websocket.protocol = protocol;
      state.detail.method = 'GET';
    }
  }
  applyRequestTypeUi(type, protocol);
  if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
}

function wsMessageRow(container, draft, protocol) {
  const message = draft || {};
  const row = document.createElement('div');
  row.className = 'ws-message-row';
  row.dataset.draftId = message.id || ('draft-' + (container.children.length + 1));

  const head = document.createElement('div');
  head.className = 'ws-message-head';

  const enabled = document.createElement('input');
  enabled.type = 'checkbox';
  enabled.className = 'ws-msg-enabled';
  enabled.checked = message.enabled !== false;
  enabled.title = 'Send this message';

  const name = document.createElement('input');
  name.type = 'text';
  name.className = 'ws-msg-name';
  name.placeholder = 'Message name';
  name.value = typeof message.name === 'string' ? message.name : '';

  const type = document.createElement('select');
  type.className = 'ws-msg-type';
  for (const value of ['text', 'binary']) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value === 'binary' ? 'Binary' : 'Text';
    type.appendChild(option);
  }
  type.value = message.type === 'binary' ? 'binary' : 'text';

  const format = document.createElement('select');
  format.className = 'ws-msg-format';
  for (const value of ['text', 'json', 'xml', 'html', 'binary']) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value === 'binary' ? 'Binary' : value.toUpperCase();
    format.appendChild(option);
  }
  format.value = ['text', 'json', 'xml', 'html', 'binary'].includes(message.format)
    ? message.format
    : (type.value === 'binary' ? 'binary' : 'text');

  const encoding = document.createElement('select');
  encoding.className = 'ws-msg-encoding';
  for (const value of ['base64', 'hex']) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value === 'hex' ? 'Hex' : 'Base64';
    encoding.appendChild(option);
  }
  encoding.value = message.encoding === 'hex' ? 'hex' : 'base64';

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'secondary ws-msg-remove';
  remove.title = 'Remove saved message';
  remove.textContent = '×';
  remove.addEventListener('click', () => {
    row.remove();
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });

  head.append(enabled, name, type, format, encoding, remove);

  const data = document.createElement('textarea');
  data.className = 'ws-msg-data';
  data.rows = 3;
  data.placeholder = type.value === 'binary' ? 'Encoded binary payload (base64 or hex)' : 'Message payload';
  data.value = typeof message.data === 'string' ? message.data : '';

  const socketio = document.createElement('div');
  socketio.className = 'ws-msg-socketio';
  const event = document.createElement('input');
  event.type = 'text';
  event.className = 'ws-msg-event';
  event.placeholder = 'message';
  event.value = typeof message.event === 'string' ? message.event : '';
  const args = document.createElement('input');
  args.type = 'text';
  args.className = 'ws-msg-args';
  args.placeholder = 'Comma-separated or JSON array';
  args.value = Array.isArray(message.args) ? message.args.join(', ') : '';
  const ackLabel = document.createElement('label');
  ackLabel.className = 'ws-ack-toggle';
  const ack = document.createElement('input');
  ack.type = 'checkbox';
  ack.className = 'ws-msg-ack';
  ack.checked = message.ack === true;
  ackLabel.append(ack, document.createTextNode(' Request ack'));
  const eventLabel = document.createElement('label');
  eventLabel.className = 'ws-inline-field';
  eventLabel.append(document.createTextNode('Event '), event);
  const argsLabel = document.createElement('label');
  argsLabel.className = 'ws-inline-field';
  argsLabel.append(document.createTextNode('Additional args '), args);
  socketio.append(eventLabel, argsLabel, ackLabel);
  socketio.hidden = protocol !== 'socketio';

  const syncType = () => {
    const binary = type.value === 'binary';
    format.disabled = binary;
    if (binary) format.value = 'binary';
    encoding.hidden = !binary;
    data.placeholder = binary ? 'Encoded binary payload (base64 or hex)' : 'Message payload';
  };
  type.addEventListener('change', syncType);
  syncType();

  row.append(head, data, socketio);
  container.appendChild(row);
  return row;
}

function wsListenerRow(container, listener) {
  const entry = listener || {};
  const row = document.createElement('div');
  row.className = 'ws-listener-row';
  row.dataset.listenerId = entry.id || ('listener-' + (container.children.length + 1));
  const enabled = document.createElement('input');
  enabled.type = 'checkbox';
  enabled.className = 'ws-listener-enabled';
  enabled.checked = entry.enabled !== false;
  const name = document.createElement('input');
  name.type = 'text';
  name.className = 'ws-listener-name';
  name.placeholder = 'event name';
  name.value = typeof entry.name === 'string' ? entry.name : '';
  const description = document.createElement('input');
  description.type = 'text';
  description.className = 'ws-listener-description';
  description.placeholder = 'description (optional)';
  description.value = typeof entry.description === 'string' ? entry.description : '';
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'secondary ws-msg-remove';
  remove.textContent = '×';
  remove.addEventListener('click', () => {
    row.remove();
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });
  row.append(enabled, name, description, remove);
  container.appendChild(row);
  return row;
}

function wsNumber(id, label, value, hintText, min) {
  const row = document.createElement('label');
  row.className = 'setting-row';
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.id = id;
  input.type = 'number';
  input.min = String(min === undefined ? 0 : min);
  input.value = value === undefined || value === null ? '' : String(value);
  row.append(name, input);
  if (hintText) {
    const hintTextNode = document.createElement('span');
    hintTextNode.className = 'hint';
    hintTextNode.textContent = hintText;
    row.appendChild(hintTextNode);
  }
  return row;
}

function renderMessagesPane(box, detail) {
  hint(box, 'WebSocket requests connect once, send the enabled saved messages in order, collect inbound frames for the response timeout, then close.');
  const websocket = detail.websocket && typeof detail.websocket === 'object' ? detail.websocket : {};
  const settings = websocket.settings && typeof websocket.settings === 'object' ? websocket.settings : {};
  const socketio = websocket.socketio && typeof websocket.socketio === 'object' ? websocket.socketio : {};
  const protocol = currentWebSocketProtocol();

  const subprotocolsField = document.createElement('label');
  subprotocolsField.id = 'ws-subprotocols-field';
  subprotocolsField.className = 'setting-row';
  const subprotocolsLabel = document.createElement('span');
  subprotocolsLabel.textContent = 'Subprotocols';
  const subprotocols = document.createElement('input');
  subprotocols.id = 'ws-subprotocols';
  subprotocols.type = 'text';
  subprotocols.placeholder = 'Comma-separated, e.g. chat, json';
  subprotocols.value = Array.isArray(websocket.subprotocols) ? websocket.subprotocols.join(', ') : '';
  subprotocolsField.append(subprotocolsLabel, subprotocols);
  box.appendChild(subprotocolsField);

  const socketioFields = document.createElement('div');
  socketioFields.id = 'ws-socketio-fields';
  socketioFields.className = 'ws-grid';
  const namespace = document.createElement('input');
  namespace.id = 'ws-namespace';
  namespace.value = typeof socketio.namespace === 'string' ? socketio.namespace : '/';
  const handshakePath = document.createElement('input');
  handshakePath.id = 'ws-handshake-path';
  handshakePath.value = typeof socketio.handshakePath === 'string' ? socketio.handshakePath : '/socket.io';
  const clientVersion = document.createElement('select');
  clientVersion.id = 'ws-client-version';
  for (const value of ['4', '3', '2']) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = 'v' + value;
    clientVersion.appendChild(option);
  }
  clientVersion.value = typeof socketio.clientVersion === 'string' ? socketio.clientVersion : '4';
  const transports = document.createElement('select');
  transports.id = 'ws-transports';
  for (const [value, label] of [['websocket', 'WebSocket only'], ['websocket,polling', 'WebSocket + polling']]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    transports.appendChild(option);
  }
  transports.value = Array.isArray(socketio.transports) && socketio.transports.length > 1
    ? 'websocket,polling'
    : 'websocket';
  const auth = document.createElement('textarea');
  auth.id = 'ws-auth';
  auth.rows = 3;
  auth.placeholder = '{"token":"..."}';
  auth.value = typeof socketio.auth === 'string' ? socketio.auth : '';
  socketioFields.append(
    fieldWrap('Namespace', namespace),
    fieldWrap('Handshake path', handshakePath),
    fieldWrap('Client version', clientVersion),
    fieldWrap('Transports', transports),
    fieldWrap('Auth payload (JSON)', auth),
  );
  socketioFields.hidden = protocol !== 'socketio';
  box.appendChild(socketioFields);

  const listenersSection = document.createElement('div');
  listenersSection.id = 'ws-listeners-section';
  listenersSection.className = 'panel-section';
  const listenersTitle = document.createElement('h4');
  listenersTitle.textContent = 'Event listeners';
  const listenerList = document.createElement('div');
  listenerList.id = 'ws-listener-list';
  listenerList.className = 'param-list';
  for (const listener of Array.isArray(socketio.listeners) ? socketio.listeners : []) {
    wsListenerRow(listenerList, listener);
  }
  const addListener = document.createElement('button');
  addListener.type = 'button';
  addListener.id = 'ws-add-listener';
  addListener.className = 'secondary add-param-btn';
  addListener.textContent = '+ Add event';
  addListener.addEventListener('click', () => {
    wsListenerRow(listenerList, {});
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });
  listenersSection.append(listenersTitle, listenerList, addListener);
  listenersSection.hidden = protocol !== 'socketio';
  box.appendChild(listenersSection);

  const messagesTitle = document.createElement('h4');
  messagesTitle.textContent = 'Saved messages';
  box.appendChild(messagesTitle);
  const messageList = document.createElement('div');
  messageList.id = 'ws-message-list';
  messageList.className = 'ws-message-list';
  const messages = Array.isArray(websocket.messages) ? websocket.messages : [];
  for (const message of messages) wsMessageRow(messageList, message, protocol);
  box.appendChild(messageList);
  const addMessage = document.createElement('button');
  addMessage.type = 'button';
  addMessage.id = 'ws-add-message';
  addMessage.className = 'secondary add-param-btn';
  addMessage.textContent = '+ Add message';
  addMessage.addEventListener('click', () => {
    wsMessageRow(messageList, {}, currentWebSocketProtocol());
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });
  box.appendChild(addMessage);

  const settingsSection = document.createElement('div');
  settingsSection.className = 'panel-section ws-connection-settings';
  const settingsTitle = document.createElement('h4');
  settingsTitle.textContent = 'Connection settings';
  settingsSection.appendChild(settingsTitle);
  settingsSection.append(
    wsNumber('ws-setting-handshake-timeout', 'Handshake timeout (ms)', settings.handshakeTimeout === undefined ? 30000 : settings.handshakeTimeout, 'Default 30000.', 0),
    wsNumber('ws-setting-response-timeout', 'Collect frames for (ms)', settings.responseTimeout === undefined ? 1000 : settings.responseTimeout, 'Inbound frames are captured for this long after the saved messages are sent. 0 closes immediately.', 0),
    wsNumber('ws-setting-reconnect-attempts', 'Reconnect attempts', settings.reconnectionAttempts === undefined ? 5 : settings.reconnectionAttempts, 'Maximum automatic reconnect attempts.', 0),
    wsNumber('ws-setting-reconnect-interval', 'Reconnect interval (ms)', settings.reconnectionInterval === undefined ? 5000 : settings.reconnectionInterval, 'Delay between reconnect attempts.', 0),
    wsNumber('ws-setting-max-message-size', 'Max message size (MB)', settings.maxMessageSizeMb === undefined ? 0 : settings.maxMessageSizeMb, '0 means unlimited.', 0),
  );
  box.appendChild(settingsSection);
  applyWsProtocolUi(protocol);
}

function fieldWrap(labelText, control) {
  const label = document.createElement('label');
  label.className = 'ws-field';
  const span = document.createElement('span');
  span.textContent = labelText;
  label.append(span, control);
  return label;
}

function collectWebSocketConfig() {
  const protocol = currentWebSocketProtocol();
  const prior = state.detail && state.detail.websocket && typeof state.detail.websocket === 'object'
    ? state.detail.websocket
    : {};
  const config = { protocol };
  const subprotocolsText = $('ws-subprotocols') ? $('ws-subprotocols').value : '';
  const subprotocols = subprotocolsText.split(',').map((entry) => entry.trim()).filter(Boolean);
  if (subprotocols.length) config.subprotocols = subprotocols;

  const messages = [];
  document.querySelectorAll('#ws-message-list .ws-message-row').forEach((row, index) => {
    const type = row.querySelector('.ws-msg-type').value === 'binary' ? 'binary' : 'text';
    const format = row.querySelector('.ws-msg-format').value || (type === 'binary' ? 'binary' : 'text');
    const message = {
      id: row.dataset.draftId || ('draft-' + (index + 1)),
      type,
      format,
      data: row.querySelector('.ws-msg-data').value || '',
      enabled: row.querySelector('.ws-msg-enabled').checked,
    };
    const name = row.querySelector('.ws-msg-name').value.trim();
    if (name) message.name = name;
    if (type === 'binary') {
      message.encoding = row.querySelector('.ws-msg-encoding').value === 'hex' ? 'hex' : 'base64';
    }
    if (protocol === 'socketio') {
      const event = row.querySelector('.ws-msg-event').value.trim();
      if (event) message.event = event;
      const argsText = row.querySelector('.ws-msg-args').value.trim();
      if (argsText) {
        if (argsText.startsWith('[')) {
          try {
            const parsed = JSON.parse(argsText);
            if (Array.isArray(parsed)) message.args = parsed.map((entry) => String(entry));
          } catch (error) { /* keep raw args out of the payload */ }
        } else {
          message.args = argsText.split(',').map((entry) => entry.trim()).filter(Boolean);
        }
      }
      if (row.querySelector('.ws-msg-ack').checked) message.ack = true;
    }
    messages.push(message);
  });
  config.messages = messages;

  const settings = {};
  const numeric = [
    ['handshakeTimeout', 'ws-setting-handshake-timeout'],
    ['responseTimeout', 'ws-setting-response-timeout'],
    ['reconnectionAttempts', 'ws-setting-reconnect-attempts'],
    ['reconnectionInterval', 'ws-setting-reconnect-interval'],
    ['maxMessageSizeMb', 'ws-setting-max-message-size'],
  ];
  for (const [key, id] of numeric) {
    const input = $(id);
    if (!input || input.value === '') continue;
    const value = Number(input.value);
    if (Number.isFinite(value) && value >= 0) settings[key] = value;
  }
  config.settings = settings;

  if (protocol === 'socketio') {
    const socketio = {};
    if ($('ws-client-version')) socketio.clientVersion = $('ws-client-version').value || '4';
    if ($('ws-handshake-path')) socketio.handshakePath = $('ws-handshake-path').value.trim() || '/socket.io';
    if ($('ws-namespace')) socketio.namespace = $('ws-namespace').value.trim() || '/';
    if ($('ws-auth')) socketio.auth = $('ws-auth').value;
    if ($('ws-transports')) {
      socketio.transports = $('ws-transports').value.split(',').map((entry) => entry.trim()).filter(Boolean);
    }
    const listeners = [];
    document.querySelectorAll('#ws-listener-list .ws-listener-row').forEach((row, index) => {
      const name = row.querySelector('.ws-listener-name').value.trim();
      if (!name) return;
      const listener = {
        id: row.dataset.listenerId || ('listener-' + (index + 1)),
        name,
        enabled: row.querySelector('.ws-listener-enabled').checked,
      };
      const description = row.querySelector('.ws-listener-description').value.trim();
      if (description) listener.description = description;
      listeners.push(listener);
    });
    socketio.listeners = listeners;
    config.socketio = socketio;
  } else if (prior.socketio) {
    config.socketio = prior.socketio;
  }
  if (Array.isArray(prior.frameHistory)) config.frameHistory = prior.frameHistory;
  return config;
}

function extractGraphqlOperations(document) {
  const operations = [];
  const lines = String(document || '').split('\\n');
  const operationRegex = /^\\s*(query|mutation|subscription)\\s+(\\w+)/;
  for (const line of lines) {
    const match = line.match(operationRegex);
    if (match) operations.push({ type: match[1], name: match[2] });
  }
  if (operations.length === 0) {
    const trimmed = String(document || '').trim();
    if (trimmed.startsWith('{')) operations.push({ type: 'query', name: '(anonymous)' });
  }
  return operations;
}

function setGraphqlStatus(text, kind) {
  const status = $('graphql-schema-status');
  if (!status) return;
  status.textContent = text || '';
  status.classList.toggle('error', kind === 'error');
  status.classList.toggle('ok', kind === 'ok');
}

function updateGraphqlOperationSelect() {
  const select = $('graphql-operation-select');
  const editor = $('graphql-query-editor');
  if (!select || !editor) return;
  const operations = extractGraphqlOperations(editor.value || '');
  select.innerHTML = '<option value="">All operations</option>';
  for (const operation of operations) {
    const option = document.createElement('option');
    option.value = operation.name;
    option.textContent = operation.type + ' ' + operation.name;
    select.appendChild(option);
  }
  select.hidden = operations.length <= 1;
  if (state.graphqlOperationName && operations.some((operation) => operation.name === state.graphqlOperationName)) {
    select.value = state.graphqlOperationName;
  } else {
    select.value = '';
  }
}

function collectGraphqlSchemaNames(schema) {
  const names = new Set();
  const types = schema && schema.types ? schema.types : {};
  for (const [name, type] of Object.entries(types)) {
    names.add(name);
    for (const field of (type && Array.isArray(type.fields) ? type.fields : [])) names.add(field.name);
    for (const field of (type && Array.isArray(type.inputFields) ? type.inputFields : [])) names.add(field.name);
  }
  return Array.from(names).filter(Boolean);
}

function renderGraphqlTypeTree(schema) {
  const tree = $('graphql-type-tree');
  if (!tree) return;
  tree.innerHTML = '';
  const types = schema && schema.types ? schema.types : {};
  const names = Object.keys(types).sort();
  if (!names.length) {
    tree.innerHTML = '<p class="muted">No types in the fetched schema.</p>';
    return;
  }
  for (const name of names) {
    const type = types[name] || {};
    const details = document.createElement('details');
    details.className = 'graphql-type';
    details.dataset.name = name;
    const summary = document.createElement('summary');
    const typeName = document.createElement('code');
    typeName.textContent = name;
    const kind = document.createElement('span');
    kind.className = 'muted';
    kind.textContent = ' ' + (type.kind || '');
    summary.append(typeName, kind);
    details.appendChild(summary);
    const fields = [
      ...(Array.isArray(type.fields) ? type.fields : []),
      ...(Array.isArray(type.inputFields) ? type.inputFields : []),
    ];
    for (const field of fields) {
      const fieldRow = document.createElement('div');
      fieldRow.className = 'graphql-field';
      const fieldName = document.createElement('code');
      fieldName.textContent = field.name;
      const fieldType = document.createElement('span');
      fieldType.className = 'muted';
      fieldType.textContent = ': ' + (field.type || '');
      fieldRow.append(fieldName, fieldType);
      details.appendChild(fieldRow);
    }
    for (const value of (Array.isArray(type.enumValues) ? type.enumValues : [])) {
      const enumRow = document.createElement('div');
      enumRow.className = 'graphql-field';
      const enumName = document.createElement('code');
      enumName.textContent = value.name;
      enumRow.appendChild(enumName);
      details.appendChild(enumRow);
    }
    tree.appendChild(details);
  }
}

function filterGraphqlTypeTree(query) {
  const needle = String(query || '').toLowerCase();
  document.querySelectorAll('#graphql-type-tree .graphql-type').forEach((node) => {
    node.hidden = Boolean(needle) && !String(node.dataset.name || '').toLowerCase().includes(needle);
  });
}

async function fetchGraphqlSchema() {
  const url = $('url-editor') ? $('url-editor').value.trim() : '';
  if (!url) {
    setGraphqlStatus('Enter a GraphQL endpoint URL first.', 'error');
    return;
  }
  const headers = paramCollectEnabled($('headers-editor') || document.createElement('div'));
  setGraphqlStatus('Fetching schema…', 'info');
  try {
    const data = await api('/api/graphql/schema', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url,
        headers,
        environment: $('environment') ? $('environment').value || undefined : undefined,
      }),
    });
    window.__graphqlSchemaNames = collectGraphqlSchemaNames(data.schema);
    window.__graphqlSchemaData = data.schema || null;
    if (window.HttpForgeCompletion && typeof window.HttpForgeCompletion.setHttpForgeGraphQLSchema === 'function') {
      window.HttpForgeCompletion.setHttpForgeGraphQLSchema(data.schema || null);
    }
    if (typeof window.__installHttpForgeMonacoCompletions === 'function') {
      window.__installHttpForgeMonacoCompletions();
    }
    renderGraphqlTypeTree(data.schema);
    const capabilities = [
      data.hasQuery ? 'query' : '',
      data.hasMutation ? 'mutation' : '',
      data.hasSubscription ? 'subscription' : '',
    ].filter(Boolean).join(' / ');
    setGraphqlStatus((data.typeCount || 0) + ' types' + (capabilities ? ' · ' + capabilities : ''), 'ok');
  } catch (error) {
    setGraphqlStatus(String(error && error.message ? error.message : error), 'error');
  }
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

  const graphqlToolbar = document.createElement('div');
  graphqlToolbar.id = 'graphql-toolbar';
  graphqlToolbar.className = 'graphql-toolbar';
  graphqlToolbar.hidden = currentType !== 'graphql';
  const graphqlFetch = document.createElement('button');
  graphqlFetch.type = 'button';
  graphqlFetch.id = 'graphql-fetch-schema';
  graphqlFetch.className = 'secondary';
  graphqlFetch.title = 'Fetch schema via introspection';
  graphqlFetch.textContent = '⟳ Fetch Schema';
  graphqlFetch.addEventListener('click', () => { fetchGraphqlSchema().catch(showError); });
  const graphqlOperationSelect = document.createElement('select');
  graphqlOperationSelect.id = 'graphql-operation-select';
  graphqlOperationSelect.title = 'Select operation to execute';
  graphqlOperationSelect.hidden = true;
  const allOperations = document.createElement('option');
  allOperations.value = '';
  allOperations.textContent = 'All operations';
  graphqlOperationSelect.appendChild(allOperations);
  graphqlOperationSelect.addEventListener('change', () => {
    state.graphqlOperationName = graphqlOperationSelect.value;
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });
  const graphqlStatus = document.createElement('span');
  graphqlStatus.id = 'graphql-schema-status';
  graphqlStatus.className = 'graphql-status';
  const graphqlToggle = document.createElement('button');
  graphqlToggle.type = 'button';
  graphqlToggle.id = 'graphql-toggle-explorer';
  graphqlToggle.className = 'secondary';
  graphqlToggle.title = 'Toggle Schema Explorer';
  graphqlToggle.textContent = '📖';
  graphqlToggle.addEventListener('click', () => {
    const explorer = $('graphql-explorer');
    if (explorer) explorer.hidden = !explorer.hidden;
  });
  graphqlToolbar.append(graphqlFetch, graphqlOperationSelect, graphqlStatus, graphqlToggle);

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
  let rawContent = body && body.type === 'raw'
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
    queryTab.innerHTML = '<span class="script-tab-icon">\u27e9</span><span class="script-tab-label">Query</span>';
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
    if (typeof graphqlContent.operationName === 'string') {
      state.graphqlOperationName = graphqlContent.operationName;
    }
    const queryTextarea = mountMonacoEditor(queryPanel, 'graphql-query-editor', queryInitial, 'graphql', null);
    const variablesTextarea = mountMonacoEditor(variablesPanel, 'graphql-variables-editor', variablesInitial, 'json', null);
    attachCompletion(queryTextarea, graphqlCompletionProvider());
    attachCompletion(variablesTextarea, bodyCompletionProvider(detail));
    const explorer = document.createElement('div');
    explorer.id = 'graphql-explorer';
    explorer.className = 'graphql-explorer';
    explorer.hidden = true;
    const explorerHeader = document.createElement('div');
    explorerHeader.className = 'graphql-explorer-header';
    const typeSearch = document.createElement('input');
    typeSearch.type = 'search';
    typeSearch.id = 'graphql-type-search';
    typeSearch.placeholder = 'Search types...';
    typeSearch.addEventListener('input', () => filterGraphqlTypeTree(typeSearch.value));
    const explorerClose = document.createElement('button');
    explorerClose.type = 'button';
    explorerClose.className = 'secondary';
    explorerClose.textContent = '×';
    explorerClose.title = 'Close explorer';
    explorerClose.addEventListener('click', () => { explorer.hidden = true; });
    explorerHeader.append(typeSearch, explorerClose);
    const typeTree = document.createElement('div');
    typeTree.id = 'graphql-type-tree';
    typeTree.className = 'graphql-type-tree';
    explorer.append(explorerHeader, typeTree);
    queryPanel.appendChild(explorer);
    queryTextarea.addEventListener('input', () => updateGraphqlOperationSelect());
    graphqlPanels.append(queryPanel, variablesPanel);
    graphqlContainer.append(graphqlTabs, graphqlPanels);
    graphqlPanel.appendChild(graphqlContainer);
    // The toolbar select and the query editor are looked up by id, so populate
    // the operation list only after the editors are attached to the document.
    updateGraphqlOperationSelect();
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
    graphqlToolbar.hidden = type !== 'graphql';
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

  box.append(selector, graphqlToolbar, content);
  show(currentType);

  box._applyExampleBody = (value) => {
    rawContent = typeof value === 'string' ? value : String(value == null ? '' : value);
    const rawRadio = selector.querySelector('input[name="body-type"][value="raw"]');
    if (rawRadio) rawRadio.checked = true;
    formatSelect.value = 'json';
    show('raw');
    const rawEditor = rawContainer ? rawContainer.__monacoEditor : null;
    const rawModel = rawEditor && rawEditor.getModel ? rawEditor.getModel() : null;
    if (rawModel && window.monaco && window.monaco.editor && window.monaco.editor.setModelLanguage) {
      window.monaco.editor.setModelLanguage(rawModel, 'json');
    }
    if (rawTextarea) rawTextarea.value = rawContent;
    if (rawContainer && rawContainer.__monacoEditor) rawContainer.__monacoEditor.setValue(rawContent);
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  };
}

function schemaSetStatus(id, text, type) {
  const el = document.getElementById(id);
  if (!el) return;
  el.className = 'schema-status' + (type ? ' ' + type : '');
  el.textContent = text;
  if (el.__schemaTimer) clearTimeout(el.__schemaTimer);
  if (text) {
    el.__schemaTimer = setTimeout(() => {
      el.className = 'schema-status';
      el.textContent = '';
    }, 5000);
  }
}

function currentSchemaTarget() {
  const detail = state.detail;
  if (!detail || !detail.id || !state.collectionId) return null;
  return { collectionId: state.collectionId, requestId: detail.id };
}

function renderBodySchemaPane(box, detail) {
  box.classList.add('schema-tab-content');
  const toolbar = document.createElement('div');
  toolbar.className = 'schema-toolbar';
  const makeButton = (id, title, text) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = id;
    button.className = 'secondary small';
    button.title = title;
    button.textContent = text;
    return button;
  };
  const inferButton = makeButton('infer-body-schema-btn', 'Infer schema from current request body', 'Infer from Body');
  const generateButton = makeButton('generate-example-body-btn', 'Generate example body from schema', 'Generate Example');
  const validateButton = makeButton('validate-body-btn', 'Validate body against schema', 'Validate Body');
  const status = document.createElement('span');
  status.id = 'body-schema-status';
  status.className = 'schema-status';
  toolbar.append(inferButton, generateButton, validateButton, status);

  const editorHost = document.createElement('div');
  editorHost.className = 'schema-editor-wrapper';
  const editor = mountMonacoEditor(editorHost, 'body-schema-editor', '', 'json', null);
  box.append(toolbar, editorHost);
  box.__schemaEditorHost = editorHost;

  const setValue = (value, suppress) => {
    editor.value = value;
    const instance = editorHost.__monacoEditor;
    if (!instance) return;
    if (suppress) editorHost.__suppressMonacoChange = true;
    if (instance.getValue() !== value) instance.setValue(value);
    if (suppress) editorHost.__suppressMonacoChange = false;
  };
  const getValue = () => {
    const instance = editorHost.__monacoEditor;
    return instance ? instance.getValue() : editor.value;
  };
  const applyBodySchema = (schema, suppress) => {
    setValue(schema ? JSON.stringify(schema, null, 2) : '', suppress !== false);
    const bodyTab = document.querySelector('#request-tabs button[data-tab="body"]');
    if (bodyTab) bodyTab.classList.toggle('has-schema', Boolean(schema));
  };
  const getBodySchema = () => {
    const value = getValue().trim();
    if (!value || value.startsWith('//')) return null;
    try { return JSON.parse(value); } catch { return null; }
  };
  box.__getBodySchema = getBodySchema;
  applyBodySchema(detail.bodySchema, true);

  const postSchema = (path, payload) => api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  inferButton.addEventListener('click', async () => {
    const target = currentSchemaTarget();
    if (!target) {
      schemaSetStatus('body-schema-status', 'Save request first', 'error');
      return;
    }
    schemaSetStatus('body-schema-status', 'Inferring…', 'info');
    try {
      const result = await postSchema('/api/schema/infer-body', {
        ...target,
        body: collectRequestBody() || { type: 'none' },
      });
      if (result && result.schema) {
        applyBodySchema(result.schema, false);
        if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
        schemaSetStatus('body-schema-status', 'Schema inferred', 'success');
      } else {
        schemaSetStatus('body-schema-status', 'Could not infer schema', 'error');
      }
    } catch (error) {
      schemaSetStatus('body-schema-status', String(error && error.message ? error.message : error), 'error');
    }
  });

  generateButton.addEventListener('click', async () => {
    const target = currentSchemaTarget();
    schemaSetStatus('body-schema-status', 'Generating…', 'info');
    try {
      const result = await postSchema('/api/schema/generate-example', {
        kind: 'body',
        collectionId: target ? target.collectionId : state.collectionId,
        requestId: target ? target.requestId : detail.id,
        bodySchema: getBodySchema(),
      });
      if (result && result.example) {
        const bodyPane = document.querySelector('#editor .pane[data-pane="body"]');
        if (bodyPane && typeof bodyPane._applyExampleBody === 'function') bodyPane._applyExampleBody(result.example);
        schemaSetStatus('body-schema-status', 'Example generated — applied to Body', 'success');
      } else {
        schemaSetStatus('body-schema-status', 'Could not generate example', 'error');
      }
    } catch (error) {
      schemaSetStatus('body-schema-status', String(error && error.message ? error.message : error), 'error');
    }
  });

  validateButton.addEventListener('click', async () => {
    const target = currentSchemaTarget();
    if (!target) {
      schemaSetStatus('body-schema-status', 'Save request first', 'error');
      return;
    }
    schemaSetStatus('body-schema-status', 'Validating…', 'info');
    try {
      const result = await postSchema('/api/schema/validate-body', {
        ...target,
        body: collectRequestBody() || { type: 'none' },
      });
      if (result && result.valid) {
        schemaSetStatus('body-schema-status', '✓ Body is valid', 'success');
      } else {
        const count = result && result.errors ? result.errors.length : 0;
        schemaSetStatus('body-schema-status', '✗ ' + count + ' validation error' + (count !== 1 ? 's' : ''), 'error');
      }
    } catch (error) {
      schemaSetStatus('body-schema-status', String(error && error.message ? error.message : error), 'error');
    }
  });
}

function renderResponseSchemaPane(box, detail) {
  box.classList.add('schema-tab-content');
  const toolbar = document.createElement('div');
  toolbar.className = 'schema-toolbar';
  const makeButton = (id, title, text) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = id;
    button.className = 'secondary small';
    button.title = title;
    button.textContent = text;
    return button;
  };
  const inferButton = makeButton('infer-response-schema-btn', 'Infer schema from response history', 'Infer from History');
  const captureButton = makeButton('capture-response-btn', 'Capture last response into schema', 'Capture Last Response');
  const generateButton = makeButton('generate-example-response-btn', 'Generate example from schema', 'Generate Example');
  const status = document.createElement('span');
  status.id = 'response-schema-status';
  status.className = 'schema-status';
  toolbar.append(inferButton, captureButton, generateButton, status);

  const statusTabs = document.createElement('div');
  statusTabs.className = 'schema-status-tabs';
  statusTabs.id = 'response-status-tabs';
  const editorHost = document.createElement('div');
  editorHost.className = 'schema-editor-wrapper';
  const editor = mountMonacoEditor(editorHost, 'response-schema-editor', '', 'json', null);
  box.append(toolbar, statusTabs, editorHost);
  box.__schemaEditorHost = editorHost;

  let responseSchemaData = {};
  let responseSchemaComponents = null;
  let activeStatusCode = null;
  statusTabs.__schemaData = responseSchemaData;

  const setValue = (value, suppress) => {
    editor.value = value;
    const instance = editorHost.__monacoEditor;
    if (!instance) return;
    if (suppress) editorHost.__suppressMonacoChange = true;
    if (instance.getValue() !== value) instance.setValue(value);
    if (suppress) editorHost.__suppressMonacoChange = false;
  };
  const getValue = () => {
    const instance = editorHost.__monacoEditor;
    return instance ? instance.getValue() : editor.value;
  };
  const captureActiveResponse = () => {
    if (!activeStatusCode) return;
    const value = getValue().trim();
    if (!value || value.startsWith('//')) return;
    try { responseSchemaData[activeStatusCode] = JSON.parse(value); } catch { /* keep last valid */ }
  };
  const selectStatusCode = (code) => {
    activeStatusCode = code;
    statusTabs.querySelectorAll('.schema-status-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.status === code);
    });
    const entry = responseSchemaData[code];
    setValue(entry ? JSON.stringify(entry, null, 2) : '', true);
  };
  const applyResponseSchema = (schema, suppress) => {
    responseSchemaData = schema && schema.responses ? schema.responses : {};
    responseSchemaComponents = schema && schema.components ? schema.components : null;
    statusTabs.__schemaData = responseSchemaData;
    statusTabs.__schemaComponents = responseSchemaComponents;
    statusTabs.innerHTML = '';
    const codes = Object.keys(responseSchemaData).sort();
    if (codes.length === 0) {
      activeStatusCode = null;
      setValue('// No response schemas defined yet.\\n// Use "Infer from History" or "Capture Last Response" to create one.', suppress !== false);
      return;
    }
    codes.forEach((code) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'schema-status-tab';
      tab.dataset.status = code;
      tab.textContent = code;
      tab.addEventListener('click', () => {
        if (activeStatusCode === code) return;
        captureActiveResponse();
        selectStatusCode(code);
        if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
      });
      statusTabs.appendChild(tab);
    });
    selectStatusCode(codes[0]);
  };
  const getResponseSchema = () => {
    if (!activeStatusCode) return null;
    const value = getValue().trim();
    if (!value || value.startsWith('//')) return null;
    try {
      responseSchemaData[activeStatusCode] = JSON.parse(value);
      return {
        responses: responseSchemaData,
        ...(responseSchemaComponents ? { components: responseSchemaComponents } : {}),
      };
    } catch {
      return null;
    }
  };
  box.__getResponseSchema = getResponseSchema;
  applyResponseSchema(detail.responseSchema, true);

  const postSchema = (path, payload) => api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  inferButton.addEventListener('click', async () => {
    const target = currentSchemaTarget();
    if (!target) {
      schemaSetStatus('response-schema-status', 'Save request first', 'error');
      return;
    }
    schemaSetStatus('response-schema-status', 'Inferring…', 'info');
    try {
      const result = await postSchema('/api/schema/infer-response', target);
      if (result && result.schema) {
        applyResponseSchema(result.schema, false);
        if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
        schemaSetStatus('response-schema-status', 'Schema inferred', 'success');
      } else {
        schemaSetStatus('response-schema-status', 'Could not infer schema', 'error');
      }
    } catch (error) {
      schemaSetStatus('response-schema-status', String(error && error.message ? error.message : error), 'error');
    }
  });

  captureButton.addEventListener('click', async () => {
    const target = currentSchemaTarget();
    if (!target) {
      schemaSetStatus('response-schema-status', 'Save request first', 'error');
      return;
    }
    const response = state.response;
    const statusCode = response ? (response.status !== undefined ? response.status : response.statusCode) : undefined;
    if (!response || statusCode === undefined || statusCode === null || response.error) {
      schemaSetStatus('response-schema-status', 'No response to capture', 'error');
      return;
    }
    schemaSetStatus('response-schema-status', 'Capturing…', 'info');
    try {
      const result = await postSchema('/api/schema/capture-response', {
        ...target,
        response: { statusCode, body: response.body, headers: response.headers },
      });
      if (result && result.schema) {
        applyResponseSchema(result.schema, false);
        if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
        schemaSetStatus('response-schema-status', 'Schema inferred', 'success');
      } else {
        schemaSetStatus('response-schema-status', 'Could not infer schema', 'error');
      }
    } catch (error) {
      schemaSetStatus('response-schema-status', String(error && error.message ? error.message : error), 'error');
    }
  });

  generateButton.addEventListener('click', async () => {
    const target = currentSchemaTarget();
    const responseSchema = getResponseSchema();
    schemaSetStatus('response-schema-status', 'Generating…', 'info');
    try {
      const result = await postSchema('/api/schema/generate-example', {
        kind: 'response',
        collectionId: target ? target.collectionId : state.collectionId,
        requestId: target ? target.requestId : detail.id,
        responseSchema,
        statusCode: activeStatusCode,
      });
      if (result && result.example) {
        const bodyPane = document.querySelector('#editor .pane[data-pane="body"]');
        if (bodyPane && typeof bodyPane._applyExampleBody === 'function') bodyPane._applyExampleBody(result.example);
        schemaSetStatus('response-schema-status', 'Example generated — applied to Body', 'success');
      } else {
        schemaSetStatus('response-schema-status', 'Could not generate example', 'error');
      }
    } catch (error) {
      schemaSetStatus('response-schema-status', String(error && error.message ? error.message : error), 'error');
    }
  });
}

function collectMountedSchemas() {
  if (state.suiteRequest || currentRequestType() === 'websocket') return undefined;
  const bodyPane = document.querySelector('#editor .pane[data-pane="body-schema"]');
  const responsePane = document.querySelector('#editor .pane[data-pane="response-schema"]');
  if (!bodyPane && !responsePane) return undefined;
  const schemas = {};
  if (bodyPane && typeof bodyPane.__getBodySchema === 'function') schemas.bodySchema = bodyPane.__getBodySchema();
  if (responsePane && typeof responsePane.__getResponseSchema === 'function') schemas.responseSchema = responsePane.__getResponseSchema();
  return schemas;
}

function renderRequest() {
  const detail = state.detail;
  if (!detail) return;
  state.graphqlOperationName = '';
  const requestType = detail.requestType === 'websocket' ? 'websocket' : 'http';
  const protocol = detail.websocket && detail.websocket.protocol === 'socketio' ? 'socketio' : 'websocket';
  const requestTypeSelect = $('request-type-select');
  if (requestTypeSelect) requestTypeSelect.value = requestType === 'http' ? 'http' : protocol;
  const method = String(detail.method || 'GET').toUpperCase();
  $('method-editor').value = requestType === 'websocket' ? 'GET' : (METHODS.includes(method) ? method : 'GET');
  $('url-editor').value = detail.url;
  const authType = detail.auth ? detail.auth.type : undefined;
  $('request-meta').textContent = [
    state.suiteRequest ? '🔗 Suite request' : '',
    requestType === 'websocket' ? (protocol === 'socketio' ? 'Socket.IO' : 'WebSocket') : '',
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
    if (name === 'body') updateGraphqlOperationSelect();
  };
  const schemaPane = (name, build) => {
    const box = document.createElement('div');
    box.className = 'pane schema-tab-content';
    box.dataset.pane = name;
    box.style.display = state.tab === name ? 'flex' : 'none';
    build(box);
    editor.appendChild(box);
  };

  pane('params', (box) => {
    const queryTitle = document.createElement('h3');
    queryTitle.textContent = 'Query Parameters';
    box.appendChild(queryTitle);
    const kv = document.createElement('div'); kv.id = 'query-editor'; kv.className = 'param-editor';
    box.appendChild(kv); paramEditor(kv, detail.query || [], {
      type: 'query',
      addLabel: '+ Add Parameter',
      keyProvider: inputCompletionProvider('query-key'),
      valueProvider: inputCompletionProvider('query-value'),
    });

    const pathTitle = document.createElement('h3');
    pathTitle.textContent = 'Path Variables';
    box.appendChild(pathTitle);
    const pathKv = document.createElement('div'); pathKv.id = 'variables-editor'; pathKv.className = 'param-editor param-editor-path';
    box.appendChild(pathKv);
    paramEditor(pathKv, paramEntriesFromParams(detail.params || {}), {
      type: 'path',
      addLabel: '+ Add Path Variable',
      keyProvider: inputCompletionProvider('variable'),
      valueProvider: inputCompletionProvider('variable'),
    });
  });
  pane('headers', (box) => {
    const kv = document.createElement('div'); kv.id = 'headers-editor'; kv.className = 'param-editor';
    box.appendChild(kv); paramEditor(kv, detail.headers || [], {
      type: 'header',
      addLabel: '+ Add Header',
      keyProvider: inputCompletionProvider('header-key'),
      valueProvider: inputCompletionProvider('header-value'),
    });
  });
  pane('body', (box) => renderBodyPane(box, detail));
  schemaPane('body-schema', (box) => renderBodySchemaPane(box, detail));
  pane('auth', (box) => {
    hint(box, 'Request authorization. Changes are saved with the request.');
    authEditor(box, detail.auth, 'request');
  });

  const scriptsBox = document.createElement('div');
  scriptsBox.className = 'pane';
  scriptsBox.dataset.pane = 'scripts';
  scriptsBox.style.display = state.tab === 'scripts' ? 'block' : 'none';
  scriptsBox.style.height = 'calc(100% - 15px)';
  scriptsBox.dataset.built = '0';
  const buildScriptsPane = () => {
    if (scriptsBox.dataset.built === '1') return;
    scriptsBox.dataset.built = '1';
    hint(scriptsBox, 'Scripts run through the core pipeline. Completion: type or press Ctrl+Space.');
    const container = document.createElement('div');
    container.className = 'scripts-tabs-container';
    container.style.height = 'calc(100% - 60px)';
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

  pane('messages', (box) => renderMessagesPane(box, detail));

  schemaPane('response-schema', (box) => renderResponseSchemaPane(box, detail));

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

  applyRequestTypeUi(requestType, protocol);
  if (typeof applyHistorySidebarState === 'function') applyHistorySidebarState();
}

function renderWebSocketFrames(box, response) {
  const transcript = response && response.body && typeof response.body === 'object' ? response.body : null;
  const frames = transcript && Array.isArray(transcript.frames) ? transcript.frames : null;
  if (!frames) {
    box.innerHTML = '<p class="muted">No WebSocket frames were captured. Send the request to run the saved messages.</p>';
    return;
  }
  const rows = frames.map((frame, index) => {
    const payload = String(frame.data || '');
    return '<tr><td>' + (index + 1) + '</td><td>' + esc(frame.direction || '') + '</td><td>' + esc(frame.type || '') + '</td>'
      + '<td>' + esc(frame.event || '') + '</td><td>' + esc(frame.size ?? '') + '</td>'
      + '<td><pre>' + esc(payload) + '</pre></td></tr>';
  }).join('');
  const close = transcript.close
    ? '<p class="muted">Closed: ' + esc(transcript.close.code) + ' ' + esc(transcript.close.reason || '') + (transcript.close.wasClean ? ' (clean)' : '') + '</p>'
    : '';
  box.innerHTML = '<p class="muted">' + esc(transcript.protocol === 'socketio' ? 'Socket.IO' : 'WebSocket') + ' · ' + frames.length + ' frame(s)</p>'
    + '<table><thead><tr><th>#</th><th>Direction</th><th>Type</th><th>Event</th><th>Size</th><th>Payload</th></tr></thead><tbody>'
    + rows + '</tbody></table>' + close;
}

function renderResponse() {
  const summary = $('response-summary');
  const box = $('response-content');
  const response = state.response;
  const framesButton = document.querySelector('#response-tabs button[data-tab="frames"]');
  if (framesButton) framesButton.hidden = currentRequestType() !== 'websocket';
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

  if (state.responseTab === 'frames') {
    renderWebSocketFrames(box, response);
  } else if (state.responseTab === 'headers') {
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
  if (typeof refreshRequestHistory === 'function') refreshRequestHistory();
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
    icon: requestIconInfo(detail).name,
    iconColor: requestIconInfo(detail).color,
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
    icon: requestIconInfo(summary || data).name,
    iconColor: requestIconInfo(summary || data).color,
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
