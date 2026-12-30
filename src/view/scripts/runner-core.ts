import { ICON_SCRIPT } from '../common/icons';
import { MONACO_SCRIPT } from '../common/monaco';

export const RUNNER_CORE_SCRIPT = `
${MONACO_SCRIPT}
${ICON_SCRIPT}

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
  searchCollapsed: new Set(),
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
  graphqlOperationName: '',
  liveRunId: null,
  liveLogIndex: 0,
  liveTimer: null,
};
const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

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

function requestIconInfo(node) {
  if (node && node.requestType === 'websocket') {
    return { name: 'radio-tower', color: 'var(--chart-blue)' };
  }
  switch (String((node && node.method) || 'GET').toUpperCase()) {
    case 'GET': return { name: 'arrow-down', color: 'var(--chart-green)' };
    case 'POST': return { name: 'arrow-up', color: 'var(--chart-yellow)' };
    case 'PUT': return { name: 'arrow-swap', color: 'var(--chart-orange)' };
    case 'PATCH': return { name: 'edit', color: 'var(--chart-purple)' };
    case 'DELETE': return { name: 'trash', color: 'var(--chart-red)' };
    default: return { name: 'circle', color: '' };
  }
}

function nodeMatches(node, query) {
  if (!query) return true;
  if (String(node.name || '').toLowerCase().includes(query)) return true;
  return Array.isArray(node.children) && node.children.some((child) => nodeMatches(child, query));
}

function treeRow(label, options) {
  const row = document.createElement('div');
  row.className = 'tree-row' + (options.selected ? ' selected' : '');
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
  icon.className = 'tree-icon';
  if (options.icon) {
    if (window.HF_CODICONS && window.HF_CODICONS[options.icon]) {
      icon.appendChild(window.hfIcon(options.icon, { color: options.iconColor }));
    } else {
      icon.textContent = options.icon;
    }
  }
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
  else if (type === 'oauth2') {
    const grantType = $(prefix + '-auth-oauth2-grant-type')?.value || 'authorization_code';
    const oauth2 = { grantType };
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
    auth.oauth2 = oauth2;
  }
  return auth;
}
`;
