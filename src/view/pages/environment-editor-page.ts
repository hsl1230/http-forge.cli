/** Standalone environment editor page. */

import { renderEditorShell } from '../common/editor-common';

const ENVIRONMENT_SCRIPT = `
const environmentName = queryParam('name');
let environmentData = null;

// Match the extension's environment editor: variables in the edited
// environment plus shared globals are the available template scopes.
window.getTemplateState = () => ({
  resolvedEnvironment: { variables: (environmentData && environmentData.variables) || {} },
  globalVariables: (window.__httpForgeTemplateState && window.__httpForgeTemplateState.globalVariables) || {},
  collectionVariables: {},
  sessionVariables: {},
});

function renderEnvironment(data, globals) {
  environmentData = data;
  window.__forgeVariableKeys = Object.keys(data.variables || {}).concat(Object.keys(globals.variables || {}));
  if (typeof refreshHttpForgeCompletionState === 'function') {
    refreshHttpForgeCompletionState().catch(() => {});
  }
  const editor = $('environment-editor');
  if (!editor.__dirtyWired) {
    editor.__dirtyWired = true;
    editor.addEventListener('input', () => setEditorDirty(true));
    editor.addEventListener('change', () => setEditorDirty(true));
  }
  editor.innerHTML = '';
  panelHeading(editor, data.name, 'Environment variables and shared globals');
  const lists = { keyProvider: inputCompletionProvider('variable'), valueProvider: inputCompletionProvider('variable') };

  tabbedEditor(editor, [
    { id: 'variables', label: 'Variables', render: (pane) => {
        hint(pane, 'Variables in this environment file.');
        const box = document.createElement('div'); box.id = 'environment-vars-editor'; box.className = 'kv'; pane.appendChild(box);
        kvEditor(box, Object.entries(data.variables || {}).map(([key, value]) => ({ key, value: String(value) })), lists);
    } },
    { id: 'globals', label: 'Globals', render: (pane) => {
        hint(pane, 'Workspace-wide shared globals (_global.json).');
        const box = document.createElement('div'); box.id = 'global-vars-editor'; box.className = 'kv'; pane.appendChild(box);
        kvEditor(box, Object.entries(globals.variables || {}).map(([key, value]) => ({ key, value: String(value) })), lists);
    } },
  ]);

  const actions = document.createElement('div'); actions.className = 'panel-actions';
  const save = document.createElement('button'); save.className = 'primary'; save.textContent = '💾 Save All Changes';
  save.addEventListener('click', () => saveEnvironment().catch((error) => showStatus(String(error), true)));
  const activate = document.createElement('button'); activate.className = 'secondary'; activate.textContent = '✓ Set active';
  activate.addEventListener('click', () => activateEnvironment().catch((error) => showStatus(String(error), true)));
  const duplicate = document.createElement('button'); duplicate.className = 'secondary'; duplicate.textContent = '📋 Duplicate';
  duplicate.addEventListener('click', () => duplicateEnvironment().catch((error) => showStatus(String(error), true)));
  const remove = document.createElement('button'); remove.className = 'secondary'; remove.textContent = '🗑️ Delete';
  remove.addEventListener('click', () => deleteEnvironment().catch((error) => showStatus(String(error), true)));
  actions.append(save, activate, duplicate, remove); editor.appendChild(actions);
  setEditorDirty(false);
}

async function saveEnvironment() {
  await Promise.all([
    api('/api/environments/' + encodeURIComponent(environmentName), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variables: collectKv($('environment-vars-editor')) }),
    }),
    api('/api/globals', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variables: collectKv($('global-vars-editor')) }),
    }),
  ]);
  showStatus('Environment saved.');
  await reload();
}

async function activateEnvironment() {
  await api('/api/environments/' + encodeURIComponent(environmentName) + '/select', { method: 'POST' });
  if (typeof refreshHttpForgeCompletionState === 'function') {
    await refreshHttpForgeCompletionState().catch(() => {});
  }
  showStatus('Environment is now active.');
  if (window.parent && window.parent !== window) {
    try {
      window.parent.postMessage({ type: 'http-forge-environment-activated', name: environmentName }, '*');
    } catch (error) {
      // Ignore cross-frame messaging failures.
    }
  }
}

async function duplicateEnvironment() {
  const newName = window.prompt('Duplicate environment name', environmentName + ' (Copy)');
  if (!newName || !newName.trim()) return;
  await api('/api/environments/' + encodeURIComponent(environmentName) + '/duplicate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  showStatus('Environment duplicated.');
}

async function deleteEnvironment() {
  if (!confirm('Delete environment "' + environmentName + '"?')) return;
  await api('/api/environments/' + encodeURIComponent(environmentName), { method: 'DELETE' });
  location.href = '/runner.html';
}

async function reload() {
  const [environment, globals] = await Promise.all([
    api('/api/environments/' + encodeURIComponent(environmentName)),
    api('/api/globals'),
  ]);
  renderEnvironment(environment, globals);
}

(async () => {
  if (!environmentName) throw new Error('Missing environment name');
  await reload();
})().catch((error) => showStatus(String(error), true));
`;

export function renderEnvironmentEditorPage(): string {
  return renderEditorShell({
    title: 'Environment Editor',
    subtitle: 'variables and shared globals',
    body: '<div id="environment-editor"></div>',
    script: ENVIRONMENT_SCRIPT,
  });
}
