export const RUNNER_CONTEXT_MENUS_SCRIPT = `
function hideContextMenu() {
  const menu = $('context-menu');
  if (menu) {
    menu.hidden = true;
    menu.innerHTML = '';
  }
}

function showContextMenu(event, items) {
  const menu = $('context-menu');
  if (!menu) return;
  menu.innerHTML = '';
  for (const item of items) {
    const button = document.createElement('button');
    button.textContent = item.label;
    button.addEventListener('click', async (clickEvent) => {
      clickEvent.stopPropagation();
      hideContextMenu();
      try {
        await item.action();
      } catch (error) {
        showError(error);
      }
    });
    menu.appendChild(button);
  }
  menu.style.left = event.pageX + 'px';
  menu.style.top = event.pageY + 'px';
  menu.hidden = false;
}

document.addEventListener('click', hideContextMenu);

function collectionContextMenu(event, node, collectionId) {
  const scoped = { ...node, collectionId };
  const items = [];
  if (node.type === 'collection') {
    items.push({ label: 'Import collection…', action: openImportCollectionDialog });
    items.push({ label: 'Open collection editor', action: () => openEditorTab({ key: 'collection:' + collectionId, title: 'Collection: ' + node.name, icon: 'archive', type: 'iframe', url: '/collection.html?id=' + encodeURIComponent(collectionId) + '&embedded=1' }) });
    items.push({ label: 'New request', action: () => { state.selectedNode = scoped; return createRequest(); } });
    items.push({ label: 'New folder', action: () => { state.selectedNode = scoped; return createFolder(); } });
    items.push({ label: 'Run collection', action: () => runCollectionById(collectionId, node.name) });
    items.push({ label: 'Duplicate collection', action: () => duplicateCollection(collectionId, node.name) });
    items.push({ label: 'Export as Postman JSON', action: () => exportCollectionDownload(collectionId, 'json', 'Postman JSON') });
    items.push({ label: 'Export as OpenAPI JSON', action: () => exportCollectionDownload(collectionId, 'openapi', 'OpenAPI JSON') });
    items.push({ label: 'Export as OpenAPI YAML', action: () => exportCollectionDownload(collectionId, 'openapi', 'OpenAPI YAML', 'as=yaml') });
    items.push({ label: 'Export as REST Client (.http)', action: () => exportCollectionDownload(collectionId, 'rest-client', 'REST Client') });
  } else if (node.type === 'folder') {
    items.push({ label: 'Open folder editor', action: () => openEditorTab({ key: 'folder:' + collectionId + ':' + node.id, title: 'Folder: ' + node.name, icon: 'folder', type: 'iframe', url: '/folder.html?collectionId=' + encodeURIComponent(collectionId) + '&id=' + encodeURIComponent(node.id) + '&embedded=1' }) });
    items.push({ label: 'New request here', action: () => { state.selectedNode = scoped; return createRequest(); } });
    items.push({ label: 'New folder here', action: () => { state.selectedNode = scoped; return createFolder(); } });
    items.push({ label: 'Run folder', action: () => runFolderFor(collectionId, node.path) });
    items.push({ label: 'Duplicate folder', action: () => duplicateFolder(collectionId, node.id, node.name) });
  } else if (node.type === 'request') {
    items.push({ label: 'Open request', action: () => selectTreeNode(node, collectionId) });
    items.push({
      label: 'Run request',
      action: async () => { await selectTreeNode(node, collectionId); await runSelected(); },
    });
  }
  items.push({ label: 'Rename', action: () => { state.selectedNode = scoped; return renameItem(); } });
  items.push({ label: 'Delete', action: () => { state.selectedNode = scoped; return deleteItem(); } });
  showContextMenu(event, items);
}

function suiteContextMenu(event, node) {
  if (node.type === 'suite') {
    const selectedSuiteIds = [...new Set(
      state.selectedSuiteIds.includes(node.id)
        ? state.selectedSuiteIds
        : [node.id, ...state.selectedSuiteIds],
    )];
    showContextMenu(event, [
      { label: 'Open suite editor', action: () => openEditorTab({ key: 'suite:' + node.id, title: 'Suite: ' + node.name, icon: 'beaker', iconColor: 'var(--chart-blue)', type: 'iframe', url: '/suite.html?id=' + encodeURIComponent(node.id) + '&embedded=1&env=' + encodeURIComponent($('environment').value || '') }) },
      { label: 'Run suite', action: () => { state.selectedSuiteIds = [node.id]; state.selectedSuiteId = node.id; renderSuiteTree(); return runSelectedSuite(); } },
      { label: 'Run selected suites', action: () => runSelectedSuites(selectedSuiteIds) },
      { label: 'Rename suite', action: () => { state.selectedSuiteIds = [node.id]; state.selectedSuiteId = node.id; state.selectedNode = { type: 'suite', id: node.id, name: node.name }; return renameSuite(); } },
      { label: 'Delete suite', action: () => { state.selectedSuiteIds = [node.id]; state.selectedSuiteId = node.id; return deleteSuite(); } },
    ]);
    return;
  }
  // suite folder
  const folderPath = node.path || node.id;
  showContextMenu(event, [
    { label: 'Run all suites in folder', action: () => runAllSuitesInFolder(folderPath) },
    { label: 'New suite here', action: () => { state.selectedNode = { type: 'suite-folder', path: folderPath }; return createSuite(folderPath); } },
    { label: 'New subfolder', action: () => createSuiteFolder(folderPath) },
    { label: 'Rename folder', action: () => renameSuiteFolder(folderPath) },
    { label: 'Delete folder', action: () => deleteSuiteFolder(folderPath) },
  ]);
}

function environmentContextMenu(event, environment) {
  showContextMenu(event, [
    { label: 'Edit environment', action: () => openEditorTab({ key: 'environment:' + environment.name, title: 'Env: ' + environment.name, icon: 'server-environment', type: 'iframe', url: '/environment.html?name=' + encodeURIComponent(environment.name) + '&embedded=1' }) },
    { label: 'Set active', action: () => selectEnvironment(environment.name) },
    { label: 'Rename environment', action: () => renameEnvironment(environment.name) },
    { label: 'Duplicate environment', action: () => duplicateEnvironment(environment.name) },
    { label: 'Delete environment', action: () => { state.selectedEnvironment = environment.name; return deleteEnvironment(); } },
  ]);
}

`;
