/**
 * view command — serve a collection as a local web viewer + request workbench.
 *
 *   http-forge view --collection "Payments API"
 *   http-forge view --collection payments --port 8080 --env staging --open
 *
 * The viewer reuses the static docs bundle from core and adds a same-origin
 * workbench: environment selection, editable query/header/body/variable
 * overrides, and a structured response view. It binds to loopback by default
 * and never writes to the collection.
 */

import {
  createNodeContainer,
  flattenRequests,
  generateCollectionDocs,
  resolveCollectionRef,
  runRequest,
  type Collection,
} from '@http-forge/core';
import * as http from 'node:http';
import { spawn } from 'node:child_process';
import { URL } from 'node:url';

interface ViewArgs {
  collectionRef?: string;
  workspace: string;
  host: string;
  port: number;
  open: boolean;
  environment?: string;
}

interface RunnerRequest {
  id: string;
  name: string;
  method: string;
  url: string;
  folderPath: string;
}

interface ViewerWorkspace {
  collectionId: string;
  collectionName: string;
  environments: string[];
  selectedEnvironment?: string;
}

function parseArgs(args: string[]): ViewArgs {
  const parsed: ViewArgs = {
    workspace: process.env.HTTP_FORGE_WORKSPACE ?? process.cwd(),
    host: '127.0.0.1',
    port: 4173,
    open: false,
    environment: process.env.HTTP_FORGE_ENV || undefined,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--collection' || arg === '-c') && i + 1 < args.length) {
      parsed.collectionRef = args[++i];
    } else if (arg === '--workspace' && i + 1 < args.length) {
      parsed.workspace = args[++i];
    } else if (arg === '--host' && i + 1 < args.length) {
      parsed.host = args[++i];
    } else if ((arg === '--port' || arg === '-p') && i + 1 < args.length) {
      parsed.port = Number(args[++i]) || 0;
    } else if (arg === '--env' || arg === '--environment') {
      if (i + 1 < args.length) parsed.environment = args[++i];
    } else if (arg === '--open') {
      parsed.open = true;
    }
  }

  return parsed;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function readBody(req: http.IncomingMessage, limitBytes = 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function toStringRecord(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (key.trim()) out[key] = String(entry ?? '');
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function toUnknownRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return Object.keys(value as Record<string, unknown>).length > 0
    ? value as Record<string, unknown>
    : undefined;
}

function openBrowser(url: string): void {
  const command = process.platform === 'darwin'
    ? 'open'
    : process.platform === 'win32'
      ? 'cmd'
      : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    spawn(command, args, { detached: true, stdio: 'ignore' }).unref();
  } catch {
    // Opening a browser is best-effort; the URL is printed regardless.
  }
}

