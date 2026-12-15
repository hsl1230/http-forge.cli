export const RUNNER_INIT_SCRIPT = `
async function init() {
  state.workspace = window.__FORGE_VIEWER__;

  const methodEditor = $('method-editor');
  for (const method of METHODS) {
    const option = document.createElement('option');
    option.value = method; option.textContent = method;
    methodEditor.appendChild(option);
  }
  attachCompletion($('url-editor'), inputCompletionProvider('url'));

  const variablePayload = await api('/api/variables').catch(() => ({ variables: [] }));
  window.__forgeVariableKeys = variablePayload.variables || [];

  await loadTree();
  await loadRequests({ selectFirst: false });
  initResizers();
  const initialParams = new URLSearchParams(location.search);
  const initialSuiteId = initialParams.get('suiteId');
  const initialSlug = initialParams.get('slug');
  const initialRequestId = initialParams.get('requestId');
  if (initialSuiteId && initialSlug) {
    await openSuiteRequest(initialSuiteId, initialSlug);
  } else if (initialRequestId) {
    await openRequestTarget({ collectionId: state.collectionId, requestId: initialRequestId });
  }

  $('clear-console').addEventListener('click', () => clearConsole());
  window.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.type === 'http-forge-log') setRunOutput(data.line, data.level, data.timestamp);
    if (data.type === 'http-forge-open-request') openRequestTarget(data).catch(showError);
    if (data.type === 'http-forge-environment-activated' && data.name) selectEnvironment(data.name).catch(showError);
    if (data.type === 'http-forge-dirty') {
      const tab = state.tabs.find((entry) => entry.frame && entry.frame.contentWindow === event.source);
      if (tab) {
        tab.dirty = Boolean(data.dirty);
        syncTabDirtyIndicators();
      }
    }
  });
  const requestPane = $('request-pane');
  if (requestPane) {
    requestPane.addEventListener('input', () => markActiveRequestDirty());
    requestPane.addEventListener('change', () => markActiveRequestDirty());
  }
  $('search').addEventListener('input', () => {
    renderCollectionTree();
    renderSuiteTree();
  });
  $('environment').addEventListener('change', () => { selectEnvironment($('environment').value).catch(showError); });
  $('run').addEventListener('click', runSelected);
  $('save').addEventListener('click', saveSelected);
  $('reset').addEventListener('click', () => {
    const reset = state.suiteRequest
      ? openSuiteRequest(state.suiteRequest.suiteId, state.suiteRequest.slug)
      : (state.selectedId ? selectRequest(state.selectedId) : Promise.resolve());
    reset.then(() => clearActiveRequestDirty()).catch(showError);
  });
  $('history').addEventListener('click', () => showRequestHistory().catch(showError));
  $('history-close').addEventListener('click', () => { $('history-modal').hidden = true; });
  $('history-modal').addEventListener('click', (event) => { if (event.target === $('history-modal')) $('history-modal').hidden = true; });
  $('new-collection').addEventListener('click', createCollection);
  $('import-collection').addEventListener('click', openImportCollectionDialog);
  $('import-collection-file').addEventListener('change', updateImportCollectionSubmit);
  $('import-collection-submit').addEventListener('click', () => submitImportCollection().catch(showError));
  $('import-collection-cancel').addEventListener('click', closeImportCollectionDialog);
  $('import-collection-modal').addEventListener('click', (event) => {
    if (event.target === $('import-collection-modal')) closeImportCollectionDialog();
  });
  $('new-folder').addEventListener('click', createFolder);
  $('new-request').addEventListener('click', createRequest);
  $('rename-item').addEventListener('click', renameItem);
  $('delete-item').addEventListener('click', deleteItem);
  $('new-suite').addEventListener('click', createSuite);
  $('rename-suite').addEventListener('click', renameSuite);
  $('delete-suite').addEventListener('click', deleteSuite);
  $('new-environment').addEventListener('click', createEnvironment);
  $('delete-environment').addEventListener('click', deleteEnvironment);
  $('refresh-collections').addEventListener('click', () => loadTree().catch(showError));
  $('refresh-suites').addEventListener('click', () => loadTree().catch(showError));
  $('refresh-environments').addEventListener('click', () => loadTree().catch(showError));
  const saveStatusClose = $('save-status-close');
  if (saveStatusClose) {
    saveStatusClose.addEventListener('click', () => {
      const status = $('save-status');
      if (status) status.hidden = true;
    });
  }
  $('run-suite').addEventListener('click', runSelectedSuite);
  $('run-collection').addEventListener('click', runSelectedCollection);
  document.querySelectorAll('#request-tabs button').forEach((button) => {
    button.addEventListener('click', () => {
      state.tab = button.dataset.tab;
      document.querySelectorAll('#request-tabs button').forEach((candidate) => {
        candidate.classList.toggle('active', candidate.dataset.tab === state.tab);
      });
      document.querySelectorAll('#editor .pane').forEach((pane) => {
        pane.style.display = pane.dataset.pane === state.tab ? 'block' : 'none';
      });
      if (state.tab === 'scripts') {
        const box = document.querySelector('#editor .pane[data-pane="scripts"]');
        if (box && box.dataset.built !== '1' && typeof box._buildScriptsPane === 'function') box._buildScriptsPane();
      }
    });
  });
  document.querySelectorAll('#response-tabs button').forEach((button) => {
    button.addEventListener('click', () => { state.responseTab = button.dataset.tab; renderResponse(); });
  });
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); runSelected(); }
  });
}
`;
