export const SUITE_RUNS_SCRIPT = `
const RESULT_VIRTUAL_THRESHOLD = 300;
const RESULT_VIRTUAL_ROW_HEIGHT = 36;
const RESULT_VIRTUAL_BUFFER = 8;
let resultGroupCache = null;
const resultCollapsedGroups = new Set();
let resultVirtualItems = [];
let resultVirtualStart = -1;
let resultVirtualEnd = -1;
let resultFollowEnabled = true;
let suiteStopRequested = false;

function setSuiteRunControls(running) {
  const runButton = $('run-suite');
  const suitesButton = $('suite-actions-btn');
  const stopButton = $('stop-suite');
  if (runButton) runButton.disabled = Boolean(running);
  if (suitesButton) suitesButton.disabled = Boolean(running);
  if (stopButton) stopButton.disabled = !running;
}

/** Match the extension's segmented progress bar: passed / warned / failed / remaining. */
function renderSuiteProgressBar(stats) {
  const bar = $('progress-bar');
  if (!bar) return;
  const total = Math.max(0, Number(stats && stats.total) || 0);
  const passed = Math.max(0, Math.min(total, Number(stats && stats.passed) || 0));
  const warned = Math.max(0, Math.min(total - passed, Number(stats && stats.warned) || 0));
  const failed = Math.max(0, Math.min(total - passed - warned, Number(stats && stats.failed) || 0));
  const passEnd = total > 0 ? (passed / total) * 100 : 0;
  const warnEnd = total > 0 ? ((passed + warned) / total) * 100 : 0;
  const failEnd = total > 0 ? ((passed + warned + failed) / total) * 100 : 0;
  bar.style.width = total > 0 ? '100%' : '0%';
  bar.style.setProperty('--pass-end', passEnd + '%');
  bar.style.setProperty('--warn-end', warnEnd + '%');
  bar.style.setProperty('--fail-end', failEnd + '%');
}

function resultGroupKey(entry) {
  return entry.groupPath || entry.collectionName || entry.collectionId || 'Requests';
}

function resultPassed(entry) {
  return entry.allPassed !== false && entry.p !== false && entry.passed !== false;
}

function createResultGroupHeader(label, groupType, collapsed, onToggle) {
  const header = document.createElement('div');
  header.className = 'result-group-header' + (collapsed ? ' collapsed' : '');
  header.title = collapsed ? 'Click to expand' : 'Click to collapse';
  const toggle = document.createElement('span');
  toggle.className = 'group-header-toggle';
  toggle.textContent = collapsed ? '▸' : '▾';
  const icon = document.createElement('span');
  icon.className = 'group-header-icon';
  icon.textContent = groupType === 'block' ? '🧩' : '📁';
  const name = document.createElement('span');
  name.className = 'group-header-label';
  name.textContent = label;
  header.append(toggle, icon, name);
  if (onToggle) header.addEventListener('click', onToggle);
  return header;
}

function createResultRow(entry, compact) {
  const passed = resultPassed(entry);
  const warned = passed && entry.warned === true;
  const row = document.createElement('div');
  row.className = 'result-item ' + (passed ? (warned ? 'warned' : 'pass') : 'fail');
  const icon = document.createElement('span');
  icon.className = 'status-icon';
  icon.textContent = passed ? (warned ? '⚠' : '✓') : '✗';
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
  row.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    showResultContextMenu(event, entry);
  });
  const menuBtn = document.createElement('button');
  menuBtn.className = 'btn secondary btn-sm';
  menuBtn.textContent = '⋯';
  menuBtn.style.marginLeft = 'auto';
  menuBtn.addEventListener('click', (event) => { event.stopPropagation(); showResultContextMenu(event, entry); });
  row.append(icon, name, status, duration, menuBtn);
  const consoleOutput = Array.isArray(entry.consoleOutput) ? entry.consoleOutput : [];
  if (!compact && consoleOutput.length) {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Console output';
    details.appendChild(summary);
    const pre = document.createElement('pre');
    pre.textContent = consoleOutput.join('\\n');
    details.appendChild(pre);
    details.addEventListener('click', (event) => event.stopPropagation());
    row.appendChild(details);
  }
  return row;
}

function groupResults(results) {
  const groups = new Map();
  for (const entry of results) {
    const key = resultGroupKey(entry);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  return groups;
}

function rebuildResultDisplayItems() {
  const items = [];
  if (!resultGroupCache) {
    resultVirtualItems = items;
    return items;
  }
  if (resultGroupCache.size <= 1) {
    for (const entries of resultGroupCache.values()) {
      for (const entry of entries) items.push({ kind: 'result', entry });
    }
  } else {
    for (const [name, entries] of resultGroupCache) {
      const collapsed = resultCollapsedGroups.has(name);
      const groupType = entries[0] && entries[0].groupType;
      items.push({ kind: 'group', key: name, label: name, count: entries.length, collapsed, groupType });
      if (!collapsed) {
        for (const entry of entries) items.push({ kind: 'result', entry });
      }
    }
  }
  resultVirtualItems = items;
  return items;
}

function ensureResultVirtualShell(box) {
  if (!box.querySelector('.virtual-spacer')) {
    const spacer = document.createElement('div');
    spacer.className = 'virtual-spacer';
    box.appendChild(spacer);
  }
  if (!box.querySelector('.virtual-items')) {
    const items = document.createElement('div');
    items.className = 'virtual-items';
    box.appendChild(items);
  }
}

function renderResultVirtualWindow(box) {
  if (!box || !box.classList.contains('virtualized')) return;
  const spacer = box.querySelector('.virtual-spacer');
  const container = box.querySelector('.virtual-items');
  if (!spacer || !container) return;
  const total = resultVirtualItems.length;
  spacer.style.height = (total * RESULT_VIRTUAL_ROW_HEIGHT) + 'px';
  const viewport = box.clientHeight || 420;
  const start = Math.max(0, Math.floor(box.scrollTop / RESULT_VIRTUAL_ROW_HEIGHT) - RESULT_VIRTUAL_BUFFER);
  const end = Math.min(total, start + Math.ceil(viewport / RESULT_VIRTUAL_ROW_HEIGHT) + RESULT_VIRTUAL_BUFFER * 2);
  if (start === resultVirtualStart && end === resultVirtualEnd && container.childElementCount === end - start) return;
  resultVirtualStart = start;
  resultVirtualEnd = end;
  container.style.top = (start * RESULT_VIRTUAL_ROW_HEIGHT) + 'px';
  const fragment = document.createDocumentFragment();
  for (let index = start; index < end; index++) {
    const item = resultVirtualItems[index];
    if (!item) continue;
    if (item.kind === 'group') {
      fragment.appendChild(createResultGroupHeader(item.label, item.groupType, item.collapsed, () => toggleResultGroup(item.key)));
    } else {
      fragment.appendChild(createResultRow(item.entry, true));
    }
  }
  container.innerHTML = '';
  container.appendChild(fragment);
}

function bindResultVirtualScroll(box) {
  if (box.__resultVirtualBound) return;
  box.__resultVirtualBound = true;
  box.addEventListener('scroll', () => {
    if (!box.classList.contains('virtualized')) return;
    const atBottom = box.clientHeight > 0
      && box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    resultFollowEnabled = atBottom;
    renderResultVirtualWindow(box);
  });
}

function toggleResultGroup(key) {
  if (resultCollapsedGroups.has(key)) resultCollapsedGroups.delete(key);
  else resultCollapsedGroups.add(key);
  rebuildResultDisplayItems();
  const box = $('run-results');
  if (!box) return;
  resultVirtualStart = -1;
  resultVirtualEnd = -1;
  renderResultVirtualWindow(box);
}

function renderResultGroupsRich(box, groups) {
  if (groups.size <= 1) {
    for (const entries of groups.values()) {
      for (const entry of entries) box.appendChild(createResultRow(entry, false));
    }
    return;
  }
  for (const [groupName, entries] of groups) {
    const groupBody = document.createElement('div');
    groupBody.className = 'result-group-body';
    const header = createResultGroupHeader(groupName, entries[0] && entries[0].groupType, false, () => { groupBody.hidden = !groupBody.hidden; });
    box.appendChild(header);
    box.appendChild(groupBody);
    for (const entry of entries) groupBody.appendChild(createResultRow(entry, false));
  }
}

function renderResults(results, options) {
  const box = $('run-results');
  if (!box) return;
  const entries = Array.isArray(results) ? results : [];
  const wasVirtual = box.classList.contains('virtualized');
  const previousScroll = box.scrollTop;
  const wasAtBottom = wasVirtual && box.clientHeight > 0
    && box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  const follow = Boolean(options && options.follow) && resultFollowEnabled;
  box.innerHTML = '';
  if (!entries.length) {
    box.classList.remove('virtualized');
    box.textContent = 'No per-request results.';
    resultGroupCache = null;
    resultVirtualItems = [];
    resultVirtualStart = -1;
    resultVirtualEnd = -1;
    return;
  }

  resultGroupCache = groupResults(entries);
  const items = rebuildResultDisplayItems();
  const virtual = entries.length > RESULT_VIRTUAL_THRESHOLD;
  box.classList.toggle('virtualized', virtual);
  if (!virtual) {
    renderResultGroupsRich(box, resultGroupCache);
    return;
  }

  ensureResultVirtualShell(box);
  bindResultVirtualScroll(box);
  const totalHeight = items.length * RESULT_VIRTUAL_ROW_HEIGHT;
  const spacer = box.querySelector('.virtual-spacer');
  if (spacer) spacer.style.height = totalHeight + 'px';
  box.scrollTop = (follow || wasAtBottom)
    ? Math.max(0, totalHeight - (box.clientHeight || 420))
    : Math.min(previousScroll, Math.max(0, totalHeight - (box.clientHeight || 420)));
  resultVirtualStart = -1;
  resultVirtualEnd = -1;
  renderResultVirtualWindow(box);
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
  // Match VS Code: the denominator never falls behind the executed count.
  const total = Math.max(progress.total || 0, current);
  $('progress-text').textContent = current + ' / ' + total;
  renderSuiteProgressBar({
    total,
    passed: progress.passed,
    warned: progress.warned,
    failed: progress.failed,
    skipped: progress.skipped,
  });
  $('progress-passed').textContent = progress.passed || 0;
  $('progress-warned').textContent = progress.warned || 0;
  $('progress-failed').textContent = progress.failed || 0;
  $('progress-skipped').textContent = progress.skipped || 0;
  const running = record.status === 'running' && !suiteStopRequested;
  setSuiteRunControls(running);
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
          const entry = record.logs[i];
          window.parent.postMessage({ type: 'http-forge-log', line: entry.line, level: entry.level, timestamp: entry.timestamp }, '*');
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
      renderResults(record.results || [], { follow: true });
      renderStatistics(record.results || [], []);
      if (record.status === 'running') {
        pollLiveRun(runId);
      } else {
        suiteStopRequested = false;
        setSuiteRunControls(false);
        showStatus('Suite run ' + record.status + '.');
        await loadHistory();
        void refreshSuiteRefContext();
      }
    } catch (error) {
      suiteStopRequested = false;
      setSuiteRunControls(false);
      showStatus(String(error), true);
    }
  }, 500);
}

async function runSuite() {
  showStatus('Running suite…');
  suiteStopRequested = false;
  liveLogIndex = 0;
  currentRunId = null;
  resultFollowEnabled = true;
  resultCollapsedGroups.clear();
  $('progress-section').hidden = false;
  renderSuiteProgressBar({ total: 0 });
  $('progress-passed').textContent = '0';
  $('progress-warned').textContent = '0';
  $('progress-failed').textContent = '0';
  $('progress-skipped').textContent = '0';
  $('progress-text').textContent = '0 / 0';
  setSuiteRunControls(true);
  let started;
  try {
    started = await api('/api/live/run/suite', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ suiteId, environment: $('environment').value || undefined }),
    });
  } catch (error) {
    suiteStopRequested = false;
    setSuiteRunControls(false);
    throw error;
  }
  currentLiveRunId = started.runId;
  if (suiteStopRequested) void stopSuite();
  switchResultTab('results');
  pollLiveRun(started.runId);
}

async function stopSuite() {
  suiteStopRequested = true;
  setSuiteRunControls(false);
  if (!currentLiveRunId) return;
  try {
    await api('/api/live/' + encodeURIComponent(currentLiveRunId) + '/stop', { method: 'POST' });
    showStatus('Stop requested.');
  } catch (error) {
    suiteStopRequested = false;
    setSuiteRunControls(true);
    throw error;
  }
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
  resultFollowEnabled = true;
  resultCollapsedGroups.clear();
  const data = await api('/api/runs/detail?suiteId=' + encodeURIComponent(suiteId) + '&runId=' + encodeURIComponent(runId));
  const stats = data.manifest.stats || {};
  renderSummaryCards(stats);
  const historyTotal = stats.totalRequests ?? ((stats.passed || 0) + (stats.warned || 0) + (stats.failed || 0) + (stats.skipped || 0));
  $('progress-section').hidden = false;
  renderSuiteProgressBar({
    total: historyTotal,
    passed: stats.passed,
    warned: stats.warned,
    failed: stats.failed,
    skipped: stats.skipped,
  });
  $('progress-text').textContent = historyTotal + ' / ' + historyTotal;
  $('progress-passed').textContent = stats.passed || 0;
  $('progress-warned').textContent = stats.warned || 0;
  $('progress-failed').textContent = stats.failed || 0;
  $('progress-skipped').textContent = stats.skipped || 0;
  const results = (data.summaries || []).map((summary) => ({
    name: summary.n,
    requestId: summary.r,
    status: summary.s,
    allPassed: summary.p,
    warned: summary.w === true,
    groupPath: summary.gp,
    groupType: summary.gt,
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
`;
