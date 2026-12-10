export const SUITE_RUNS_SCRIPT = `
function renderResults(results) {
  const box = $('run-results');
  box.innerHTML = '';
  if (!results.length) {
    box.textContent = 'No per-request results.';
    return;
  }

  // Group results by collection/group for parity with VS Code's grouped results.
  const groups = new Map();
  for (const entry of results) {
    const key = entry.groupPath || entry.collectionName || entry.collectionId || 'Requests';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }

  const renderRow = (entry) => {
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
  };

  if (groups.size <= 1) {
    for (const entry of results) renderRow(entry);
    return;
  }

  for (const [groupName, entries] of groups) {
    const header = document.createElement('div');
    header.className = 'result-group-header';
    header.textContent = groupName + ' (' + entries.length + ')';
    header.style.cursor = 'pointer';
    header.style.fontWeight = 'bold';
    header.style.padding = '.4rem .6rem';
    header.style.borderBottom = '1px solid var(--line)';
    const groupBody = document.createElement('div');
    groupBody.className = 'result-group-body';
    header.addEventListener('click', () => {
      groupBody.hidden = !groupBody.hidden;
    });
    box.appendChild(header);
    box.appendChild(groupBody);
    const prevBox = box;
    // render into groupBody
    const origAppend = box.appendChild.bind(box);
    // temporarily redirect
    for (const entry of entries) {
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
      row.addEventListener('contextmenu', (e) => { e.preventDefault(); showResultContextMenu(e, entry); });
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
      groupBody.appendChild(row);
    }
  }
  return;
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
        void refreshSuiteRefContext();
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
`;
