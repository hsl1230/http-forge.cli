/** Standalone collection editor page. */

import { renderEditorShell } from '../common/editor-common';

const COLLECTION_SCRIPT = `
const collectionId = queryParam('id');
let collectionData = null;

// The extension's collection editor exposes environment/global/collection
// scopes (not session variables) to template completion and hover.
window.getTemplateState = () => ({
  resolvedEnvironment: window.__httpForgeTemplateState && window.__httpForgeTemplateState.resolvedEnvironment,
  collectionVariables: (window.__httpForgeTemplateState && window.__httpForgeTemplateState.collectionVariables) || {},
  globalVariables: (window.__httpForgeTemplateState && window.__httpForgeTemplateState.globalVariables) || {},
  sessionVariables: {},
});

function renderCollection(data) {
  collectionData = data;
  if (typeof refreshHttpForgeCompletionState === 'function') {
    refreshHttpForgeCompletionState(collectionId).catch(() => {});
  }
  const editor = $('collection-editor');
  if (!editor.__dirtyWired) {
    editor.__dirtyWired = true;
    editor.addEventListener('input', () => setEditorDirty(true));
    editor.addEventListener('change', () => setEditorDirty(true));
  }
  editor.innerHTML = '';
  panelHeading(editor, data.name, 'Collection · ' + data.requestCount + ' request(s)', '📦');

  tabbedEditor(editor, [
    { id: 'overview', label: 'Overview', render: (pane) => {
        fieldInput(pane, 'collection-name-editor', 'Name', data.name);
        const label = document.createElement('label'); label.className = 'setting-row';
        const name = document.createElement('span'); name.textContent = 'Description';
        const textarea = document.createElement('textarea'); textarea.id = 'collection-description-editor'; textarea.value = data.description || '';
        label.append(name, textarea); pane.appendChild(label);
    } },
    { id: 'variables', label: 'Variables', render: (pane) => {
        hint(pane, 'Collection-scoped variables available to every request and script.');
        const box = document.createElement('div'); box.id = 'collection-vars-editor'; box.className = 'kv'; pane.appendChild(box);
        const lists = { keyProvider: inputCompletionProvider('variable'), valueProvider: inputCompletionProvider('variable') };
        kvEditor(box, Object.entries(data.variables || {}).map(([key, value]) => ({ key, value: String(value) })), lists);
    } },
    { id: 'authorization', label: 'Authorization', render: (pane) => authEditor(pane, data.auth, 'collection') },
    { id: 'scripts', label: 'Scripts', render: (pane) => scriptEditors(pane, 'collection', data.scripts) },
  ]);

  const actions = document.createElement('div'); actions.className = 'panel-actions';
  const save = document.createElement('button'); save.className = 'primary'; save.textContent = 'Save Collection';
  save.addEventListener('click', () => saveCollection().catch((error) => showStatus(String(error), true)));
  const run = document.createElement('button'); run.className = 'secondary'; run.textContent = 'Run collection';
  run.prepend(window.hfIcon('run-all', { size: 14 }));
  run.addEventListener('click', () => runCollection().catch((error) => showStatus(String(error), true)));
  actions.append(save, run); editor.appendChild(actions);
  setEditorDirty(false);
}

async function saveCollection() {
  await api('/api/collections/' + encodeURIComponent(collectionId), {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: $('collection-name-editor').value,
      description: $('collection-description-editor').value,
      variables: collectKv($('collection-vars-editor')),
      auth: collectAuth('collection', collectionData.auth),
      scripts: collectScripts('collection'),
    }),
  });
  showStatus('Collection saved.');
  renderCollection(await api('/api/collections/' + encodeURIComponent(collectionId)));
}

async function runCollection() {
  // Match the collection tree's "Run collection" context menu: create a
  // temporary suite from the collection and open it in the suite editor.
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({
      type: 'http-forge-run-collection',
      collectionId,
      name: collectionData && collectionData.name,
    }, '*');
    return;
  }
  const created = await api('/api/suites/temp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ collectionId }),
  });
  window.location.href = '/suite.html?id=' + encodeURIComponent(created.id);
}

(async () => {
  if (!collectionId) throw new Error('Missing collection id');
  renderCollection(await api('/api/collections/' + encodeURIComponent(collectionId)));
})().catch((error) => showStatus(String(error), true));
`;

export function renderCollectionEditorPage(): string {
  return renderEditorShell({
    title: 'Collection Editor',
    subtitle: 'overview, variables, authorization, scripts',
    body: '<div id="collection-editor"></div>',
    script: COLLECTION_SCRIPT,
  });
}
