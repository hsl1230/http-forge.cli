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

async function startLiveRun(url, payload) {
  const started = await api(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  state.liveRunId = started.runId;
  state.liveLogIndex = 0;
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
        const entry = record.logs[i];
        setRunOutput(entry.line, entry.level);
      }
      state.liveLogIndex = record.logs.length;
      if (record.status === 'running') {
        pollLiveRun();
      } else {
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
    );
  } catch (error) {
    setRunOutput(String(error && error.message ? error.message : error), 'error');
  } finally {
    $('run-suite').disabled = false;
  }
}

let consoleLogIndex = 0;
let consoleLogTimer = null;

async function pollViewerConsole() {
  try {
    const payload = await api('/api/console/logs?since=' + consoleLogIndex);
    const entries = payload && Array.isArray(payload.entries) ? payload.entries : [];
    for (const entry of entries) setRunOutput(entry.line, entry.level);
    consoleLogIndex = payload && typeof payload.total === 'number'
      ? payload.total
      : consoleLogIndex + entries.length;
  } catch (error) {
    // Transient poll failures are ignored; the next tick retries.
  }
  consoleLogTimer = setTimeout(pollViewerConsole, 1000);
}

pollViewerConsole();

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
