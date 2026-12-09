/**
 * Standalone test-suite editor page.
 *
 * Mirrors the extension's suite layout: header actions, flow panel on the left,
 * configuration/results on the right, and node type/editor modals.
 */

import { renderEditorShell } from '../common/editor-common';

const SUITE_BODY = `
<div class="suite-toolbar">
  <div style="position:relative">
    <button id="suite-actions-btn" class="secondary">Suites ▾</button>
    <div id="suite-actions-menu" class="context-menu" hidden>
      <button data-suite-action="open">Open…</button>
      <button data-suite-action="new">New…</button>
      <button data-suite-action="rename">Rename</button>
      <button data-suite-action="duplicate">Duplicate</button>
      <button data-suite-action="delete">Delete</button>
      <button data-suite-action="refresh">Refresh</button>
    </div>
  </div>
  <button id="run-suite" class="primary">▶ Run</button>
  <button id="stop-suite" class="secondary" disabled>⏹ Stop</button>
  <span id="run-state" class="muted"></span>
</div>
<div class="suite-layout">
  <aside class="suite-left">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:.6rem">
      <strong>Flow nodes</strong>
      <button id="add-node" class="secondary">+ Add Node</button>
    </div>
    <div id="flow-nodes-list" style="flex:1;overflow:auto"></div>
    <div style="margin-top:.6rem"><button id="save-suite" class="secondary">Save Suite</button></div>
  </aside>
  <main class="suite-right">
    <div class="config-grid">
      <div class="config-item"><label for="suite-name">Suite name</label><input id="suite-name" type="text"></div>
      <div class="config-item"><label for="iterations">Iterations</label><input id="iterations" type="number" min="1" value="1"></div>
      <div class="config-item"><label for="delay">Delay (ms)</label><input id="delay" type="number" min="0" value="0"></div>
      <div class="config-item"><label>&nbsp;</label><label class="checkbox-label"><input id="stop-on-error" type="checkbox"> Stop on error</label></div>
    </div>
    <label style="display:block;margin:.6rem 0">Description<br><textarea id="suite-description" style="min-height:70px"></textarea></label>
    <div class="panel-actions">
      <button id="save-suite-2" class="secondary">Save</button>
      <span id="dirty-state" class="muted"></span>
    </div>
    <section id="progress-section" class="progress-section" hidden>
      <div class="progress-header"><span>Progress</span><span id="progress-text">0 / 0</span></div>
      <div class="progress-bar-container"><div id="progress-bar" class="progress-bar"></div></div>
      <div class="progress-stats">
        <span>✓ <span id="progress-passed">0</span></span>
        <span>⚠ <span id="progress-warned">0</span></span>
        <span>✗ <span id="progress-failed">0</span></span>
        <span>○ <span id="progress-skipped">0</span></span>
      </div>
    </section>
    <div id="summary-cards" class="summary-cards" hidden></div>
    <div class="tabs" id="result-tabs">
      <button data-tab="results">Results</button>
      <button data-tab="statistics">Statistics</button>
      <button data-tab="history">History</button>
    </div>
    <div id="results-panel">
      <div class="panel-actions">
        <button id="export-html" class="secondary">Export HTML</button>
        <button id="export-junit" class="secondary">Export JUnit</button>
        <span id="export-state" class="muted"></span>
      </div>
      <div id="run-results" class="results-list">No results yet.</div>
    </div>
    <div id="statistics-panel" style="display:none"><div id="run-statistics">No statistics yet.</div></div>
    <div id="history-panel" style="display:none"><div id="run-history">No history loaded.</div></div>
  </main>
</div>

<div id="type-modal" class="modal-backdrop" hidden>
  <div class="modal-card">
    <h3>Add flow node</h3>
    <div id="node-type-grid" class="node-type-grid"></div>
    <div class="panel-actions"><button id="type-cancel" class="secondary">Cancel</button></div>
  </div>
</div>

<div id="node-modal" class="modal-backdrop" hidden>
  <div class="modal-card">
    <h3 id="node-modal-title">Edit node</h3>
    <div id="node-modal-body"></div>
    <div class="panel-actions">
      <button id="node-save" class="primary">Save node</button>
      <button id="node-cancel" class="secondary">Cancel</button>
    </div>
  </div>
</div>

<div id="result-modal" class="modal-backdrop" hidden>
  <div class="result-detail-modal" role="dialog" aria-modal="true" aria-labelledby="result-modal-title">
    <div class="result-modal-header">
      <div class="result-modal-title">
        <span id="result-modal-status" class="result-modal-status-icon passed">✓</span>
        <span id="result-modal-title" class="result-modal-request-name">Request</span>
      </div>
      <div id="result-modal-meta" class="result-modal-meta"></div>
      <button id="result-modal-close" class="result-modal-close" title="Close">×</button>
    </div>
    <div class="result-modal-tabs" id="result-modal-tabs">
      <button class="result-modal-tab active" data-panel="result-body-panel">Response Body</button>
      <button class="result-modal-tab" data-panel="result-headers-panel">Response Headers</button>
      <button class="result-modal-tab" data-panel="result-request-panel">Request</button>
      <button class="result-modal-tab" data-panel="result-tests-panel">Tests</button>
    </div>
    <div class="result-modal-content">
      <div class="result-modal-panel active" id="result-body-panel">
        <div class="result-panel-toolbar">
          <select id="result-body-format">
            <option value="auto">Auto</option>
            <option value="json">JSON</option>
            <option value="xml">XML</option>
            <option value="html">HTML</option>
            <option value="text">Text</option>
          </select>
          <button id="result-body-copy" class="secondary">Copy</button>
        </div>
        <pre id="result-body-content" class="result-body-content">Loading…</pre>
      </div>
      <div class="result-modal-panel" id="result-headers-panel">
        <table class="result-headers-table">
          <thead><tr><th>Header</th><th>Value</th></tr></thead>
          <tbody id="result-headers-table"></tbody>
        </table>
      </div>
      <div class="result-modal-panel" id="result-request-panel">
        <div class="result-request-info">
          <div class="result-request-info-row"><span class="label">URL:</span><span class="value" id="result-request-url"></span></div>
          <div class="result-request-info-row"><span class="label">Method / Duration:</span><span class="value" id="result-request-method-duration"></span></div>
        </div>
        <div class="result-request-subtabs" id="result-request-subtabs">
          <button class="result-request-subtab active" data-panel="result-request-headers-panel">Headers</button>
          <button class="result-request-subtab" data-panel="result-request-body-panel">Body</button>
        </div>
        <div class="result-request-subpanel active" id="result-request-headers-panel">
          <table class="result-headers-table">
            <thead><tr><th>Header</th><th>Value</th></tr></thead>
            <tbody id="result-request-headers-table"></tbody>
          </table>
        </div>
        <div class="result-request-subpanel" id="result-request-body-panel">
          <h4 id="result-request-body-heading">Request Body</h4>
          <pre id="result-request-body-content" class="result-body-content">No body</pre>
        </div>
      </div>
      <div class="result-modal-panel" id="result-tests-panel">
        <div class="result-test-summary" id="result-test-summary">No tests</div>
        <div class="result-test-list" id="result-test-list"></div>
      </div>
    </div>
  </div>
</div>
`;

