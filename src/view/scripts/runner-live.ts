export const RUNNER_LIVE_SCRIPT = `
function setRunOutput(value, level) {
  const output = $('console-output');
  if (!output) return;
  const line = document.createElement('div');
  line.className = 'console-line ' + (level || 'info');
  line.textContent = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  output.appendChild(line);
  output.scrollTop = output.scrollHeight;
}

function logRunSummary(label, result) {
  const summary = result && result.summary ? result.summary : {};
  const total = summary.total !== undefined ? ' (' + summary.total + ' total)' : '';
  setRunOutput(
    label + ': ' + (summary.passed || 0) + ' passed, ' + (summary.failed || 0) + ' failed, ' +
    (summary.warned || 0) + ' warned' + total,
    (summary.failed || 0) > 0 ? 'warn' : 'info',
  );
}

function logLiveSummary(record) {
  const summary = record.summary || record.progress || {};
  const total = summary.total !== undefined ? ' (' + summary.total + ' total)' : '';
  setRunOutput(
    'Live run ' + record.status + ': ' + (summary.passed || 0) + ' passed, ' +
    (summary.failed || 0) + ' failed, ' + (summary.warned || 0) + ' warned' + total,
    record.status === 'error' ? 'error' : ((summary.failed || 0) > 0 ? 'warn' : 'info'),
  );
}

async function startLiveRun(url, payload, label) {
  const started = await api(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  state.liveRunId = started.runId;
  state.liveLogIndex = 0;
  setRunOutput('Started ' + label);
  pollLiveRun();
}

function pollLiveRun() {
  if (!state.liveRunId) return;
  if (state.liveTimer) clearTimeout(state.liveTimer);
  state.liveTimer = setTimeout(async () => {
    const runId = state.liveRunId;
    if (!runId) return;
    try {
      const record = await api('/api/live/' + encodeURIComponent(runId));
      for (let i = state.liveLogIndex; i < record.logs.length; i++) {
        setRunOutput(record.logs[i], record.status === 'error' && i === record.logs.length - 1 ? 'error' : 'info');
      }
      state.liveLogIndex = record.logs.length;
      if (record.status === 'running') {
        pollLiveRun();
      } else {
        logLiveSummary(record);
        state.liveRunId = null;
      }
    } catch (error) {
      setRunOutput(String(error && error.message ? error.message : error), 'error');
      state.liveRunId = null;
    }
  }, 500);
}

async function runSelectedSuite() {
  if (state.selectedSuiteIds.length > 1) {
    await runSelectedSuites(state.selectedSuiteIds);
    return;
  }
  const suiteId = state.selectedSuiteId || state.selectedSuiteIds[0];
  if (!suiteId) {
    setRunOutput('Select a test suite in the tree first.');
    return;
  }
  $('run-suite').disabled = true;
  try {
    await startLiveRun(
      '/api/live/run/suite',
      { suiteId, environment: $('environment').value || undefined },
      'suite run',
    );
  } catch (error) {
    setRunOutput(String(error && error.message ? error.message : error), 'error');
  } finally {
    $('run-suite').disabled = false;
  }
}

async function runSelectedCollection() {
  if (!state.collectionId) return;
  $('run-collection').disabled = true;
  try {
    await runCollectionById(state.collectionId);
  } finally {
    $('run-collection').disabled = false;
  }
}

`;