const RUNNER_STYLES = `
:root{color-scheme:light dark;--line:#8884;--bg:#8881;--accent:#2563eb;--ok:#15803d;--bad:#b91c1c;--warn:#a16207}
*{box-sizing:border-box}body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;margin:0;line-height:1.5}
header{display:flex;gap:1rem;align-items:center;justify-content:space-between;padding:.7rem 1.2rem;border-bottom:1px solid var(--line);position:sticky;top:0;background:Canvas;z-index:2}
header .brand{font-weight:700}header .muted,.muted{color:#777;font-size:.9rem}
header .env{display:flex;gap:.4rem;align-items:center;font-size:.9rem}
.layout{display:grid;grid-template-columns:300px minmax(0,1fr);min-height:calc(100vh - 53px)}
aside{border-right:1px solid var(--line);padding:.8rem;overflow:auto;max-height:calc(100vh - 53px)}
aside input{width:100%;padding:.45rem .6rem;font:inherit;margin-bottom:.6rem}
#request-list{list-style:none;margin:0;padding:0}
#request-list li{padding:.45rem .5rem;border-radius:.35rem;cursor:pointer;border:1px solid transparent}
#request-list li:hover{background:var(--bg)}#request-list li.active{background:var(--bg);border-color:var(--line)}
#request-list .name{font-weight:600}#request-list .path{color:#777;font-size:.78rem;overflow-wrap:anywhere}
.method{font-family:ui-monospace,monospace;font-weight:700;font-size:.78rem}
.workbench{padding:1rem 1.2rem;min-width:0}
.request-head{display:flex;gap:.6rem;align-items:baseline;flex-wrap:wrap}
.request-head code{overflow-wrap:anywhere}
.tabs{display:flex;gap:.25rem;border-bottom:1px solid var(--line);margin:1rem 0 .8rem;flex-wrap:wrap}
.tabs button{background:none;border:0;border-bottom:2px solid transparent;padding:.4rem .7rem;font:inherit;cursor:pointer;color:inherit}
.tabs button.active{border-bottom-color:var(--accent);font-weight:600}
.kv{display:flex;flex-direction:column;gap:.35rem;margin-bottom:.6rem}
.kv-row{display:grid;grid-template-columns:minmax(120px,1fr) minmax(160px,2fr) auto;gap:.35rem}
.kv-row input,textarea,select{font:inherit;padding:.38rem .5rem;border:1px solid var(--line);border-radius:.3rem;background:Canvas;color:inherit}
textarea{width:100%;min-height:220px;font-family:ui-monospace,SFMono-Regular,monospace;font-size:.86rem}
button{font:inherit;padding:.4rem .75rem;border-radius:.35rem;border:1px solid var(--line);background:var(--bg);cursor:pointer}
button.primary{background:var(--accent);color:white;border-color:var(--accent)}button:disabled{opacity:.6;cursor:wait}
button.secondary{font-size:.85rem}.actions{display:flex;gap:.6rem;align-items:center;margin:.8rem 0 1.2rem}
.response{border-top:1px solid var(--line);padding-top:.8rem}
.badge{display:inline-block;padding:.1rem .45rem;border-radius:999px;font-size:.78rem;font-weight:700;color:white}
.badge.ok{background:var(--ok)}.badge.error{background:var(--bad)}.badge.warn{background:var(--warn)}.badge.neutral{background:#666}
.summary{display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;margin-bottom:.5rem}
table{border-collapse:collapse;width:100%;margin:.4rem 0}th,td{border:1px solid var(--line);padding:.35rem .5rem;text-align:left;vertical-align:top;font-size:.88rem}
pre{background:var(--bg);padding:.8rem;overflow:auto;border-radius:.4rem;max-height:55vh;white-space:pre-wrap;overflow-wrap:anywhere}
.empty{padding:2rem;text-align:center;color:#777}
@media(max-width:820px){.layout{grid-template-columns:1fr}aside{max-height:35vh;border-right:0;border-bottom:1px solid var(--line)}}
`;

