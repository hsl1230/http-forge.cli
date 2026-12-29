export const RUNNER_TREE_SCRIPT = `
function treeNodeExpanded(key, query) {
  if (query) return !state.searchCollapsed.has(key);
  return state.expanded.has(key);
}

function toggleTreeNodeExpanded(key, query) {
  if (query) {
    if (state.searchCollapsed.has(key)) state.searchCollapsed.delete(key);
    else state.searchCollapsed.add(key);
    return;
  }
  if (state.expanded.has(key)) state.expanded.delete(key);
  else state.expanded.add(key);
}

function renderCollectionNodes(nodes, parent, collectionId, level, query) {
  for (const node of nodes || []) {
    if (!nodeMatches(node, query)) continue;
    const li = document.createElement('li');
    const children = Array.isArray(node.children) ? node.children : [];
    const key = 'col:' + collectionId + ':' + node.type + ':' + (node.id || node.name);
    const expanded = treeNodeExpanded(key, query);
    const selected = state.selectedNode
      && state.selectedNode.type === node.type
      && state.selectedNode.id === node.id
      && state.selectedNode.collectionId === collectionId;
    const requestIcon = node.type === 'request' ? requestIconInfo(node) : null;
    const row = treeRow(node.name, {
      level,
      hasChildren: children.length > 0,
      expanded,
      icon: node.type === 'request' ? requestIcon.name : (node.type === 'collection' ? 'archive' : 'folder'),
      iconColor: requestIcon ? requestIcon.color : '',
      badge: node.type === 'request'
        ? (node.requestType === 'websocket' ? (node.websocketProtocol === 'socketio' ? 'SIO' : 'WS') : node.method)
        : (children.length ? String(children.length) : ''),
      selected,
      onToggle: () => {
        toggleTreeNodeExpanded(key, query);
        renderCollectionTree();
      },
      onClick: () => { selectTreeNode(node, collectionId).catch(showError); },
      onContextMenu: (event) => collectionContextMenu(event, node, collectionId),
    });
    li.appendChild(row);
    if (children.length && expanded) {
      const ul = document.createElement('ul');
      renderCollectionNodes(children, ul, collectionId, level + 1, query);
      li.appendChild(ul);
    }
    parent.appendChild(li);
  }
}

function renderCollectionTree() {
  const root = $('collection-tree');
  if (!root) return;
  root.innerHTML = '';
  const query = $('search').value.trim().toLowerCase();
  if (!state.tree || !state.tree.collections.length) {
    root.innerHTML = '<li class="tree-empty">No collections</li>';
    return;
  }
  for (const collection of state.tree.collections) {
    if (!nodeMatches(collection, query)) continue;
    const li = document.createElement('li');
    const key = 'col-root:' + collection.id;
    const expanded = treeNodeExpanded(key, query);
    const selected = state.selectedNode
      && state.selectedNode.collectionId === collection.id
      && state.selectedNode.type === 'collection';
    li.appendChild(treeRow(collection.name, {
      level: 0,
      hasChildren: collection.children.length > 0,
      expanded,
      icon: 'archive',
      badge: String(collection.children.length),
      selected,
      onToggle: () => {
        toggleTreeNodeExpanded(key, query);
        renderCollectionTree();
      },
      onClick: () => { selectTreeNode({ type: 'collection', id: collection.id, name: collection.name }, collection.id).catch(showError); },
      onContextMenu: (event) => collectionContextMenu(
        event,
        { type: 'collection', id: collection.id, name: collection.name },
        collection.id,
      ),
    }));
    if (expanded) {
      const ul = document.createElement('ul');
      renderCollectionNodes(collection.children, ul, collection.id, 1, query);
      li.appendChild(ul);
    }
    root.appendChild(li);
  }
}

function toggleSuiteSelection(suiteId) {
  state.selectedSuiteIds = state.selectedSuiteIds.includes(suiteId)
    ? state.selectedSuiteIds.filter((id) => id !== suiteId)
    : [...state.selectedSuiteIds, suiteId];
  state.selectedSuiteId = state.selectedSuiteIds.length
    ? state.selectedSuiteIds[state.selectedSuiteIds.length - 1]
    : null;
  state.selectedNode = null;
  renderSuiteTree();
}

function renderSuiteNodes(nodes, parent, level, query) {
  for (const node of nodes || []) {
    if (!nodeMatches(node, query)) continue;
    const li = document.createElement('li');
    const children = Array.isArray(node.children) ? node.children : [];
    const key = 'suite:' + node.type + ':' + (node.path || node.id || node.name);
    const expanded = treeNodeExpanded(key, query);
    const selected = node.type === 'suite'
      ? state.selectedSuiteIds.includes(node.id)
      : state.selectedNode
        && state.selectedNode.type === node.type
        && state.selectedNode.id === (node.id || node.path);
    li.appendChild(treeRow(node.name, {
      level,
      hasChildren: children.length > 0,
      expanded,
      icon: node.type === 'suite-folder' ? 'folder' : 'beaker',
      iconColor: node.type === 'suite' ? 'var(--chart-blue)' : '',
      badge: node.type === 'suite' ? String(node.nodeCount ?? '') : (children.length ? String(children.length) : ''),
      selected,
      onToggle: () => {
        toggleTreeNodeExpanded(key, query);
        renderSuiteTree();
      },
      onClick: (event) => {
        if (node.type !== 'suite') return;
        if (event.ctrlKey || event.metaKey) {
          toggleSuiteSelection(node.id);
          return;
        }
        state.selectedSuiteIds = [node.id];
        state.selectedSuiteId = node.id;
        state.selectedNode = null;
        renderSuiteTree();
        openEditorTab({ key: 'suite:' + node.id, title: 'Suite: ' + node.name, icon: 'beaker', iconColor: 'var(--chart-blue)', type: 'iframe', url: '/suite.html?id=' + encodeURIComponent(node.id) + '&embedded=1' });
      },
      onContextMenu: (event) => suiteContextMenu(event, node),
    }));
    if (children.length && expanded) {
      const ul = document.createElement('ul');
      renderSuiteNodes(children, ul, level + 1, query);
      li.appendChild(ul);
    }
    parent.appendChild(li);
  }
}

function renderSuiteTree() {
  const root = $('suite-tree');
  if (!root) return;
  root.innerHTML = '';
  const query = $('search').value.trim().toLowerCase();
  if (!state.tree || !state.tree.suites.length) {
    root.innerHTML = '<li class="tree-empty">No test suites</li>';
    return;
  }
  renderSuiteNodes(state.tree.suites, root, 0, query);
}

function renderEnvironmentTree() {
  const root = $('environment-tree');
  if (!root) return;
  root.innerHTML = '';
  const environments = state.tree ? state.tree.environments : [];
  if (!environments.length) {
    root.innerHTML = '<li class="tree-empty">No environments</li>';
    return;
  }
  for (const environment of environments) {
    const li = document.createElement('li');
    li.appendChild(treeRow(environment.name, {
      level: 0,
      hasChildren: false,
      expanded: false,
      icon: environment.active ? 'check' : 'circle',
      iconColor: environment.active ? 'var(--chart-green)' : '',
      badge: environment.active ? 'active' : '',
      selected: state.selectedEnvironment === environment.name,
      onToggle: () => undefined,
      onClick: () => { openEditorTab({ key: 'environment:' + environment.name, title: 'Env: ' + environment.name, icon: 'server-environment', type: 'iframe', url: '/environment.html?name=' + encodeURIComponent(environment.name) + '&embedded=1' }); },
      onContextMenu: (event) => environmentContextMenu(event, environment),
    }));
    root.appendChild(li);
  }
}

function syncEnvironmentSelect() {
  const select = $('environment');
  if (!select || !state.tree) return;
  select.innerHTML = '';
  for (const environment of state.tree.environments) {
    const option = document.createElement('option');
    option.value = environment.name;
    option.textContent = environment.name;
    select.appendChild(option);
  }
  if (!select.options.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = '(no environments)';
    select.appendChild(option);
  }
  if (state.tree.selectedEnvironment) select.value = state.tree.selectedEnvironment;
}

async function loadTree(preferredCollectionId) {
  state.tree = await api('/api/tree');
  if (preferredCollectionId) state.collectionId = preferredCollectionId;
  if (!state.collectionId && state.tree.collections[0]) state.collectionId = state.tree.collections[0].id;
  if (!state.tree.collections.some((collection) => collection.id === state.collectionId)) {
    state.collectionId = state.tree.collections[0] ? state.tree.collections[0].id : null;
  }
  if (state.expanded.size === 0 && state.collectionId) {
    state.expanded.add('col-root:' + state.collectionId);
  }
  state.selectedEnvironment = state.tree.selectedEnvironment;
  state.workspace = {
    ...(state.workspace || {}),
    collections: state.tree.collections.map((collection) => ({ id: collection.id, name: collection.name })),
    environments: state.tree.environments.map((environment) => environment.name),
    selectedEnvironment: state.tree.selectedEnvironment,
  };
  syncEnvironmentSelect();
  if (typeof refreshHttpForgeCompletionState === 'function') {
    await refreshHttpForgeCompletionState(state.collectionId).catch(() => {});
  }
  renderCollectionTree();
  renderSuiteTree();
  renderEnvironmentTree();
  const current = state.tree.collections.find((collection) => collection.id === state.collectionId);
}

async function selectTreeNode(node, collectionId) {
  state.selectedNode = {
    type: node.type,
    id: node.id,
    name: node.name,
    collectionId,
    ...(node.type === 'folder' ? { folderPath: node.path } : {}),
    ...(node.type === 'request' ? { requestId: node.id, folderPath: node.folderPath } : {}),
  };
  state.selectedSuiteId = null;
  state.selectedSuiteIds = [];
  state.collectionId = collectionId;
  const current = state.tree.collections.find((collection) => collection.id === collectionId);

  if (node.type === 'collection') {
    openEditorTab({ key: 'collection:' + collectionId, title: 'Collection: ' + node.name, icon: 'archive', type: 'iframe', url: '/collection.html?id=' + encodeURIComponent(collectionId) + '&embedded=1' });
    return;
  } else if (node.type === 'folder') {
    openEditorTab({ key: 'folder:' + collectionId + ':' + node.id, title: 'Folder: ' + node.name, icon: 'folder', type: 'iframe', url: '/folder.html?collectionId=' + encodeURIComponent(collectionId) + '&id=' + encodeURIComponent(node.id) + '&embedded=1' });
    return;
  } else if (node.type === 'request') {
    const requestTabIcon = requestIconInfo(node);
    openEditorTab({ key: 'request:' + collectionId + ':' + node.id, title: node.method + ' ' + node.name, icon: requestTabIcon.name, iconColor: requestTabIcon.color, type: 'request', requestId: node.id, collectionId });
  }

  renderCollectionTree();
  renderSuiteTree();
}

async function selectEnvironment(name) {
  await api('/api/environments/' + encodeURIComponent(name) + '/select', { method: 'POST' });
  state.selectedEnvironment = name;
  if (state.tree) {
    state.tree.selectedEnvironment = name;
    for (const environment of state.tree.environments) {
      environment.active = environment.name === name;
    }
  }
  $('environment').value = name;
  renderEnvironmentTree();
  syncEnvironmentSelect();
  if (typeof refreshHttpForgeCompletionState === 'function') {
    await refreshHttpForgeCompletionState(state.collectionId).catch(() => {});
  }
  if (typeof refreshRequestHistory === 'function') refreshRequestHistory();
  document.querySelectorAll('#editor-frames .editor-frame').forEach((frame) => {
    try { frame.contentWindow?.postMessage({ type: 'http-forge-environment-activated', name }, '*'); } catch (e) { /* ignore */ }
  });
}

`;
