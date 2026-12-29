/**
 * External script editor page.
 *
 * Mirrors the extension's "Open" action for a script node with
 * `storage: 'external'`: the `.js` file is edited in its own panel and saved
 * back to `{suiteDir}/scripts/{name}.js`.
 */

import { renderEditorShell } from '../common/editor-common';

const SCRIPT_PAGE_BODY = `
<div class="panel-actions">
  <button id="save-script" class="primary">Save script</button>
  <button id="reload-script" class="secondary">Reload</button>
  <span id="script-path" class="muted"></span>
</div>
<div id="script-editor-host"></div>
`;

const SCRIPT_PAGE_SCRIPT = `
const suiteId = queryParam('suite');
const scriptRef = queryParam('ref');

async function fileUrl() {
  return '/api/suites/' + encodeURIComponent(suiteId) + '/external/file' +
    '?kind=script&ref=' + encodeURIComponent(scriptRef);
}

async function loadScript() {
  const file = await api(await fileUrl());
  const host = $('script-editor-host');
  if (!host.__monacoMounted) {
    mountMonacoEditor(host, 'script-file-editor', file.content || '', 'javascript', (ta) => attachCompletion(ta, scriptCompletionProvider));
    host.__monacoMounted = true;
  } else {
    setMountedEditorValue(host, file.content || '');
  }
  $('script-path').textContent = file.ref || scriptRef;
  setEditorDirty(false);
}

async function saveScript() {
  const button = $('save-script');
  button.disabled = true;
  try {
    await api('/api/suites/' + encodeURIComponent(suiteId) + '/external/file', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'script', ref: scriptRef, content: $('script-file-editor').value }),
    });
    setEditorDirty(false);
    showStatus('Script saved.');
  } finally {
    button.disabled = false;
  }
}

(async () => {
  if (!suiteId || !scriptRef) throw new Error('Missing suite or script ref');
  const host = $('script-editor-host');
  host.addEventListener('input', () => setEditorDirty(true));
  host.addEventListener('change', () => setEditorDirty(true));
  await loadScript();
  $('save-script').addEventListener('click', () => saveScript().catch((error) => showStatus(String(error), true)));
  $('reload-script').addEventListener('click', () => loadScript().catch((error) => showStatus(String(error), true)));
})();
`;

export function renderSuiteScriptPage(): string {
  return renderEditorShell({
    title: 'Suite Script',
    subtitle: 'external script file',
    body: SCRIPT_PAGE_BODY,
    script: SCRIPT_PAGE_SCRIPT,
  });
}