const RUNNER_SCRIPT = `
const state = { workspace: null, requests: [], selectedId: null, detail: null, tab: 'params', responseTab: 'body', response: null };
const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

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
  remove.title = 'Remove';
  remove.addEventListener('click', () => row.remove());
  row.append(keyInput, valueInput, remove);
  container.appendChild(row);
}

function kvEditor(container, rows) {
  container.innerHTML = '';
  for (const row of rows || []) kvRow(container, row.key, row.value);
  const add = document.createElement('button');
  add.textContent = '+ Add';
  add.className = 'secondary';
  add.addEventListener('click', () => kvRow(container, '', ''));
  container.appendChild(add);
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

function renderRequest() {
  const detail = state.detail;
  if (!detail) return;
  $('request-method').textContent = detail.method;
  $('request-url').textContent = detail.url;
  $('request-meta').textContent = [detail.folderPath, detail.auth && detail.auth !== 'none' ? 'auth: ' + detail.auth : ''].filter(Boolean).join(' · ');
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
    const kv = document.createElement('div'); kv.id = 'query-editor'; kv.className = 'kv';
    box.appendChild(kv); kvEditor(kv, detail.query);
  });
  pane('headers', (box) => {
    const kv = document.createElement('div'); kv.id = 'headers-editor'; kv.className = 'kv';
    box.appendChild(kv); kvEditor(kv, detail.headers);
  });
  pane('body', (box) => {
    if (!detail.body) {
      box.innerHTML = '<p class="muted">This request has no body.</p>';
    } else {
      const label = document.createElement('p');
      label.className = 'muted';
      label.textContent = detail.body.type + (detail.body.format ? ' (' + detail.body.format + ')' : '');
      const textarea = document.createElement('textarea');
      textarea.id = 'body-editor';
      textarea.value = detail.body.content || '';
      box.append(label, textarea);
    }
  });
  pane('variables', (box) => {
    const kv = document.createElement('div'); kv.id = 'variables-editor'; kv.className = 'kv';
    box.appendChild(kv);
    kvEditor(kv, Object.entries(detail.params || {}).map(([key, value]) => ({ key, value: String(value) })));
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
  } else if (state.responseTab === 'assertions') {
    const assertions = response.assertions || [];
    box.innerHTML = assertions.length
      ? '<table><thead><tr><th>Assertion</th><th>Status</th><th>Message</th></tr></thead><tbody>' +
        assertions.map((a) => '<tr><td>' + esc(a.name) + '</td><td>' + badge(a.status || (a.passed ? 'passed' : 'failed'), a.passed ? 'ok' : 'error') + '</td><td>' + esc(a.message || '') + '</td></tr>').join('') +
        '</tbody></table>'
      : '<p class="muted">No assertions were reported.</p>';
  } else if (state.responseTab === 'raw') {
    box.innerHTML = '<pre>' + esc(JSON.stringify(response, null, 2)) + '</pre>';
  } else {
    const body = response.body;
    const text = typeof body === 'string' ? body : JSON.stringify(body, null, 2);
    box.innerHTML = '<pre>' + esc(text === undefined ? '' : text) + '</pre>';
  }
}

async function selectRequest(id) {
  state.selectedId = id;
  state.detail = await api('/api/request?id=' + encodeURIComponent(id));
  state.response = null;
  state.tab = 'params';
  state.responseTab = 'body';
  renderList();
  renderRequest();
  renderResponse();
}

async function runSelected() {
  if (!state.selectedId) return;
  const payload = {
    requestId: state.selectedId,
    environment: $('environment').value || undefined,
    headers: collectKv($('headers-editor') || document.createElement('div')),
    query: collectKv($('query-editor') || document.createElement('div')),
    variables: collectKv($('variables-editor') || document.createElement('div')),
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
  } catch (error) {
    state.response = { error: String(error && error.message ? error.message : error) };
  } finally {
    runButton.disabled = false;
    runButton.textContent = 'Run request';
    renderResponse();
  }
}

async function init() {
  state.workspace = window.__FORGE_VIEWER__;
  $('collection-name').textContent = state.workspace.collectionName;
  const environment = $('environment');
  for (const name of state.workspace.environments || []) {
    const option = document.createElement('option');
    option.value = name; option.textContent = name;
    environment.appendChild(option);
  }
  if (state.workspace.selectedEnvironment) environment.value = state.workspace.selectedEnvironment;
  if (!environment.options.length) {
    const option = document.createElement('option');
    option.value = ''; option.textContent = '(no environments)';
    environment.appendChild(option);
  }

  state.requests = await api('/api/requests');
  renderList();
  if (state.requests[0]) await selectRequest(state.requests[0].id);

  $('search').addEventListener('input', renderList);
  $('run').addEventListener('click', runSelected);
  document.querySelectorAll('#request-tabs button').forEach((button) => {
    button.addEventListener('click', () => {
      state.tab = button.dataset.tab;
      document.querySelectorAll('#request-tabs button').forEach((candidate) => {
        candidate.classList.toggle('active', candidate.dataset.tab === state.tab);
      });
      document.querySelectorAll('#editor .pane').forEach((pane) => {
        pane.style.display = pane.dataset.pane === state.tab ? 'block' : 'none';
      });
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
  document.body.innerHTML = '<pre style="padding:1rem;color:#b91c1c">' + esc(String(error)) + '</pre>';
});
`;

function renderRunnerPage(collectionName: string, workspace: ViewerWorkspace): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Runner — ${escapeHtml(collectionName)}</title>
  <style>${RUNNER_STYLES}</style>
