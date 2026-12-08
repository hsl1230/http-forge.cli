/**
 * Standalone test-suite editor page.
 *
 * Mirrors the extension's suite layout: header actions, flow panel on the left,
 * configuration/results on the right, and node type/editor modals.
 */

import { renderEditorShell } from './editor-common';

const SUITE_BODY = `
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
      <button id="run-suite" class="primary">▶ Run</button>
      <button id="save-suite-2" class="secondary">Save</button>
      <span id="dirty-state" class="muted"></span>
    </div>
    <div id="summary-cards" class="summary-cards" hidden></div>
    <div class="tabs" id="result-tabs">
      <button data-tab="results">Results</button>
      <button data-tab="statistics">Statistics</button>
      <button data-tab="history">History</button>
    </div>
    <div id="results-panel"><div id="run-results" class="results-list">No results yet.</div></div>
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
`;

const SUITE_SCRIPT = `
const suiteId = queryParam('id');
let suiteData = null;
let editing = null;
let liveLogIndex = 0;
let liveTimer = null;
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

    const type = document.createElement('span');
    type.className = 'method';
    type.textContent = node.type || 'node';
    const label = document.createElement('strong');
    label.textContent = nodeName(node);
    const actions = document.createElement('span');
    actions.className = 'flow-actions';
    const add = (text, handler) => {
      const button = document.createElement('button');
      button.textContent = text;
      button.className = 'secondary';
      button.addEventListener('click', (event) => { event.stopPropagation(); handler(); });
      actions.appendChild(button);
    };
    add('Edit', () => openNodeEditor(node, nodePath));
    add('↑', () => { if (index > 0) { const tmp = nodes[index - 1]; nodes[index - 1] = nodes[index]; nodes[index] = tmp; markDirty(true); renderFlow(); } });
    add('↓', () => { if (index < nodes.length - 1) { const tmp = nodes[index + 1]; nodes[index + 1] = nodes[index]; nodes[index] = tmp; markDirty(true); renderFlow(); } });
    add('Delete', () => { nodes.splice(index, 1); markDirty(true); renderFlow(); });
    title.append(twisty, type, label, actions);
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

async function openNodeEditor(node, nodePath) {
  editing = { node, path: nodePath };
  $('node-modal-title').textContent = nodePath ? 'Edit ' + node.type + ' node' : 'Add ' + node.type + ' node';
  const body = $('node-modal-body');
  body.innerHTML = '';

  if (node.type === 'request') {
    const collections = await api('/api/collections');
    const collectionSelect = document.createElement('select');
    collectionSelect.id = 'node-request-collection';
    for (const collection of collections) {
      const option = document.createElement('option');
      option.value = collection.id; option.textContent = collection.name;
      collectionSelect.appendChild(option);
    }
    if (node.request && node.request.collectionId) collectionSelect.value = node.request.collectionId;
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
      if (node.request && node.request.requestId) requestSelect.value = node.request.requestId;
    };
    collectionSelect.addEventListener('change', () => loadRequests().catch((error) => showStatus(String(error), true)));
    await loadRequests();
  } else if (node.type === 'script') {
    const phaseRow = document.createElement('label'); phaseRow.className = 'setting-row';
    const phaseLabel = document.createElement('span'); phaseLabel.textContent = 'Phase';
    const phase = document.createElement('select'); phase.id = 'node-script-phase';
    for (const value of ['pre', 'post']) { const option = document.createElement('option'); option.value = value; option.textContent = value; phase.appendChild(option); }
    phase.value = node.phase || 'pre';
    phaseRow.append(phaseLabel, phase); body.appendChild(phaseRow);
    const textarea = document.createElement('textarea'); textarea.id = 'node-script-source'; textarea.value = node.script || '';
    body.appendChild(textarea);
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
    const collectionId = $('node-request-collection').value;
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
    duration.textContent = entry.duration ?? (entry.d !== undefined ? entry.d + 'ms' : '');
    row.append(icon, name, status, duration);
    if (Array.isArray(entry.consoleOutput) && entry.consoleOutput.length) {
      const details = document.createElement('details');
      const pre = document.createElement('pre');
      pre.textContent = entry.consoleOutput.join('\\n');
      details.appendChild(pre);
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
    list.push(parseMs(entry.duration ?? entry.d));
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

function pollLiveRun(runId) {
  if (liveTimer) clearTimeout(liveTimer);
  liveTimer = setTimeout(async () => {
    try {
      const record = await api('/api/live/' + encodeURIComponent(runId));
      for (let i = liveLogIndex; i < record.logs.length; i++) {
        if (window.parent !== window) {
          window.parent.postMessage({ type: 'http-forge-log', line: record.logs[i] }, '*');
        }
      }
      liveLogIndex = record.logs.length;
      const progress = record.progress || {};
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
        showStatus('Suite run ' + record.status + '.');
        await loadHistory();
      }
    } catch (error) {
      showStatus(String(error), true);
    }
  }, 500);
}

async function runSuite() {
  showStatus('Running suite…');
  liveLogIndex = 0;
  const started = await api('/api/live/run/suite', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ suiteId, environment: $('environment').value || undefined }),
  });
  switchResultTab('results');
  pollLiveRun(started.runId);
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
    row.append(label, load);
    box.appendChild(row);
  }
}

async function loadHistoryRun(runId) {
  const data = await api('/api/runs/detail?suiteId=' + encodeURIComponent(suiteId) + '&runId=' + encodeURIComponent(runId));
  renderSummaryCards(data.manifest.stats || {});
  const results = (data.summaries || []).map((summary) => ({
    name: summary.n,
    status: summary.s,
    allPassed: summary.p,
    duration: summary.d + 'ms',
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

(async () => {
  if (!suiteId) throw new Error('Missing suite id');
  await reloadSuite();

  $('add-node').addEventListener('click', showTypePicker);
  $('type-cancel').addEventListener('click', () => { $('type-modal').hidden = true; });
  $('node-cancel').addEventListener('click', () => { $('node-modal').hidden = true; });
  $('node-save').addEventListener('click', () => saveNodeEditor().catch((error) => showStatus(String(error), true)));
  $('save-suite').addEventListener('click', () => saveSuite().catch((error) => showStatus(String(error), true)));
  $('save-suite-2').addEventListener('click', () => saveSuite().catch((error) => showStatus(String(error), true)));
  $('run-suite').addEventListener('click', () => runSuite().catch((error) => showStatus(String(error), true)));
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
