export const RUNNER_RUNS_SCRIPT = `
async function runSelected() {
  if (!state.selectedId) return;
  const payload = {
    collectionId: state.collectionId,
    requestId: state.selectedId,
    environment: $('environment').value || undefined,
    method: $('method-editor').value,
    url: $('url-editor').value,
    headers: collectKv($('headers-editor') || document.createElement('div')),
    query: collectKv($('query-editor') || document.createElement('div')),
    variables: collectKv($('variables-editor') || document.createElement('div')),
    settings: collectSettings(),
  };
  const scripts = collectMountedScripts();
  if (scripts) payload.scripts = scripts;
  const bodyEditor = $('body-editor');
  const originalBody = (state.detail && state.detail.body && state.detail.body.content) || '';
  if (bodyEditor && bodyEditor.value !== originalBody) payload.body = bodyEditor.value;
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
    if (Array.isArray(state.response.consoleOutput)) {
      for (const line of state.response.consoleOutput) {
        setRunOutput(line, 'info');
      }
    }
    setRunOutput(
      payload.method + ' ' + payload.url + ' → ' + state.response.status + ' (' + (state.response.responseTime ?? state.response.duration) + 'ms)',
      state.response.ok ? 'info' : 'warn',
    );
  } catch (error) {
    state.response = { error: String(error && error.message ? error.message : error) };
    setRunOutput(state.response.error, 'error');
  } finally {
    runButton.disabled = false;
    runButton.textContent = 'Run request';
    renderResponse();
  }
}

async function showRequestHistory() {
  if (!state.collectionId || !state.selectedId) {
    setRunOutput('Select a request first.', 'warn');
    return;
  }
  const environment = $('environment').value || state.selectedEnvironment;
  const data = await api('/api/history?collectionId=' + encodeURIComponent(state.collectionId) + '&requestId=' + encodeURIComponent(state.selectedId) + '&environment=' + encodeURIComponent(environment));
  const entries = (data && Array.isArray(data.requests)) ? data.requests : [];
  const box = $('history-list');
  box.innerHTML = '';
  if (!entries.length) {
    box.textContent = 'No history for this request.';
    $('history-modal').hidden = false;
    return;
  }
  for (const entry of entries.slice().reverse()) {
    const row = document.createElement('div');
    row.className = 'history-item';
    const label = document.createElement('span');
    label.className = 'grow';
    const time = entry.timestamp ? new Date(entry.timestamp).toLocaleString() : '';
    const status = entry.response ? entry.response.status : '';
    label.textContent = time + ' · ' + status + ' · ' + (entry.environment || '');
    const viewBtn = document.createElement('button');
    viewBtn.className = 'secondary';
    viewBtn.textContent = 'View';
    viewBtn.addEventListener('click', async () => {
      try {
        const full = await api('/api/history/response?collectionId=' + encodeURIComponent(state.collectionId) + '&requestId=' + encodeURIComponent(state.selectedId) + '&entryId=' + encodeURIComponent(entry.id) + '&environment=' + encodeURIComponent(environment));
        state.response = full ? { status: full.status, statusText: full.statusText, headers: full.headers, cookies: full.cookies, body: full.body, duration: full.time, consoleOutput: [] } : state.response;
        state.responseTab = 'body';
        renderResponse();
        $('history-modal').hidden = true;
        setRunOutput('Loaded history entry.', 'info');
      } catch (error) {
        setRunOutput(String(error && error.message ? error.message : error), 'error');
      }
    });
    const replayBtn = document.createElement('button');
    replayBtn.className = 'secondary';
    replayBtn.textContent = 'Replay';
    replayBtn.addEventListener('click', () => {
      const sent = entry.sentRequest;
      if (sent) {
        $('method-editor').value = sent.method || 'GET';
        $('url-editor').value = sent.url || '';
        // headers
        const headersBox = $('headers-editor');
        if (headersBox && sent.headers) {
          headersBox.innerHTML = '';
          for (const [k, v] of Object.entries(sent.headers)) {
            // reuse kvRow via DOM
          }
        }
      }
      $('history-modal').hidden = true;
      showStatus('Replayed from history.');
    });
    row.append(label, viewBtn, replayBtn);
    box.appendChild(row);
  }
  $('history-modal').hidden = false;
}

`;
