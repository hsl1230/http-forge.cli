export const RUNNER_LIVE_SCRIPT = `
const CONSOLE_HISTORY_LIMIT = 2000;
const CONSOLE_LEVELS = ['debug', 'info', 'warn', 'error', 'off'];
const CONSOLE_LEVEL_RANK = { debug: 0, info: 1, warn: 2, error: 3 };
let consoleHistory = [];
let consoleLevel = 'debug';

function formatConsoleTimestamp(value) {
  const date = value ? new Date(value) : new Date();
  if (isNaN(date.getTime())) return '';
  const pad = (n, width) => String(n).padStart(width || 2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
    + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds())
    + '.' + pad(date.getMilliseconds(), 3);
}

function consoleLevelVisible(level) {
  if (consoleLevel === 'off') return false;
  const rank = CONSOLE_LEVEL_RANK[level] === undefined ? CONSOLE_LEVEL_RANK.info : CONSOLE_LEVEL_RANK[level];
  return rank >= (CONSOLE_LEVEL_RANK[consoleLevel] || 0);
}

function renderConsoleEntry(entry) {
  const output = $('console-output');
  if (!output) return;
  const line = document.createElement('div');
  line.className = 'console-line ' + (entry.level || 'info');
  line.textContent = formatConsoleTimestamp(entry.timestamp) + ' [' + (entry.level || 'info') + '] ' + entry.line;
  output.appendChild(line);
  output.scrollTop = output.scrollHeight;
}

function renderConsoleHistory() {
  const output = $('console-output');
  if (!output) return;
  output.innerHTML = '';
  for (const entry of consoleHistory) {
    if (consoleLevelVisible(entry.level)) renderConsoleEntry(entry);
  }
}

function setRunOutput(value, level, timestamp) {
  const entry = {
    line: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
    level: level || 'info',
    timestamp: timestamp || new Date().toISOString(),
  };
  consoleHistory.push(entry);
  if (consoleHistory.length > CONSOLE_HISTORY_LIMIT) consoleHistory.shift();
  if (consoleLevelVisible(entry.level)) renderConsoleEntry(entry);
}

function setConsoleLevel(level) {
  consoleLevel = CONSOLE_LEVELS.includes(level) ? level : 'debug';
  try { localStorage.setItem('httpForge.console.level', consoleLevel); } catch (error) { /* ignore */ }
  renderConsoleHistory();
}

function clearConsole() {
  consoleHistory = [];
  const output = $('console-output');
  if (output) output.innerHTML = '';
}

function initConsoleLevel() {
  const select = $('console-level');
  if (!select) return;
  let stored = 'debug';
  try { stored = localStorage.getItem('httpForge.console.level') || 'debug'; } catch (error) { /* ignore */ }
  consoleLevel = CONSOLE_LEVELS.includes(stored) ? stored : 'debug';
  select.value = consoleLevel;
  select.addEventListener('change', () => setConsoleLevel(select.value));
}

initConsoleLevel();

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
        setRunOutput(entry.line, entry.level, entry.timestamp);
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
    for (const entry of entries) setRunOutput(entry.line, entry.level, entry.timestamp);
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
