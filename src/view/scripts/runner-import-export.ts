export const RUNNER_IMPORT_EXPORT_SCRIPT = `
function openImportCollectionDialog() {
  const modal = $('import-collection-modal');
  if (!modal) return;
  $('import-collection-file').value = '';
  $('import-collection-type').value = 'auto';
  $('import-collection-name').value = '';
  $('import-collection-status').textContent = '';
  $('import-collection-submit').disabled = true;
  modal.hidden = false;
}

function closeImportCollectionDialog() {
  const modal = $('import-collection-modal');
  if (modal) modal.hidden = true;
}

function updateImportCollectionSubmit() {
  const input = $('import-collection-file');
  const submit = $('import-collection-submit');
  if (input && submit) submit.disabled = !input.files || !input.files.length;
}

async function submitImportCollection() {
  const input = $('import-collection-file');
  const file = input && input.files ? input.files[0] : null;
  if (!file) return;
  const status = $('import-collection-status');
  const submit = $('import-collection-submit');
  submit.disabled = true;
  status.textContent = 'Importing ' + file.name + '…';
  try {
    const type = $('import-collection-type').value;
    const name = $('import-collection-name').value.trim();
    const payload = { content: await file.text(), filename: file.name, type };
    if (name) payload.name = name;
    const result = await api('/api/collections/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    closeImportCollectionDialog();
    if (result.id) {
      state.collectionId = result.id;
      state.selectedNode = { type: 'collection', id: result.id, name: result.name, collectionId: result.id };
      await loadTree(result.id);
      await loadRequests();
      const matched = result.matchedCount ? ' Matched ' + result.matchedCount + ' capture(s) to request history.' : '';
      setRunOutput('Imported "' + result.name + '" (' + result.requestCount + ' request' + (result.requestCount === 1 ? '' : 's') + ').' + matched);
    } else {
      await loadTree(state.collectionId);
      const matched = result.matchedCount || 0;
      setRunOutput('Recorded ' + matched + ' captured request(s) as request history (no new collection needed).');
    }
  } catch (error) {
    status.textContent = String(error && error.message ? error.message : error);
    submit.disabled = false;
  }
}

function exportFilename(response, fallback) {
  const disposition = response.headers.get('Content-Disposition') || '';
  const encoded = /filename\\*=UTF-8''([^;]+)/i.exec(disposition);
  if (encoded) {
    try { return decodeURIComponent(encoded[1]); } catch (error) { /* fall through */ }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  return plain ? plain[1] : fallback;
}

async function exportCollectionDownload(collectionId, format, label, extraQuery) {
  const response = await fetch(
    '/api/collections/' + encodeURIComponent(collectionId) + '/export?format=' + encodeURIComponent(format) + (extraQuery ? '&' + extraQuery : ''),
  );
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || response.statusText);
  }
  const blob = await response.blob();
  const filename = exportFilename(response, 'collection.' + (format === 'rest-client' ? 'http' : 'json'));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setRunOutput('Exported ' + label + ': ' + filename + '.');
}
`;