</head>
<body>
  <header>
    <div><span class="brand">HTTP Forge</span> <span id="collection-name" class="muted"></span></div>
    <label class="env">Environment <select id="environment"></select></label>
    <a href="/">Documentation</a>
  </header>
  <main class="layout">
    <aside>
      <input id="search" placeholder="Filter requests…" aria-label="Filter requests">
      <ul id="request-list"></ul>
    </aside>
    <section class="workbench">
      <div class="request-head"><span id="request-method" class="method"></span><code id="request-url"></code></div>
      <div id="request-meta" class="muted"></div>
      <div class="tabs" id="request-tabs">
        <button data-tab="params">Params</button>
        <button data-tab="headers">Headers</button>
        <button data-tab="body">Body</button>
        <button data-tab="variables">Variables</button>
      </div>
      <div id="editor"></div>
      <div class="actions">
        <button id="run" class="primary">Run request</button>
        <span class="muted">Ctrl/Cmd+Enter</span>
      </div>
      <div class="response">
        <div id="response-summary" class="summary muted">No response yet.</div>
        <div class="tabs" id="response-tabs">
          <button data-tab="body">Body</button>
          <button data-tab="headers">Headers</button>
          <button data-tab="assertions">Assertions</button>
          <button data-tab="raw">Raw</button>
        </div>
        <div id="response-content"></div>
      </div>
    </section>
  </main>
  <script>window.__FORGE_VIEWER__ = ${safeJsonForScript(workspace)};</script>
  <script>${RUNNER_SCRIPT}</script>
