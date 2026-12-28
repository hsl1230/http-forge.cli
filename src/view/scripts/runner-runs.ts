export const RUNNER_RUNS_SCRIPT = `
function setRequestLoading(loading) {
  const overlay = $('request-loading-overlay');
  if (overlay) overlay.classList.toggle('hidden', !loading);
}

async function runSelected() {
  if (!state.selectedId) return;
  const payload = {
    collectionId: state.collectionId,
    requestId: state.selectedId,
    environment: $('environment').value || undefined,
    method: $('method-editor').value,
    url: $('url-editor').value,
    headers: paramCollectEnabled($('headers-editor') || document.createElement('div')),
    query: paramCollectEnabled($('query-editor') || document.createElement('div')),
    variables: paramCollectEnabled($('variables-editor') || document.createElement('div')),
    settings: collectSettings(),
  };
  const scripts = collectMountedScripts();
  if (scripts) payload.scripts = scripts;
  const requestType = currentRequestType();
  payload.requestType = requestType;
  if (requestType === 'websocket') {
    payload.method = 'GET';
    payload.websocket = collectWebSocketConfig();
  } else {
    payload.body = collectRequestBody();
  }
  const runButton = $('run');
  runButton.disabled = true;
  runButton.textContent = 'Running…';
  setRequestLoading(true);
  try {
    state.response = await api('/api/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    state.responseTab = requestType === 'websocket' ? 'frames' : 'body';
    const channelEntries = Array.isArray(state.response.consoleLog) ? state.response.consoleLog : [];
    for (const entry of channelEntries) {
      setRunOutput(entry.line, entry.level, entry.timestamp);
    }
  } catch (error) {
    state.response = { error: String(error && error.message ? error.message : error) };
    setRunOutput(state.response.error, 'error');
  } finally {
    setRequestLoading(false);
    runButton.disabled = false;
    runButton.textContent = 'Send';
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
