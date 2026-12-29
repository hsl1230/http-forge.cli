/**
 * Standalone test-suite editor page.
 *
 * Mirrors the extension's suite layout: header actions, flow panel on the left,
 * configuration/results on the right, and node type/editor modals.
 */

import { renderEditorShell } from '../common/editor-common';
import { SUITE_FLOW_SCRIPT } from './suite-flow';
import { SUITE_MODAL_SCRIPT } from './suite-modal';
import { SUITE_NODE_EDITOR_SCRIPT } from './suite-node-editor';
import { SUITE_PICKERS_SCRIPT } from './suite-pickers';
import { SUITE_RUNS_SCRIPT } from './suite-runs';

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
      <button id="add-node" class="secondary" onclick="showTypePicker(); return false;">+ Add Node</button>
    </div>
    <div id="flow-nodes-list" style="flex:1;overflow:auto"></div>
    <div style="margin-top:.6rem"><button id="save-suite" class="secondary">Save Suite</button></div>
  </aside>
  <div class="resize-handle resize-v" id="suite-resize" title="Resize flow nodes"></div>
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
        <span class="stat stat-passed">✓ <span id="progress-passed">0</span></span>
        <span class="stat stat-warned">⚠ <span id="progress-warned">0</span></span>
        <span class="stat stat-failed">✗ <span id="progress-failed">0</span></span>
        <span class="stat stat-skipped">○ <span id="progress-skipped">0</span></span>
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
    <h3>Add Flow Node</h3>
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
// The extension's suite webview supplies environment/global completion scopes
// (collection/session stay empty there), matching its script editors.
window.getTemplateState = () => ({
  resolvedEnvironment: window.__httpForgeTemplateState && window.__httpForgeTemplateState.resolvedEnvironment,
  globalVariables: (window.__httpForgeTemplateState && window.__httpForgeTemplateState.globalVariables) || {},
  collectionVariables: {},
  sessionVariables: {},
});
const blockParentId = queryParam('block');
const blockRef = queryParam('ref');
const blockMode = Boolean(blockParentId && blockRef);
const suiteId = blockMode ? blockParentId : queryParam('id');
let suiteData = null;
let editing = null;
let liveLogIndex = 0;
let liveTimer = null;
let currentLiveRunId = null;
let currentRunId = null;
const collapsedNodes = new Set();
// Read-only previews of referenced suites, keyed by node path. Never persisted.
const suitePreviews = new Map();
const expandedSuiteNodes = new Set();
// Nested suite previews inside a referenced suite preview (read-only).
const nestedSuitePreviews = new Map();
const expandedNestedSuiteNodes = new Set();
const PREVIEW_MAX_DEPTH = 5;
// Suite Ref helpers for the node editor: available refs and cached validity.
let availableSuiteRefs = [];
const suiteRefStatus = new Map();

async function saveSuite() {
  if (blockMode) {
    const block = {
      id: (suiteData && suiteData.id) || (suiteData && suiteData.name) || 'block',
      name: (suiteData && suiteData.name) || 'Block',
      nodes: (suiteData && suiteData.nodes) || [],
    };
    await api('/api/suites/' + encodeURIComponent(suiteId) + '/external/file', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'block', ref: blockRef, content: JSON.stringify(block, null, 2) }),
    });
    markDirty(false);
    showStatus('Block saved.');
    return;
  }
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

/** Block mode edits an external block file: hide suite-only chrome. */
function applyBlockModeChrome() {
  if (!blockMode) return;
  const toolbar = document.querySelector('.suite-toolbar');
  if (toolbar) toolbar.style.display = 'none';
  const right = document.querySelector('.suite-right');
  if (right) right.style.display = 'none';
  const layout = document.querySelector('.suite-layout');
  if (layout) layout.style.gridTemplateColumns = '1fr';
  const saveButtons = document.querySelectorAll('#save-suite');
  saveButtons.forEach((button) => { button.textContent = 'Save block'; });
}

function showResultContextMenu(event, entry) {
  showEditorContextMenu(event, [
    { label: '\\u270E Edit', action: () => editResultRequest(entry) },
    { label: '\\u2197 Open Original', action: () => openOriginalResultRequest(entry) },
  ]);
}

(async () => {
  if (!suiteId) throw new Error('Missing suite id');
  applyBlockModeChrome();
  const suiteLayout = document.querySelector('.suite-layout');
  const suiteLeft = document.querySelector('.suite-left');
  const suiteResize = document.getElementById('suite-resize');
  if (suiteLayout && suiteLeft && suiteResize) {
    try {
      const saved = JSON.parse(localStorage.getItem('hf-suite-layout') || '{}');
      if (saved.left) suiteLayout.style.setProperty('--suite-left-width', saved.left + 'px');
    } catch (error) { /* ignore corrupt layout state */ }
    let drag = null;
    suiteResize.addEventListener('mousedown', (event) => {
      drag = { start: event.clientX, size: suiteLeft.offsetWidth };
      document.body.style.cursor = 'ew-resize';
      document.body.classList.add('resizing');
      event.preventDefault();
    });
    document.addEventListener('mousemove', (event) => {
      if (!drag) return;
      const width = Math.max(200, Math.min(window.innerWidth - 300, drag.size + event.clientX - drag.start));
      suiteLayout.style.setProperty('--suite-left-width', width + 'px');
    });
    document.addEventListener('mouseup', () => {
      if (!drag) return;
      drag = null;
      document.body.style.cursor = '';
      document.body.classList.remove('resizing');
      localStorage.setItem('hf-suite-layout', JSON.stringify({ left: suiteLeft.offsetWidth }));
    });
  }
  await reloadSuite();
  if (blockMode) {
    document.title = 'Block · ' + (suiteData && suiteData.name ? suiteData.name : blockRef);
  }

  setTimeout(() => {
    const addNodeBtn = $('add-node');
    if (addNodeBtn) {
      addNodeBtn.onclick = () => { showTypePicker(); return false; };
    }
  }, 0);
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
  for (const id of ['suite-name', 'suite-description', 'iterations', 'delay', 'stop-on-error']) {
    const input = $(id);
    if (!input) continue;
    input.addEventListener('input', () => markDirty(true));
    input.addEventListener('change', () => markDirty(true));
  }
})().catch((error) => showStatus(String(error), true));
`;

export function renderSuiteEditorPage(): string {
  return renderEditorShell({
    title: 'Test Suite',
    subtitle: 'flow, config, results, statistics, history',
    body: SUITE_BODY,
    script: SUITE_FLOW_SCRIPT + SUITE_NODE_EDITOR_SCRIPT + SUITE_MODAL_SCRIPT + SUITE_RUNS_SCRIPT + SUITE_PICKERS_SCRIPT + SUITE_SCRIPT,
  });
}