</body>
</html>`;
}

function openBrowserOnListen(url: string, shouldOpen: boolean): void {
  if (shouldOpen) openBrowser(url);
}

export async function handleView(args: string[]): Promise<void> {
  if (args[0] === '--help' || args[0] === '-h') {
    printUsage();
    return;
  }

  const parsed = parseArgs(args);
  if (!parsed.collectionRef) {
    console.error('Error: --collection <ref> is required');
    printUsage();
    process.exit(2);
  }

  const container = createNodeContainer(parsed.workspace);
  let collection: Collection;
  let environments: string[] = [];
  let selectedEnvironment: string | undefined;
  try {
    const collections = container.collection.getAllCollections();
    ({ collection } = resolveCollectionRef(collections, parsed.collectionRef));
    environments = container.environmentConfig.getEnvironmentNames();
    selectedEnvironment = parsed.environment
      ?? (environments.includes(container.environmentConfig.getSelectedEnvironment())
        ? container.environmentConfig.getSelectedEnvironment()
        : environments[0]);
  } catch (error) {
    container.dispose();
    throw error;
  }

  const bundle = generateCollectionDocs(collection);
  const files = new Map(bundle.files.map((file) => [file.path, file.content]));
  const requests: RunnerRequest[] = flattenRequests(collection).map(({ request, folderPath }) => ({
    id: request.id,
    name: request.name,
    method: request.method,
    url: request.url,
    folderPath,
  }));
  const requestById = new Map(requests.map((request) => [request.id, request]));
  const workspace: ViewerWorkspace = {
    collectionId: collection.id,
    collectionName: collection.name,
    environments,
    selectedEnvironment,
  };
  files.set('runner.html', renderRunnerPage(collection.name, workspace));

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);

    // DNS-rebinding guard: accept only loopback (or the explicitly bound host).
    const hostHeader = (req.headers.host ?? '').replace(/:\d+$/, '');
    const allowedHosts = new Set(['127.0.0.1', 'localhost', '::1', '[::1]', parsed.host]);
    if (!['0.0.0.0', '::'].includes(parsed.host) && !allowedHosts.has(hostHeader)) {
      sendJson(res, 403, { error: `Host not allowed: ${hostHeader}` });
      return;
    }

    try {
      if (pathname === '/health') {
        sendJson(res, 200, {
          status: 'ok',
          collection: collection.name,
          requests: requests.length,
          environments: environments.length,
        });
        return;
      }

      if (pathname === '/api/workspace') {
        sendJson(res, 200, workspace);
        return;
      }

      if (pathname === '/api/requests') {
        sendJson(res, 200, requests);
        return;
      }

      if (pathname === '/api/request') {
        const id = url.searchParams.get('id') ?? '';
        const summary = requestById.get(id);
        if (!summary) {
          sendJson(res, 404, { error: `Unknown request id: ${id}` });
          return;
        }
        const detail = container.collection.getRequestDetail(collection.id, id);
        const request = detail ?? flattenRequests(collection).find(({ request: candidate }) => candidate.id === id)?.request;
        if (!request) {
          sendJson(res, 404, { error: `Request detail not found: ${id}` });
          return;
        }
        const body = request.body;
        sendJson(res, 200, {
          ...summary,
          auth: request.auth?.type ?? 'none',
          headers: (request.headers ?? []).filter((header) => header.enabled !== false).map(({ key, value }) => ({ key, value })),
          query: (request.query ?? []).filter((entry) => entry.enabled !== false).map(({ key, value }) => ({ key, value })),
          params: request.params ?? {},
          body: body
            ? {
                type: body.type,
                format: body.format,
                content: typeof body.content === 'string'
                  ? body.content
                  : JSON.stringify(body.content ?? '', null, 2),
              }
            : null,
        });
        return;
      }

      if (pathname === '/api/run' && req.method === 'POST') {
        const raw = await readBody(req);
        const payload = JSON.parse(raw || '{}') as {
          requestId?: unknown;
          environment?: unknown;
          headers?: unknown;
          query?: unknown;
          variables?: unknown;
          body?: unknown;
        };
        if (typeof payload.requestId !== 'string' || !requestById.has(payload.requestId)) {
          sendJson(res, 400, { error: 'Unknown requestId' });
          return;
        }
        if (environments.length === 0) {
          sendJson(res, 400, {
            error: 'No environments are configured. Add one under .http-forge/assets/environments and reopen the viewer.',
          });
          return;
        }
        const environment = typeof payload.environment === 'string' && payload.environment
          ? payload.environment
          : selectedEnvironment;
        if (!environment || !environments.includes(environment)) {
          sendJson(res, 400, {
            error: `Unknown environment "${String(environment)}". Available: ${environments.join(', ')}`,
          });
          return;
        }
        const result = await runRequest({
          workspaceFolder: parsed.workspace,
          collectionId: collection.id,
          requestId: payload.requestId,
          environment,
          headers: toStringRecord(payload.headers),
          query: toStringRecord(payload.query),
          variables: toUnknownRecord(payload.variables),
          ...(typeof payload.body === 'string' && payload.body.length > 0 ? { body: payload.body } : {}),
          include: ['headers', 'cookies', 'tests', 'consoleOutput'],
        });
        sendJson(res, 200, result);
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendJson(res, 405, { error: `Method ${req.method} not allowed` });
        return;
      }

      const key = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const content = files.get(key);
      if (content === undefined) {
        sendJson(res, 404, { error: `Not found: ${pathname}` });
        return;
      }
      res.writeHead(200, {
        'Content-Type': key.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8',
        'Content-Length': Buffer.byteLength(content),
      });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (error) {
      sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(parsed.port, parsed.host, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : parsed.port;
      const viewerUrl = `http://${parsed.host}:${port}/`;
      console.log(`HTTP Forge viewer for "${collection.name}"`);
      console.log(`  Docs:     ${viewerUrl}`);
      console.log(`  Runner:   ${viewerUrl}runner.html`);
      console.log(`  Requests: ${requests.length}`);
      console.log(`  Envs:     ${environments.length ? environments.join(', ') : '(none)'}`);
      console.log('Press Ctrl+C to stop.');
      if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.host)) {
        console.warn(`Warning: bound to ${parsed.host}; the runner can execute requests for anyone who can reach it.`);
      }
      openBrowserOnListen(viewerUrl, parsed.open);
    });

    const close = () => {
      server.close(() => resolve());
    };
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
    server.once('close', () => {
      container.dispose();
      resolve();
    });
  });
}

function printUsage(): void {
  process.stdout.write(`
Usage: http-forge view --collection <ref> [options]

Serve a collection as a local web viewer + request workbench. Select an
environment, edit query/header/body/variable overrides, and inspect structured
response status, headers, body, assertions, and raw JSON. Binds to loopback by
default; nothing is written to the collection.

Options:
  --collection <ref>    Collection id, slug, or name (required)
  --workspace <path>    Workspace folder (default: \$HTTP_FORGE_WORKSPACE or cwd)
  --host <host>         Bind host (default: 127.0.0.1)
  --port, -p <port>     Bind port (default: 4173; 0 picks a free port)
  --env <name>          Initial environment for the runner
  --open                Open the viewer in the default browser
  -h, --help            Show this help

Examples:
  http-forge view --collection "Payments API"
  http-forge view --collection payments --port 8080 --env staging --open

`);
}
