export const RUNNER_CRUD_SCRIPT = `
async function runCollectionById(collectionId, collectionName) {
  try {
    const created = await api('/api/suites/temp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ collectionId }),
    });
    openEditorTab({
      key: 'suite:' + created.id,
      title: 'Suite: ' + (collectionName || created.name || 'Collection'),
      icon: 'beaker',
      iconColor: 'var(--chart-blue)',
      type: 'iframe',
      url: '/suite.html?id=' + encodeURIComponent(created.id) + '&embedded=1',
    });
  } catch (error) {
    setRunOutput(String(error && error.message ? error.message : error), 'error');
  }
}

async function runFolderFor(collectionId, folderPath) {
  try {
    const created = await api('/api/suites/temp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ collectionId, folderPath, recursive: true }),
    });
    openEditorTab({
      key: 'suite:' + created.id,
      title: 'Suite: ' + (created.name || 'Folder'),
      icon: 'beaker',
      iconColor: 'var(--chart-blue)',
      type: 'iframe',
      url: '/suite.html?id=' + encodeURIComponent(created.id) + '&embedded=1',
    });
  } catch (error) {
    setRunOutput(String(error && error.message ? error.message : error), 'error');
  }
}

async function openCompositeSuitePlan(payload) {
  const created = await api('/api/suites/composite', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  openEditorTab({
    key: 'suite:' + created.id,
    title: 'Suite: ' + created.name,
    icon: 'beaker',
    iconColor: 'var(--chart-blue)',
    type: 'iframe',
    url: '/suite.html?id=' + encodeURIComponent(created.id) + '&embedded=1',
  });
  return created;
}

async function runAllSuitesInFolder(folderPath) {
  try {
    await openCompositeSuitePlan({ folderPath });
  } catch (error) {
    setRunOutput(String(error && error.message ? error.message : error), 'error');
  }
}

async function runSelectedSuites(suiteIds) {
  if (!suiteIds || !suiteIds.length) {
    setRunOutput('Select at least one test suite in the tree first.');
    return;
  }
  try {
    await openCompositeSuitePlan({ suiteIds });
  } catch (error) {
    setRunOutput(String(error && error.message ? error.message : error), 'error');
  }
}


let saveStatusTimer = null;

function showSaveStatus(message, duration) {
  const status = $('save-status');
  const text = $('save-status-text');
  if (!status || !text) return;
  text.textContent = message;
  status.hidden = false;
  if (saveStatusTimer) clearTimeout(saveStatusTimer);
  saveStatusTimer = duration ? setTimeout(() => { status.hidden = true; }, duration) : null;
}

async function renameEnvironment(oldName) {
  const newName = window.prompt('New environment name', oldName);
  if (!newName || !newName.trim() || newName.trim() === oldName) return;
  await api('/api/environments/' + encodeURIComponent(oldName) + '/rename', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  if (state.selectedEnvironment === oldName) state.selectedEnvironment = newName.trim();
  if (state.tree && state.tree.selectedEnvironment === oldName) state.tree.selectedEnvironment = newName.trim();
  await loadTree(state.collectionId);
  syncEnvironmentSelect();
  showStatus('Environment renamed.');
}

async function duplicateCollection(collectionId, name) {
  const newName = window.prompt('Duplicate collection name', name + ' (Copy)');
  if (!newName || !newName.trim()) return;
  await api('/api/collections/' + encodeURIComponent(collectionId) + '/duplicate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  await loadTree(state.collectionId);
  showStatus('Collection duplicated.');
}

async function duplicateFolder(collectionId, folderId, name) {
  const newName = window.prompt('Duplicate folder name', name + ' (Copy)');
  if (!newName || !newName.trim()) return;
  await api('/api/collections/' + encodeURIComponent(collectionId) + '/folders/' + encodeURIComponent(folderId) + '/duplicate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  await loadTree(state.collectionId);
  showStatus('Folder duplicated.');
}

async function duplicateEnvironment(name) {
  const newName = window.prompt('Duplicate environment name', name + ' (Copy)');
  if (!newName || !newName.trim()) return;
  await api('/api/environments/' + encodeURIComponent(name) + '/duplicate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  await loadTree(state.collectionId);
  syncEnvironmentSelect();
  showStatus('Environment duplicated.');
}

async function loadRequests(options) {
  if (!state.collectionId) {
    state.requests = [];
    state.selectedId = null;
    state.detail = null;
    state.response = null;
    renderList();
    renderRequest();
    renderResponse();
    return;
  }
  state.requests = await api('/api/requests?collectionId=' + encodeURIComponent(state.collectionId));
  state.selectedId = null;
  state.detail = null;
  state.response = null;
  renderList();
  renderRequest();
  renderResponse();
  const selectFirst = !options || options.selectFirst !== false;
  if (selectFirst && state.requests[0]) await selectRequest(state.requests[0].id);
}

async function saveSelected() {
  if (!state.selectedId || !state.detail) return;
  const payload = {
    method: $('method-editor').value,
    url: $('url-editor').value,
    headers: paramCollectEntries($('headers-editor') || document.createElement('div')),
    query: paramCollectEntries($('query-editor') || document.createElement('div')),
    params: paramCollectRecord($('variables-editor') || document.createElement('div')),
    settings: collectSettings(),
  };
  const scripts = collectMountedScripts();
  if (scripts) payload.scripts = scripts;
  const schemas = collectMountedSchemas();
  if (schemas && schemas.bodySchema !== undefined) {
    payload.bodySchema = schemas.bodySchema ?? state.detail.bodySchema ?? null;
  }
  if (schemas && schemas.responseSchema !== undefined) {
    payload.responseSchema = schemas.responseSchema ?? state.detail.responseSchema ?? null;
  }
  const auth = collectAuth('request', state.detail.auth);
  if (auth) payload.auth = auth;
  const requestType = currentRequestType();
  payload.requestType = requestType;
  if (requestType === 'websocket') {
    payload.method = 'GET';
    payload.websocket = collectWebSocketConfig();
  } else {
    const body = collectRequestBody();
    if (body) payload.body = body;
  }
  if (state.suiteRequest) {
    await api(
      '/api/suites/' + encodeURIComponent(state.suiteRequest.suiteId) +
      '/requests/' + encodeURIComponent(state.suiteRequest.slug),
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request: payload }),
      },
    );
    state.detail = await api(
      '/api/suites/' + encodeURIComponent(state.suiteRequest.suiteId) +
      '/requests/' + encodeURIComponent(state.suiteRequest.slug),
    );
    renderRequest();
    clearActiveRequestDirty();
    showSaveStatus('Saved to suite', 1500);
    return;
  }
  await api(
    '/api/collections/' + encodeURIComponent(state.collectionId) +
    '/requests/' + encodeURIComponent(state.selectedId),
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  state.detail = await api(
    '/api/request?collectionId=' + encodeURIComponent(state.collectionId) +
    '&id=' + encodeURIComponent(state.selectedId),
  );
  renderRequest();
  clearActiveRequestDirty();
  showSaveStatus('Saved', 1500);
}

function selectedCollectionId() {
  return state.selectedNode?.collectionId || state.collectionId;
}

async function createCollection() {
  const name = window.prompt('Collection name');
  if (!name || !name.trim()) return;
  const created = await api('/api/collections', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim() }),
  });
  state.collectionId = created.id;
  state.selectedNode = { type: 'collection', id: created.id, name: created.name, collectionId: created.id };
  await loadTree(created.id);
  await loadRequests();
}

async function renameItem() {
  const node = state.selectedNode;
  if (!node) {
    setRunOutput('Select a collection, folder, or request first.');
    return;
  }
  const name = window.prompt('New name', node.name || '');
  if (!name || !name.trim()) return;
  if (node.type === 'collection') {
    await api('/api/collections/' + encodeURIComponent(node.collectionId), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim() }),
    });
  } else if (node.type === 'folder') {
    await api(
      '/api/collections/' + encodeURIComponent(node.collectionId) +
      '/folders/' + encodeURIComponent(node.id),
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      },
    );
  } else if (node.type === 'request') {
    await api(
      '/api/collections/' + encodeURIComponent(node.collectionId) +
      '/requests/' + encodeURIComponent(node.id),
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      },
    );
  } else {
    return;
  }
  await loadTree(node.collectionId);
  await loadRequests();
}

async function deleteItem() {
  const node = state.selectedNode;
  if (!node) {
    setRunOutput('Select a collection, folder, or request first.');
    return;
  }
  if (node.type === 'collection') {
    if (!window.confirm('Delete collection "' + node.name + '" and all of its requests?')) return;
    await api('/api/collections/' + encodeURIComponent(node.collectionId), { method: 'DELETE' });
    state.collectionId = null;
    state.selectedNode = null;
    await loadTree();
    await loadRequests();
    return;
  }
  if (node.type === 'folder') {
    if (!window.confirm('Delete folder "' + node.name + '"?')) return;
    await api(
      '/api/collections/' + encodeURIComponent(node.collectionId) +
      '/folders/' + encodeURIComponent(node.id),
      { method: 'DELETE' },
    );
  } else if (node.type === 'request') {
    if (!window.confirm('Delete request "' + node.name + '"?')) return;
    await api(
      '/api/collections/' + encodeURIComponent(node.collectionId) +
      '/requests/' + encodeURIComponent(node.id),
      { method: 'DELETE' },
    );
  } else {
    return;
  }
  state.selectedNode = null;
  await loadTree(node.collectionId);
  await loadRequests();
}

async function createFolder() {
  const collectionId = selectedCollectionId();
  if (!collectionId) return;
  const name = window.prompt('Folder name');
  if (!name || !name.trim()) return;
  const parentId = state.selectedNode?.type === 'folder' ? state.selectedNode.id : undefined;
  await api('/api/collections/' + encodeURIComponent(collectionId) + '/folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim(), ...(parentId ? { parentId } : {}) }),
  });
  await loadTree(collectionId);
  await loadRequests();
}

async function createRequest() {
  const collectionId = selectedCollectionId();
  if (!collectionId) return;
  const name = window.prompt('Request name', 'New Request');
  if (!name || !name.trim()) return;
  const parentId = state.selectedNode?.type === 'folder' ? state.selectedNode.id : undefined;
  const created = await api('/api/collections/' + encodeURIComponent(collectionId) + '/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim(), ...(parentId ? { parentId } : {}) }),
  });
  await loadTree(collectionId);
  await loadRequests();
  await selectRequest(created.id);
}

async function createSuite(folderPath) {
  const name = window.prompt('Test suite name');
  if (!name || !name.trim()) return;
  await api('/api/suites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim(), folderPath: folderPath || '' }),
  });
  await loadTree();
}

async function createSuiteFolder(parentPath) {
  const name = window.prompt('New folder name');
  if (!name || !name.trim()) return;
  const fullPath = parentPath ? parentPath + '/' + name.trim() : name.trim();
  await api('/api/suite-folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: fullPath }),
  });
  await loadTree();
  showStatus('Folder created.');
}

async function renameSuiteFolder(folderPath) {
  const current = folderPath.split('/').pop() || folderPath;
  const newName = window.prompt('New folder name', current);
  if (!newName || !newName.trim() || newName.trim() === current) return;
  const parts = folderPath.split('/');
  parts[parts.length - 1] = newName.trim();
  const newPath = parts.join('/');
  await api('/api/suite-folders/rename', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldPath: folderPath, newPath }),
  });
  await loadTree();
  showStatus('Folder renamed.');
}

async function deleteSuiteFolder(folderPath) {
  if (!window.confirm('Delete folder "' + folderPath + '"? Suites inside will be moved to the parent folder.')) return;
  await api('/api/suite-folders/delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: folderPath, deleteSuites: false }),
  });
  await loadTree();
  showStatus('Folder deleted.');
}

async function renameSuite() {
  if (!state.selectedSuiteId) {
    setRunOutput('Select a test suite first.');
    return;
  }
  const name = window.prompt('New suite name', state.selectedNode?.name || '');
  if (!name || !name.trim()) return;
  await api('/api/suites/' + encodeURIComponent(state.selectedSuiteId), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim() }),
  });
  await loadTree();
}

async function deleteSuite() {
  if (!state.selectedSuiteId) {
    setRunOutput('Select a test suite first.');
    return;
  }
  if (!window.confirm('Delete this test suite?')) return;
  await api('/api/suites/' + encodeURIComponent(state.selectedSuiteId), { method: 'DELETE' });
  state.selectedSuiteId = null;
  state.selectedSuiteIds = [];
  state.selectedNode = null;
  await loadTree();
}

async function createEnvironment() {
  const name = window.prompt('Environment name');
  if (!name || !name.trim()) return;
  await api('/api/environments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim() }),
  });
  await loadTree();
  await selectEnvironment(name.trim());
}

async function deleteEnvironment() {
  const name = state.selectedEnvironment || $('environment').value;
  if (!name || !window.confirm('Delete environment "' + name + '"?')) return;
  await api('/api/environments/' + encodeURIComponent(name), { method: 'DELETE' });
  state.selectedEnvironment = null;
  await loadTree();
}
`;
