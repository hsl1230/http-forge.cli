/** Standalone folder editor page. */

import { renderEditorShell } from '../common/editor-common';

const FOLDER_SCRIPT = `
const collectionId = queryParam('collectionId');
const folderId = queryParam('id');
let folderData = null;

// The extension's folder editor exposes environment/global/collection scopes
// (not session variables) to template completion and hover.
window.getTemplateState = () => ({
  resolvedEnvironment: window.__httpForgeTemplateState && window.__httpForgeTemplateState.resolvedEnvironment,
  collectionVariables: (window.__httpForgeTemplateState && window.__httpForgeTemplateState.collectionVariables) || {},
  globalVariables: (window.__httpForgeTemplateState && window.__httpForgeTemplateState.globalVariables) || {},
  sessionVariables: {},
});

function renderFolder(data) {
  folderData = data;
  if (typeof refreshHttpForgeCompletionState === 'function') {
    refreshHttpForgeCompletionState(collectionId).catch(() => {});
  }
  const editor = $('folder-editor');
  if (!editor.__dirtyWired) {
    editor.__dirtyWired = true;
    editor.addEventListener('input', () => setEditorDirty(true));
    editor.addEventListener('change', () => setEditorDirty(true));
  }
  editor.innerHTML = '';
  panelHeading(editor, data.name, 'Folder · ' + data.collectionName + ' · ' + data.itemCount + ' item(s)', '📁');

  tabbedEditor(editor, [
    { id: 'overview', label: 'Overview', render: (pane) => {
        fieldInput(pane, 'folder-name-editor', 'Name', data.name);
        const label = document.createElement('label'); label.className = 'setting-row';
        const name = document.createElement('span'); name.textContent = 'Description';
        const textarea = document.createElement('textarea'); textarea.id = 'folder-description-editor'; textarea.value = data.description || '';
        label.append(name, textarea); pane.appendChild(label);
    } },
    { id: 'authorization', label: 'Authorization', render: (pane) => authEditor(pane, data.auth, 'folder') },
    { id: 'scripts', label: 'Scripts', render: (pane) => scriptEditors(pane, 'folder', data.scripts) },
  ]);

  const actions = document.createElement('div'); actions.className = 'panel-actions';
  const save = document.createElement('button'); save.className = 'primary'; save.textContent = 'Save Folder';
  save.addEventListener('click', () => saveFolder().catch((error) => showStatus(String(error), true)));
  const run = document.createElement('button'); run.className = 'secondary'; run.textContent = 'Run folder';
  run.prepend(window.hfIcon('run-all', { size: 14 }));
  run.addEventListener('click', () => runFolder().catch((error) => showStatus(String(error), true)));
  const remove = document.createElement('button'); remove.className = 'secondary'; remove.textContent = 'Delete folder';
  remove.prepend(window.hfIcon('trash', { size: 14 }));
  remove.addEventListener('click', () => deleteFolder().catch((error) => showStatus(String(error), true)));
  actions.append(save, run, remove); editor.appendChild(actions);
  setEditorDirty(false);
}

async function saveFolder() {
  await api('/api/collections/' + encodeURIComponent(collectionId) + '/folders/' + encodeURIComponent(folderId), {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: $('folder-name-editor').value,
      description: $('folder-description-editor').value,
      auth: collectAuth('folder', folderData.auth),
      scripts: collectScripts('folder'),
    }),
  });
  showStatus('Folder saved.');
  renderFolder(await api('/api/collections/' + encodeURIComponent(collectionId) + '/folders/' + encodeURIComponent(folderId)));
}

async function runFolder() {
  showStatus('Running folder…');
  const result = await api('/api/run/folder', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ collectionId, folderPath: folderData.path, environment: $('environment').value || undefined }),
  });
  showStatus('Folder run complete.');
  $('run-result').textContent = JSON.stringify(result, null, 2);
}

async function deleteFolder() {
  if (!confirm('Delete this folder?')) return;
  await api('/api/collections/' + encodeURIComponent(collectionId) + '/folders/' + encodeURIComponent(folderId), { method: 'DELETE' });
  location.href = '/runner.html';
}

(async () => {
  if (!collectionId || !folderId) throw new Error('Missing collection or folder id');
  renderFolder(await api('/api/collections/' + encodeURIComponent(collectionId) + '/folders/' + encodeURIComponent(folderId)));
})().catch((error) => showStatus(String(error), true));
`;

export function renderFolderEditorPage(): string {
  return renderEditorShell({
    title: 'Folder Editor',
    subtitle: 'overview, authorization, scripts',
    body: '<div id="folder-editor"></div><pre id="run-result" class="run-output">No run yet.</pre>',
    script: FOLDER_SCRIPT,
  });
}
