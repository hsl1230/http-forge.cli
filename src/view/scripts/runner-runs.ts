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
    if (typeof refreshHttpForgeCompletionState === 'function') {
      refreshHttpForgeCompletionState(state.collectionId).catch(() => {});
    }
    if (typeof refreshRequestHistory === 'function') refreshRequestHistory();
  }
}



`;