const SUITE_SCRIPT = `
const suiteId = queryParam('id');
let suiteData = null;
let editing = null;
let liveLogIndex = 0;
let liveTimer = null;
let currentLiveRunId = null;
let currentRunId = null;
const collapsedNodes = new Set();
const NODE_TYPES = ['request', 'script', 'if', 'for', 'while', 'switch', 'block'];

function markDirty(dirty) { $('dirty-state').textContent = dirty ? 'Unsaved changes' : ''; }

function nodeName(node) { return node.name || node.type || 'node'; }

function nodeSummary(node) {
  if (node.type === 'request') {
    const r = node.request || {};
    return (r.collectionName ? r.collectionName + ' / ' : '') + (r.name || r.requestId || 'request');
  }
  if (node.type === 'script') return String(node.script || '').split('\\n')[0].slice(0, 90);
  if (node.type === 'if') return 'if (' + (node.if || '') + ')';
  if (node.type === 'while') return 'while (' + (node.while || '') + ')';
  if (node.type === 'for') return 'for (' + (node.loopCondition || '') + ')';
  if (node.type === 'switch') return 'switch (' + (node.expression || '') + ')';
  if (node.type === 'block') return 'block';
  return node.type || '';
}

function getByPath(root, path) {
  let current = root;
  for (const part of path) current = current[part];
  return current;
}
function setByPath(root, path, value) {
  let current = root;
  for (let i = 0; i < path.length - 1; i++) current = current[path[i]];
  current[path[path.length - 1]] = value;
}
function deleteByPath(root, path) {
  let current = root;
  for (let i = 0; i < path.length - 1; i++) current = current[path[i]];
  if (Array.isArray(current)) current.splice(path[path.length - 1], 1);
  else delete current[path[path.length - 1]];
}

function nodeChildren(node) {
  const lists = [];
  if (Array.isArray(node.nodes)) lists.push({ label: 'nodes', path: ['nodes'], items: node.nodes });
  if (Array.isArray(node.then)) lists.push({ label: 'then', path: ['then'], items: node.then });
  if (Array.isArray(node.else)) lists.push({ label: 'else', path: ['else'], items: node.else });
  if (Array.isArray(node.default)) lists.push({ label: 'default', path: ['default'], items: node.default });
  if (Array.isArray(node.cases)) {
    node.cases.forEach((entry, index) => {
      if (Array.isArray(entry.nodes)) lists.push({ label: 'case ' + index, path: ['cases', index, 'nodes'], items: entry.nodes });
    });
  }
  return lists;
}

function renderNodes(nodes, listPath, container, level) {
  container.innerHTML = '';
  if (!nodes.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'No nodes here.';
    container.appendChild(empty);
    return;
  }
  nodes.forEach((node, index) => {
    const nodePath = listPath.concat([index]);
    const nodeKey = nodePath.join('.');
    const children = nodeChildren(node);
    const hasChildren = children.some((child) => child.items.length > 0);
    const collapsed = collapsedNodes.has(nodeKey);

    const card = document.createElement('div');
    card.className = 'flow-node';
    const title = document.createElement('div');
    title.className = 'flow-title';

    const twisty = document.createElement('span');
    twisty.className = 'twisty';
    twisty.textContent = hasChildren ? (collapsed ? '▸' : '▾') : '';
    if (hasChildren) {
      twisty.title = collapsed ? 'Expand node' : 'Collapse node';
      twisty.addEventListener('click', (event) => {
        event.stopPropagation();
        if (collapsedNodes.has(nodeKey)) collapsedNodes.delete(nodeKey);
        else collapsedNodes.add(nodeKey);
        renderFlow();
      });
    }

    const icon = document.createElement('span');
    icon.className = 'flow-node-icon';
    icon.textContent = { request: '\\u{1F310}', script: '\\u26A1', if: '\\u25C7', for: '\\u21BB', while: '\\u21BA', switch: '\\u21CC', block: '\\u25A3' }[node.type] || '\\u2022';
    const type = document.createElement('span');
    type.className = 'method';
    type.textContent = node.type || 'node';
    const label = document.createElement('strong');
    label.textContent = nodeName(node);
    const menuBtn = document.createElement('button');
    menuBtn.className = 'btn secondary btn-sm';
    menuBtn.textContent = '⋯';
    menuBtn.style.marginLeft = 'auto';
    menuBtn.addEventListener('click', (e) => { e.stopPropagation(); showNodeContextMenu(e, node, nodes, nodePath); });
    title.append(twisty, icon, type, label, menuBtn);
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      showNodeContextMenu(e, node, nodes, nodePath);
    });
    card.appendChild(title);
    const summary = document.createElement('div');
    summary.className = 'muted';
    summary.textContent = nodeSummary(node);
    card.appendChild(summary);

    if (!collapsed) {
      for (const child of children) {
        if (!child.items.length) continue;
        const childBox = document.createElement('div');
        childBox.className = 'flow-children';
        card.appendChild(childBox);
        renderNodes(child.items, nodePath.concat(child.path), childBox, level + 1);
      }
    }
    container.appendChild(card);
  });
}

function placeContextMenu(menu, event) {
  const margin = 4;
  const rect = menu.getBoundingClientRect();
  const left = Math.max(margin, Math.min(event.clientX, window.innerWidth - rect.width - margin));
  const top = Math.max(margin, Math.min(event.clientY, window.innerHeight - rect.height - margin));
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
}

function showEditorContextMenu(event, items) {
  const existing = document.querySelector('.editor-context-menu');
  if (existing) existing.remove();
  const menu = document.createElement('div');
  menu.className = 'context-menu editor-context-menu';
  for (const item of items) {
    const button = document.createElement('button');
    button.textContent = item.label;
    if (item.danger) button.className = 'danger';
    button.addEventListener('click', (clickEvent) => {
      clickEvent.stopPropagation();
      menu.remove();
      Promise.resolve().then(item.action).catch((error) => showStatus(String(error), true));
    });
    menu.appendChild(button);
  }
  document.body.appendChild(menu);
  placeContextMenu(menu, event);
  const close = (clickEvent) => {
    if (!menu.contains(clickEvent.target)) {
      menu.remove();
      document.removeEventListener('click', close);
    }
  };
  setTimeout(() => document.addEventListener('click', close), 0);
}

function showNodeContextMenu(event, node, siblings, nodePath) {
  const enabled = node.enabled !== false;
  const items = [
    { label: '\\u270E Edit', action: () => openNodeEditor(node, nodePath) },
  ];
  if (node.type === 'request') {
    items.push(
      { label: '\\u2197 Open Original', action: () => openRequestTester(node.request, 'original') },
      { label: '\\u21BA Reset to Collection', action: () => resetSuiteRequest(node.request) },
    );
  }
  if (node.type === 'block' || node.type === 'for' || node.type === 'while') {
    items.push({ label: '+ Child node', action: () => {
      node.nodes = Array.isArray(node.nodes) ? node.nodes : [];
      showBranchTypePicker(node.nodes, nodePath.concat(['nodes']));
    } });
  }
  if (node.type === 'if') {
    items.push({ label: '+ Then', action: () => {
      node.then = Array.isArray(node.then) ? node.then : [];
      showBranchTypePicker(node.then, nodePath.concat(['then']));
    } });
    items.push({ label: '+ Else', action: () => {
      node.else = Array.isArray(node.else) ? node.else : [];
      showBranchTypePicker(node.else, nodePath.concat(['else']));
    } });
  }
  if (node.type === 'switch') {
    items.push({ label: '+ Case', action: () => {
      node.cases = Array.isArray(node.cases) ? node.cases : [];
      node.cases.push({ value: 'case', nodes: [] });
      markDirty(true);
      renderFlow();
      showStatus('Case added. Edit the switch node to set its value.');
    } });
    items.push({ label: '+ Default', action: () => {
      node.default = Array.isArray(node.default) ? node.default : [];
      showBranchTypePicker(node.default, nodePath.concat(['default']));
    } });
  }
  items.push(
    { label: enabled ? '\\u25CB Disable' : '\\u25CF Enable', action: () => { node.enabled = node.enabled === false ? undefined : false; markDirty(true); renderFlow(); } },
    { label: '\\xD7 Remove', danger: true, action: () => { const idx = siblings.indexOf(node); if (idx >= 0) siblings.splice(idx, 1); markDirty(true); renderFlow(); } },
  );
  showEditorContextMenu(event, items);
}

function openRequestTester(request, scope) {
  if (!request) {
    showStatus('This result has no request reference.', true);
    return;
  }
  const useSuiteCopy = scope === 'suite' && request.slug;
  const message = {
    type: 'http-forge-open-request',
    mode: useSuiteCopy ? 'suite' : 'original',
    suiteId,
    slug: useSuiteCopy ? request.slug : undefined,
    collectionId: request.collectionId,
    requestId: request.requestId,
    name: request.name,
  };
  if (window.parent !== window) {
    window.parent.postMessage(message, '*');
    return;
  }
  const params = new URLSearchParams();
  if (useSuiteCopy) {
    params.set('suiteId', suiteId);
    params.set('slug', request.slug);
  } else {
    if (request.collectionId) params.set('collectionId', request.collectionId);
    if (request.requestId) params.set('requestId', request.requestId);
  }
  if (![...params.keys()].length) {
    showStatus('This result has no request reference.', true);
    return;
  }
  window.location.href = '/runner.html?' + params.toString();
}

async function resetSuiteRequest(request) {
  if (!request || !request.slug) {
    showStatus('This request is not stored in the suite folder, so it cannot be reset.', true);
    return;
  }
  if (!confirm('Reset to collection version? Your suite customizations will be lost.')) return;
  await api(
    '/api/suites/' + encodeURIComponent(suiteId) +
    '/requests/' + encodeURIComponent(request.slug) + '/reset',
    { method: 'POST' },
  );
  await reloadSuite();
  showStatus('Reset ' + (request.name || request.slug) + ' to the collection version.');
}

function findSuiteRequest(nodes, entry) {
  const requestId = entry.requestId || entry.r;
  for (const node of nodes || []) {
    if (node.type === 'request' && node.request) {
      const request = node.request;
      if (requestId && request.requestId === requestId) return request;
      if (!requestId && entry.name && request.name === entry.name) return request;
    }
    const lists = [];
    for (const key of ['nodes', 'then', 'else', 'default']) {
      if (Array.isArray(node[key])) lists.push(node[key]);
    }
    if (Array.isArray(node.elseif)) {
      for (const branch of node.elseif) if (Array.isArray(branch.nodes)) lists.push(branch.nodes);
    }
    if (Array.isArray(node.cases)) {
      for (const entryCase of node.cases) if (Array.isArray(entryCase.nodes)) lists.push(entryCase.nodes);
    }
    for (const list of lists) {
      const found = findSuiteRequest(list, entry);
      if (found) return found;
    }
  }
  return null;
}

async function resultRequestContext(entry) {
  const requestId = entry.requestId || entry.r;
  let collectionId = entry.collectionId;
  if (!collectionId && entry.collectionName) {
    const workspace = await api('/api/workspace');
    const match = (workspace.collections || []).find((candidate) => candidate.name === entry.collectionName);
    if (match) collectionId = match.id;
  }
  return { collectionId, requestId, name: entry.name || entry.n };
}

async function editResultRequest(entry) {
  const request = findSuiteRequest(suiteData.nodes, entry) || await resultRequestContext(entry);
  openRequestTester(request, 'suite');
}

async function openOriginalResultRequest(entry) {
  const request = findSuiteRequest(suiteData.nodes, entry) || await resultRequestContext(entry);
  openRequestTester(request, 'original');
}

function renderFlow() {
  renderNodes(suiteData.nodes || [], ['nodes'], $('flow-nodes-list'), 0);
}

function loadSuite(data) {
  suiteData = data;
  $('suite-name').value = data.name || '';
  $('suite-description').value = data.description || '';
  $('iterations').value = (data.config && data.config.iterations) || 1;
  $('delay').value = (data.config && data.config.delayBetweenRequests) || 0;
  $('stop-on-error').checked = Boolean(data.config && data.config.stopOnError);
  renderFlow();
  markDirty(false);
}

async function reloadSuite() {
  loadSuite(await api('/api/suites/' + encodeURIComponent(suiteId)));
  await loadHistory();
}

function defaultNode(type) {
  if (type === 'request') return { type: 'request', request: { collectionId: '', collectionName: '', requestId: '', name: '', method: 'GET', folderPath: '' } };
  if (type === 'script') return { type: 'script', name: 'Script', phase: 'pre', script: '' };
  if (type === 'if') return { type: 'if', name: 'If', if: 'true', then: [], else: [] };
  if (type === 'for') return { type: 'for', name: 'For', init: 'let i = 0', loopCondition: 'i < 3', update: 'i++', nodes: [] };
  if (type === 'while') return { type: 'while', name: 'While', while: 'true', nodes: [] };
  if (type === 'switch') return { type: 'switch', name: 'Switch', expression: '', cases: [], default: [] };
  return { type: 'block', name: 'Block', nodes: [] };
}

function readonlyField(box, label, value) {
  const row = document.createElement('label');
  row.className = 'setting-row';
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.type = 'text';
  input.value = value === undefined || value === null ? '' : String(value);
  input.readOnly = true;
  row.append(name, input);
  box.appendChild(row);
}

async function openNodeEditor(node, nodePath) {
  editing = { node, path: nodePath };
  $('node-modal-title').textContent = nodePath ? 'Edit ' + node.type + ' node' : 'Add ' + node.type + ' node';
  const body = $('node-modal-body');
  body.innerHTML = '';

  if (node.type === 'request') {
    if (nodePath) {
      const request = node.request || {};
      hint(body, 'Request nodes reference collection requests. Open the request tester to edit the suite copy.');
      readonlyField(body, 'Collection', request.collectionName || request.collectionId);
      readonlyField(body, 'Request ID', request.requestId);
      readonlyField(body, 'Name', request.name);
      const openButton = document.createElement('button');
      openButton.className = 'primary';
      openButton.textContent = 'Open Request Tester Editor';
      openButton.addEventListener('click', () => {
        $('node-modal').hidden = true;
        openRequestTester(request, request.slug ? 'suite' : 'original');
      });
      body.appendChild(openButton);
    } else {
      const collections = await api('/api/collections');
      const collectionSelect = document.createElement('select');
      collectionSelect.id = 'node-request-collection';
      for (const collection of collections) {
        const option = document.createElement('option');
        option.value = collection.id; option.textContent = collection.name;
        collectionSelect.appendChild(option);
      }
      const requestRow = document.createElement('label'); requestRow.className = 'setting-row';
      const requestLabel = document.createElement('span'); requestLabel.textContent = 'Collection';
      requestRow.append(requestLabel, collectionSelect);
      body.appendChild(requestRow);

      const requestSelect = document.createElement('select');
      requestSelect.id = 'node-request-id';
      const requestRow2 = document.createElement('label'); requestRow2.className = 'setting-row';
      const requestLabel2 = document.createElement('span'); requestLabel2.textContent = 'Request';
      requestRow2.append(requestLabel2, requestSelect);
      body.appendChild(requestRow2);
      const loadRequests = async () => {
        requestSelect.innerHTML = '';
        const requests = await api('/api/requests?collectionId=' + encodeURIComponent(collectionSelect.value));
        for (const request of requests) {
          const option = document.createElement('option');
          option.value = request.id;
          option.textContent = request.method + ' ' + request.name + (request.folderPath ? ' — ' + request.folderPath : '');
          requestSelect.appendChild(option);
        }
      };
      collectionSelect.addEventListener('change', () => loadRequests().catch((error) => showStatus(String(error), true)));
      await loadRequests();
    }
  } else if (node.type === 'script') {
    const phaseRow = document.createElement('label'); phaseRow.className = 'setting-row';
    const phaseLabel = document.createElement('span'); phaseLabel.textContent = 'Phase';
    const phase = document.createElement('select'); phase.id = 'node-script-phase';
    for (const value of ['pre', 'post']) { const option = document.createElement('option'); option.value = value; option.textContent = value; phase.appendChild(option); }
    phase.value = node.phase || 'pre';
    phaseRow.append(phaseLabel, phase); body.appendChild(phaseRow);
    const scriptEditor = mountMonacoEditor(body, 'node-script-source', node.script || '', 'javascript', null);
  } else if (node.type === 'if') {
    fieldInput(body, 'node-if-name', 'Name', node.name || '');
    fieldInput(body, 'node-if-condition', 'Condition', node.if || '');
    hint(body, 'Then/else branches are added and edited from the flow tree.');
  } else if (node.type === 'while') {
    fieldInput(body, 'node-while-name', 'Name', node.name || '');
    fieldInput(body, 'node-while-condition', 'Condition', node.while || '');
    hint(body, 'Loop body nodes are edited from the flow tree.');
  } else if (node.type === 'for') {
    fieldInput(body, 'node-for-name', 'Name', node.name || '');
    fieldInput(body, 'node-for-init', 'Init', node.init || '');
    fieldInput(body, 'node-for-condition', 'Loop condition', node.loopCondition || '');
    fieldInput(body, 'node-for-update', 'Update', node.update || '');
    hint(body, 'Loop body nodes are edited from the flow tree.');
  } else if (node.type === 'switch') {
    fieldInput(body, 'node-switch-name', 'Name', node.name || '');
    fieldInput(body, 'node-switch-expression', 'Expression', node.expression || '');
    hint(body, 'Cases and the default branch are added and edited from the flow tree.');
  } else if (node.type === 'block') {
    fieldInput(body, 'node-block-name', 'Name', node.name || '');
    hint(body, 'Block child nodes are edited from the flow tree.');
  } else {
    hint(body, 'Edit this node as JSON. Nested child node arrays can also be edited from the flow tree.');
    const textarea = document.createElement('textarea'); textarea.id = 'node-json-source'; textarea.value = JSON.stringify(node, null, 2);
    body.appendChild(textarea);
  }

  $('node-modal').hidden = false;
}

async function saveNodeEditor() {
  if (!editing) return;
  const node = editing.node;
  if (node.type === 'request') {
    const collectionSelect = $('node-request-collection');
    if (!collectionSelect) {
      // Existing request nodes are edited through the Request Tester, not here.
      $('node-modal').hidden = true;
      return;
    }
    const collectionId = collectionSelect.value;
    const requestId = $('node-request-id').value;
    const collections = await api('/api/collections');
    const collection = collections.find((entry) => entry.id === collectionId);
    const requests = await api('/api/requests?collectionId=' + encodeURIComponent(collectionId));
    const request = requests.find((entry) => entry.id === requestId);
    if (!collection || !request) throw new Error('Select a collection and request');
    node.request = {
      collectionId,
      collectionName: collection.name,
      requestId,
      name: request.name,
      method: request.method,
      folderPath: request.folderPath || '',
      slug: requestId,
    };
  } else if (node.type === 'script') {
    node.phase = $('node-script-phase').value;
    node.script = $('node-script-source').value;
  } else if (node.type === 'if') {
    node.name = $('node-if-name').value;
    node.if = $('node-if-condition').value;
  } else if (node.type === 'while') {
    node.name = $('node-while-name').value;
    node.while = $('node-while-condition').value;
  } else if (node.type === 'for') {
    node.name = $('node-for-name').value;
    node.init = $('node-for-init').value;
    node.loopCondition = $('node-for-condition').value;
    node.update = $('node-for-update').value;
  } else if (node.type === 'switch') {
    node.name = $('node-switch-name').value;
    node.expression = $('node-switch-expression').value;
  } else if (node.type === 'block') {
    node.name = $('node-block-name').value;
  } else {
    const parsed = JSON.parse($('node-json-source').value);
    Object.keys(node).forEach((key) => delete node[key]);
    Object.assign(node, parsed);
  }
  if (!editing.path) {
    suiteData.nodes = suiteData.nodes || [];
    suiteData.nodes.push(node);
  }
  markDirty(true);
  $('node-modal').hidden = true;
  renderFlow();
}

async function saveSuite() {
  const updated = {
    ...suiteData,
    name: $('suite-name').value,
    description: $('suite-description').value,
    config: {
      ...(suiteData.config || {}),
      iterations: Number($('iterations').value) || 1,
      delayBetweenRequests: Number($('delay').value) || 0,
      stopOnError: $('stop-on-error').checked,
    },
  };
  await api('/api/suites/' + encodeURIComponent(suiteId), {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ suite: updated }),
  });
  suiteData = updated;
  markDirty(false);
  showStatus('Suite saved.');
}

function parseMs(value) {
  const parsed = parseFloat(String(value ?? '0'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function renderSummaryCards(summary) {
  const cards = $('summary-cards');
  cards.hidden = false;
  cards.innerHTML = '';
  const add = (label, value) => {
    const card = document.createElement('div'); card.className = 'summary-card';
    const v = document.createElement('div'); v.className = 'value'; v.textContent = String(value);
    const l = document.createElement('div'); l.className = 'label'; l.textContent = label;
    card.append(v, l); cards.appendChild(card);
  };
  add('Passed', summary.passed || 0);
  add('Failed', summary.failed || 0);
  add('Warned', summary.warned || 0);
  add('Skipped', summary.skipped || 0);
  add('Total', summary.total ?? summary.totalRequests ?? 0);
  const total = summary.total ?? summary.totalRequests ?? 0;
  add('Pass rate', total ? Math.round((((summary.passed || 0) + (summary.warned || 0)) / total) * 100) + '%' : '0%');
}

let modalResult = null;
let modalDetails = null;
let modalToken = 0;
let modalBodyText = '';

function resultPassed(entry) {
  return entry.allPassed !== false && entry.p !== false && entry.passed !== false;
}

function resultStatus(entry) {
  return resultPassed(entry) ? (entry.warned === true ? 'warned' : 'passed') : 'failed';
}

function resultStatusIcon(status) {
  return status === 'failed' ? '✗' : status === 'warned' ? '⚠' : '✓';
}

function durationLabel(value) {
  if (value === undefined || value === null || value === '') return '';
  return typeof value === 'number' ? value + 'ms' : String(value);
}

function setResultModalTab(panelId) {
  document.querySelectorAll('#result-modal-tabs .result-modal-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.panel === panelId);
  });
  document.querySelectorAll('.result-modal-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === panelId);
  });
}

function setRequestSubtab(panelId) {
  document.querySelectorAll('.result-request-subtab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.panel === panelId);
  });
  document.querySelectorAll('.result-request-subpanel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === panelId);
  });
}

function closeResultModal() {
  $('result-modal').hidden = true;
  modalToken += 1;
  modalResult = null;
  modalDetails = null;
}

function displayBodyText(body, format) {
  if (body === undefined || body === null || body === '') return '';
  if (typeof body === 'string') {
    const trimmed = body.trim();
    if (!trimmed) return '';
    if (format === 'auto' || format === 'json') {
      try {
        return JSON.stringify(JSON.parse(trimmed), null, 2);
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  try {
    return JSON.stringify(body, null, 2);
  } catch {
    return String(body);
  }
}

function currentResponseBody() {
  if (modalDetails) return modalDetails.response ? modalDetails.response.body : undefined;
  return modalResult ? modalResult.responseBody : undefined;
}

function renderResponseBody() {
  const body = currentResponseBody();
  const text = displayBodyText(body, $('result-body-format').value);
  modalBodyText = text;
  if (text) {
    $('result-body-content').textContent = text;
    return;
  }
  $('result-body-content').textContent = body === undefined && !modalDetails
    ? 'No response body details are available for this run.'
    : 'No response body';
}

function renderHeadersTable(tbodyId, headers) {
  const tbody = $(tbodyId);
  tbody.innerHTML = '';
  const entries = headers && typeof headers === 'object' ? Object.entries(headers) : [];
  if (!entries.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 2;
    cell.className = 'muted';
    cell.textContent = 'No headers';
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }
  for (const [name, value] of entries) {
    const row = document.createElement('tr');
    const key = document.createElement('td');
    key.textContent = name;
    const val = document.createElement('td');
    val.textContent = Array.isArray(value) ? value.join(', ') : String(value ?? '');
    row.append(key, val);
    tbody.appendChild(row);
  }
}

function assertionStatus(assertion) {
  if (assertion.status) return assertion.status;
  if (assertion.skipped) return 'skipped';
  return assertion.passed ? 'passed' : 'failed';
}

function renderTestSummary(counts) {
  const box = $('result-test-summary');
  box.innerHTML = '';
  const items = [
    ['passed', '✓', 'passed'],
    ['warned', '⚠', 'warned'],
    ['failed', '✗', 'failed'],
    ['skipped', '–', 'skipped'],
  ];
  for (const [key, icon, label] of items) {
    const item = document.createElement('span');
    item.className = 'result-test-summary-item ' + key;
    item.textContent = icon + ' ' + counts[key] + ' ' + label;
    box.appendChild(item);
  }
}

function renderTestResults(assertions) {
  const rows = Array.isArray(assertions) ? assertions : [];
  const counts = { passed: 0, warned: 0, failed: 0, skipped: 0 };
  for (const assertion of rows) {
    const status = assertionStatus(assertion);
    counts[status] = (counts[status] || 0) + 1;
  }
  renderTestSummary(counts);
  const list = $('result-test-list');
  list.innerHTML = '';
  if (!rows.length) {
    list.textContent = 'No tests defined';
    return;
  }
  for (const assertion of rows) {
    const status = assertionStatus(assertion);
    const item = document.createElement('div');
    item.className = 'result-test-item ' + status;
    const icon = document.createElement('span');
    icon.className = 'result-test-icon';
    icon.textContent = status === 'failed' ? '✗' : status === 'skipped' ? '–' : status === 'warned' ? '⚠' : '✓';
    const content = document.createElement('div');
    content.className = 'result-test-content';
    const name = document.createElement('div');
    name.className = 'result-test-name';
    name.textContent = assertion.name || 'assertion';
    content.appendChild(name);
    if (assertion.message) {
      const message = document.createElement('div');
      message.className = 'result-test-message';
      message.textContent = assertion.message;
      content.appendChild(message);
    }
    item.append(icon, content);
    list.appendChild(item);
  }
}

function renderRequestDetails(details, entry) {
  const method = details ? details.method : entry.method;
  const url = details ? details.url : entry.url;
  const duration = details ? (details.response && details.response.time !== undefined ? details.response.time : details.duration) : (entry.httpDuration ?? entry.duration);
  $('result-request-url').textContent = url || '';
  $('result-request-method-duration').textContent = [method, durationLabel(duration)]
    .filter(Boolean).join(' • ');
  renderHeadersTable(
    'result-request-headers-table',
    details && details.request ? details.request.headers : entry.requestHeaders
  );
  const body = details && details.request ? details.request.body : entry.requestBody;
  const type = body && body.type ? body.type : '';
  const format = body && body.format ? body.format : '';
  const heading = $('result-request-body-heading');
  const content = body && Object.prototype.hasOwnProperty.call(body, 'content') ? body.content : body;
  const bodyText = displayBodyText(content, 'auto');
  const hasBody = type !== '' && type !== 'none' && bodyText !== '';
  heading.textContent = 'Request Body' + (type && type !== 'none' ? ' (' + type + (format ? ' / ' + format : '') + ')' : '');
  $('result-request-body-content').textContent = hasBody ? bodyText : 'No body';
  const bodyTab = document.querySelector('.result-request-subtab[data-panel="result-request-body-panel"]');
  if (bodyTab) bodyTab.hidden = !hasBody;
  if (!hasBody) setRequestSubtab('result-request-headers-panel');
}

function populateResultDetails(details) {
  modalDetails = details;
  const status = details.passed === false ? 'failed' : (details.warned === true ? 'warned' : 'passed');
  const icon = $('result-modal-status');
  icon.textContent = resultStatusIcon(status);
  icon.className = 'result-modal-status-icon ' + status;
  $('result-modal-title').textContent = details.name || 'request';
  const detailDuration = details.response && details.response.time !== undefined ? details.response.time : details.duration;
  $('result-modal-meta').textContent = [details.method, details.status]
    .filter((value) => value !== undefined && value !== null && value !== '').join(' ') +
    (detailDuration !== undefined && detailDuration !== null ? ' • ' + detailDuration + 'ms' : '');
  renderResponseBody();
  renderHeadersTable('result-headers-table', details.response ? details.response.headers : undefined);
  renderRequestDetails(details, modalResult || {});
  renderTestResults(details.assertions || []);
  setResultModalTab('result-body-panel');
}

function populateResultSummary(entry) {
  modalDetails = null;
  const status = resultStatus(entry);
  const icon = $('result-modal-status');
  icon.textContent = resultStatusIcon(status);
  icon.className = 'result-modal-status-icon ' + status;
  $('result-modal-title').textContent = entry.name || entry.n || 'request';
  $('result-modal-meta').textContent = [entry.method, entry.status]
    .filter((value) => value !== undefined && value !== null && value !== '').join(' ') +
    (entry.duration !== undefined && entry.duration !== null ? ' • ' + durationLabel(entry.duration) : '');
  $('result-body-content').textContent = 'Loading…';
  modalBodyText = '';
  renderHeadersTable('result-headers-table', entry.responseHeaders);
  renderRequestDetails(null, entry);
  if (Array.isArray(entry.assertions)) {
    renderTestResults(entry.assertions);
  } else {
    const total = Number(entry.assertions || 0);
    const failed = Number(entry.failedAssertions || 0);
    renderTestSummary({ passed: Math.max(0, total - failed), warned: entry.warned ? 1 : 0, failed, skipped: 0 });
    $('result-test-list').textContent = 'Test details are unavailable for this result.';
  }
  setResultModalTab('result-body-panel');
}

async function showResultModal(entry) {
  modalResult = entry;
  const token = ++modalToken;
  populateResultSummary(entry);
  $('result-modal').hidden = false;
  const file = entry.resultFile;
  if (!file || !currentRunId) {
    $('result-body-content').textContent = 'Response details are unavailable for this result.';
    return;
  }
  try {
    const details = await api(
      '/api/runs/result?suiteId=' + encodeURIComponent(suiteId) +
      '&runId=' + encodeURIComponent(currentRunId) +
      '&file=' + encodeURIComponent(file)
    );
    if (token !== modalToken) return;
    populateResultDetails(details);
  } catch (error) {
    if (token !== modalToken) return;
    $('result-body-content').textContent = 'Unable to load response details: ' + String(error);
  }
}

async function copyResultBody() {
  const text = modalBodyText;
  try {
    await navigator.clipboard.writeText(text);
  } catch (error) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
  }
  const button = $('result-body-copy');
  const label = button.textContent;
  button.textContent = 'Copied!';
  setTimeout(() => { button.textContent = label; }, 1200);
}

function showResultContextMenu(event, entry) {
  showEditorContextMenu(event, [
    { label: '\\u270E Edit', action: () => editResultRequest(entry) },
    { label: '\\u2197 Open Original', action: () => openOriginalResultRequest(entry) },
  ]);
}

function renderResults(results) {
  const box = $('run-results');
  box.innerHTML = '';
  if (!results.length) {
    box.textContent = 'No per-request results.';
    return;
  }
  for (const entry of results) {
    const passed = entry.allPassed !== false && entry.p !== false && entry.passed !== false;
    const row = document.createElement('div');
    row.className = 'result-item ' + (passed ? 'pass' : 'fail');
    const icon = document.createElement('span');
    icon.className = 'status-icon';
    icon.textContent = passed ? '✓' : '✗';
    const name = document.createElement('span');
    name.className = 'result-name';
    name.textContent = entry.name || entry.n || 'request';
    const status = document.createElement('span');
    status.textContent = entry.status ?? entry.s ?? '';
    const duration = document.createElement('span');
    duration.className = 'muted';
    duration.textContent = entry.httpDuration ?? entry.duration ?? (entry.ht !== undefined ? entry.ht + 'ms' : (entry.d !== undefined ? entry.d + 'ms' : ''));
    row.title = 'Click to view details';
    row.addEventListener('click', () => showResultModal(entry));
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showResultContextMenu(e, entry);
    });
    const menuBtn = document.createElement('button');
    menuBtn.className = 'btn secondary btn-sm';
    menuBtn.textContent = '⋯';
    menuBtn.style.marginLeft = 'auto';
    menuBtn.addEventListener('click', (e) => { e.stopPropagation(); showResultContextMenu(e, entry); });
    row.append(icon, name, status, duration, menuBtn);
    if (Array.isArray(entry.consoleOutput) && entry.consoleOutput.length) {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'Console output';
      details.appendChild(summary);
      const pre = document.createElement('pre');
      pre.textContent = entry.consoleOutput.join('\\n');
      details.appendChild(pre);
      details.addEventListener('click', (e) => e.stopPropagation());
      row.appendChild(details);
    }
    box.appendChild(row);
  }
}

function renderStatistics(results, failedRequests) {
  const box = $('run-statistics');
  box.innerHTML = '';
  const byName = new Map();
  for (const entry of results) {
    const key = entry.name || entry.n || 'unknown';
    const list = byName.get(key) || [];
    list.push(parseMs(entry.httpDuration ?? entry.duration ?? entry.d));
    byName.set(key, list);
  }
  if (!byName.size) {
    box.textContent = 'No statistics for this run.';
    return;
  }

  const table = document.createElement('table');
  table.innerHTML = '<thead><tr><th>Request</th><th>Calls</th><th>Min</th><th>Avg</th><th>P95</th><th>P99</th><th>Max</th></tr></thead>';
  const tbody = document.createElement('tbody');
  const percentile = (sorted, p) => sorted[Math.max(0, Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1))] || 0;
  for (const [name, durations] of byName) {
    const sorted = [...durations].sort((a, b) => a - b);
    const avg = durations.reduce((sum, value) => sum + value, 0) / durations.length;
    const row = document.createElement('tr');
    row.innerHTML = '<td>' + esc(name) + '</td><td>' + durations.length + '</td><td>' + sorted[0] + 'ms</td><td>' + Math.round(avg) + 'ms</td><td>' + percentile(sorted, 95) + 'ms</td><td>' + percentile(sorted, 99) + 'ms</td><td>' + sorted[sorted.length - 1] + 'ms</td>';
    tbody.appendChild(row);
  }
  table.appendChild(tbody);
  box.appendChild(table);

  if (failedRequests && failedRequests.length) {
    const heading = document.createElement('h4');
    heading.textContent = 'Error Summary';
    const pre = document.createElement('pre');
    pre.textContent = JSON.stringify(failedRequests, null, 2);
    box.append(heading, pre);
  }
}

function renderRun(result) {
  renderSummaryCards(result.summary || {});
  renderResults(result.results || []);
  renderStatistics(result.results || [], result.failedRequests || []);
}

function renderProgress(record) {
  const section = $('progress-section');
  if (!section) return;
  section.hidden = false;
  const progress = record.progress || {};
  const current = progress.current || 0;
  const total = progress.total || 0;
  $('progress-text').textContent = current + ' / ' + total;
  $('progress-bar').style.width = (total ? Math.min(100, Math.round((current / total) * 100)) : 0) + '%';
  $('progress-passed').textContent = progress.passed || 0;
  $('progress-warned').textContent = progress.warned || 0;
  $('progress-failed').textContent = progress.failed || 0;
  $('progress-skipped').textContent = progress.skipped || 0;
  $('stop-suite').disabled = record.status !== 'running';
  $('run-state').textContent = record.status;
}

function pollLiveRun(runId) {
  if (liveTimer) clearTimeout(liveTimer);
  liveTimer = setTimeout(async () => {
    try {
      const record = await api('/api/live/' + encodeURIComponent(runId));
      currentLiveRunId = runId;
      if (record.suiteRunId) currentRunId = record.suiteRunId;
      for (let i = liveLogIndex; i < record.logs.length; i++) {
        if (window.parent !== window) {
          window.parent.postMessage({ type: 'http-forge-log', line: record.logs[i] }, '*');
        }
      }
      liveLogIndex = record.logs.length;
      const progress = record.progress || {};
      renderProgress(record);
      renderSummaryCards(record.summary || {
        passed: progress.passed,
        failed: progress.failed,
        warned: progress.warned,
        skipped: progress.skipped,
        total: progress.total,
      });
      renderResults(record.results || []);
      renderStatistics(record.results || [], []);
      if (record.status === 'running') {
        pollLiveRun(runId);
      } else {
        $('stop-suite').disabled = true;
        showStatus('Suite run ' + record.status + '.');
        await loadHistory();
      }
    } catch (error) {
      $('stop-suite').disabled = true;
      showStatus(String(error), true);
    }
  }, 500);
}

async function runSuite() {
  showStatus('Running suite…');
  liveLogIndex = 0;
  currentRunId = null;
  $('progress-section').hidden = false;
  $('progress-bar').style.width = '0%';
  $('stop-suite').disabled = false;
  const started = await api('/api/live/run/suite', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ suiteId, environment: $('environment').value || undefined }),
  });
  currentLiveRunId = started.runId;
  switchResultTab('results');
  pollLiveRun(started.runId);
}

async function stopSuite() {
  if (!currentLiveRunId) return;
  await api('/api/live/' + encodeURIComponent(currentLiveRunId) + '/stop', { method: 'POST' });
  showStatus('Stop requested.');
}

function exportRun(format) {
  if (!currentRunId) {
    $('export-state').textContent = 'No saved run yet.';
    return;
  }
  $('export-state').textContent = 'Opening ' + format + ' report…';
  window.open(
    '/api/runs/report?suiteId=' + encodeURIComponent(suiteId) +
    '&runId=' + encodeURIComponent(currentRunId) +
    '&format=' + encodeURIComponent(format),
    '_blank',
  );
}

async function suiteAction(action) {
  $('suite-actions-menu').hidden = true;
  if (action === 'refresh') {
    await reloadSuite();
    return;
  }
  if (action === 'open') {
    const suites = await api('/api/suites');
    const ref = window.prompt('Suite name or id');
    if (!ref) return;
    const found = suites.find((suite) => suite.id === ref || suite.name.toLowerCase() === ref.toLowerCase());
    if (!found) throw new Error('Suite not found');
    location.href = '/suite.html?id=' + encodeURIComponent(found.id);
    return;
  }
  if (action === 'new') {
    const name = window.prompt('New suite name');
    if (!name || !name.trim()) return;
    const created = await api('/api/suites', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim() }),
    });
    location.href = '/suite.html?id=' + encodeURIComponent(created.id);
    return;
  }
  if (action === 'rename') {
    const name = window.prompt('New suite name', suiteData.name);
    if (!name || !name.trim()) return;
    await api('/api/suites/' + encodeURIComponent(suiteId), {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim() }),
    });
    location.reload();
    return;
  }
  if (action === 'duplicate') {
    const created = await api('/api/suites/' + encodeURIComponent(suiteId) + '/duplicate', { method: 'POST' });
    location.href = '/suite.html?id=' + encodeURIComponent(created.id);
    return;
  }
  if (action === 'delete') {
    if (!confirm('Delete this test suite?')) return;
    await api('/api/suites/' + encodeURIComponent(suiteId), { method: 'DELETE' });
    location.href = '/runner.html';
  }
}

async function loadHistory() {
  const runs = await api('/api/runs?suiteId=' + encodeURIComponent(suiteId));
  const box = $('run-history');
  box.innerHTML = '';
  if (!runs.length) {
    box.textContent = 'No run history.';
    return;
  }
  for (const run of runs) {
    const row = document.createElement('div');
    row.className = 'history-item';
    const label = document.createElement('span');
    label.className = 'grow';
    label.textContent = new Date(run.startTime).toLocaleString() + ' · ' + run.status + ' · ' +
      (run.stats?.passed || 0) + ' passed / ' + (run.stats?.failed || 0) + ' failed / ' +
      (run.stats?.totalRequests || 0) + ' total';
    const load = document.createElement('button');
    load.className = 'secondary';
    load.textContent = 'Load';
    load.addEventListener('click', () => loadHistoryRun(run.runId).catch((error) => showStatus(String(error), true)));
    const remove = document.createElement('button');
    remove.className = 'secondary';
    remove.textContent = 'Delete';
    remove.addEventListener('click', async () => {
      if (!confirm('Delete this run history entry?')) return;
      await api('/api/runs?suiteId=' + encodeURIComponent(suiteId) + '&runId=' + encodeURIComponent(run.runId), { method: 'DELETE' });
      await loadHistory();
    });
    row.append(label, load, remove);
    box.appendChild(row);
  }
}

async function loadHistoryRun(runId) {
  currentRunId = runId;
  const data = await api('/api/runs/detail?suiteId=' + encodeURIComponent(suiteId) + '&runId=' + encodeURIComponent(runId));
  renderSummaryCards(data.manifest.stats || {});
  const results = (data.summaries || []).map((summary) => ({
    name: summary.n,
    requestId: summary.r,
    status: summary.s,
    allPassed: summary.p,
    duration: summary.d + 'ms',
    httpDuration: (summary.ht !== undefined ? summary.ht : summary.d) + 'ms',
    collectionName: summary.cn,
    resultFile: summary.resultFile,
  }));
  renderResults(results);
  renderStatistics(results, []);
  switchResultTab('results');
}

function switchResultTab(tab) {
  document.querySelectorAll('#result-tabs button').forEach((button) => button.classList.toggle('active', button.dataset.tab === tab));
  $('results-panel').style.display = tab === 'results' ? 'block' : 'none';
  $('statistics-panel').style.display = tab === 'statistics' ? 'block' : 'none';
  $('history-panel').style.display = tab === 'history' ? 'block' : 'none';
}

function showTypePicker() {
  const grid = $('node-type-grid');
  grid.innerHTML = '';
  for (const type of NODE_TYPES) {
    const button = document.createElement('button');
    button.className = 'secondary';
    button.textContent = type;
    button.addEventListener('click', () => {
      $('type-modal').hidden = true;
      openNodeEditor(defaultNode(type), null).catch((error) => showStatus(String(error), true));
    });
    grid.appendChild(button);
  }
  $('type-modal').hidden = false;
}

function showBranchTypePicker(targetArray, nodePath) {
  const grid = $('node-type-grid');
  grid.innerHTML = '';
  for (const type of NODE_TYPES) {
    const button = document.createElement('button');
    button.className = 'secondary';
    button.textContent = type;
    button.addEventListener('click', () => {
      $('type-modal').hidden = true;
      const node = defaultNode(type);
      targetArray.push(node);
      markDirty(true);
      renderFlow();
      openNodeEditor(node, nodePath.concat([targetArray.length - 1])).catch((error) => showStatus(String(error), true));
    });
    grid.appendChild(button);
  }
  $('type-modal').hidden = false;
}

(async () => {
  if (!suiteId) throw new Error('Missing suite id');
  await reloadSuite();

  $('add-node').addEventListener('click', showTypePicker);
  $('type-cancel').addEventListener('click', () => { $('type-modal').hidden = true; });
  $('node-cancel').addEventListener('click', () => { $('node-modal').hidden = true; });
  $('result-modal-close').addEventListener('click', closeResultModal);
  $('result-modal').addEventListener('click', (event) => {
    if (event.target === $('result-modal')) closeResultModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('result-modal').hidden) closeResultModal();
  });
  document.querySelectorAll('#result-modal-tabs .result-modal-tab').forEach((tab) => {
    tab.addEventListener('click', () => setResultModalTab(tab.dataset.panel));
  });
  document.querySelectorAll('.result-request-subtab').forEach((tab) => {
    tab.addEventListener('click', () => setRequestSubtab(tab.dataset.panel));
  });
  $('result-body-format').addEventListener('change', renderResponseBody);
  $('result-body-copy').addEventListener('click', () => {
    copyResultBody().catch((error) => showStatus(String(error), true));
  });
  $('node-save').addEventListener('click', () => saveNodeEditor().catch((error) => showStatus(String(error), true)));
  $('save-suite').addEventListener('click', () => saveSuite().catch((error) => showStatus(String(error), true)));
  $('save-suite-2').addEventListener('click', () => saveSuite().catch((error) => showStatus(String(error), true)));
  $('run-suite').addEventListener('click', () => runSuite().catch((error) => showStatus(String(error), true)));
  $('stop-suite').addEventListener('click', () => stopSuite().catch((error) => showStatus(String(error), true)));
  $('export-html').addEventListener('click', () => exportRun('html'));
  $('export-junit').addEventListener('click', () => exportRun('junit'));
  $('suite-actions-btn').addEventListener('click', (event) => {
    event.stopPropagation();
    const menu = $('suite-actions-menu');
    menu.hidden = !menu.hidden;
  });
  document.addEventListener('click', () => {
    const menu = $('suite-actions-menu');
    if (menu) menu.hidden = true;
  });
  document.querySelectorAll('#suite-actions-menu button').forEach((button) => {
    button.addEventListener('click', () => suiteAction(button.dataset.suiteAction).catch((error) => showStatus(String(error), true)));
  });
  document.querySelectorAll('#result-tabs button').forEach((button) => button.addEventListener('click', () => switchResultTab(button.dataset.tab)));
})().catch((error) => showStatus(String(error), true));
`;

export function renderSuiteEditorPage(): string {
  return renderEditorShell({
    title: 'Test Suite',
    subtitle: 'flow, config, results, statistics, history',
    body: SUITE_BODY,
    script: SUITE_SCRIPT,
  });
}
