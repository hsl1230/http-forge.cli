export const RUNNER_AUTH_SCRIPT = `
function showError(error) {
  setRunOutput(String(error && error.message ? error.message : error), 'error');
}

function setMode(mode) {
  state.mode = mode;
  const isRequest = mode === 'request';
  $('request-line').style.display = isRequest ? '' : 'none';
  $('request-tabs').style.display = isRequest ? '' : 'none';
  $('request-meta').style.display = isRequest ? '' : 'none';
  $('response-section').style.display = isRequest ? '' : 'none';
  if (!isRequest) $('editor').innerHTML = '';
}

function authEditor(box, auth, prefix) {
  const current = auth || { type: 'inherit' };
  const typeRow = document.createElement('label');
  typeRow.className = 'setting-row';
  const typeLabel = document.createElement('span');
  typeLabel.textContent = 'Type';
  const typeSelect = document.createElement('select');
  typeSelect.id = prefix + '-auth-type';
  for (const value of ['inherit', 'none', 'bearer', 'basic', 'apikey', 'oauth2']) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    typeSelect.appendChild(option);
  }
  typeSelect.value = current.type || 'inherit';
  typeRow.append(typeLabel, typeSelect);
  box.appendChild(typeRow);

  const fields = document.createElement('div');
  fields.id = prefix + '-auth-fields';
  box.appendChild(fields);
  const renderFields = () => {
    fields.innerHTML = '';
    const type = typeSelect.value;
    if (type === 'bearer') {
      fieldInput(fields, prefix + '-auth-bearer', 'Token', current.bearerToken || '');
    } else if (type === 'basic') {
      fieldInput(fields, prefix + '-auth-basic-user', 'Username', current.basicAuth?.username || '');
      fieldInput(fields, prefix + '-auth-basic-pass', 'Password', current.basicAuth?.password || '', 'password');
    } else if (type === 'apikey') {
      fieldInput(fields, prefix + '-auth-apikey-key', 'Key name', current.apikey?.key || '');
      fieldInput(fields, prefix + '-auth-apikey-value', 'Key value', current.apikey?.value || '');
      fieldSelect(fields, prefix + '-auth-apikey-in', 'Add to', ['header', 'query'], current.apikey?.in || 'header');
    } else if (type === 'oauth2') {
      hint(fields, 'OAuth 2.0 configuration is preserved. Token acquisition is handled by the HTTP Forge extension.');
    } else {
      hint(fields, 'No additional fields for this authorization type.');
    }
  };
  typeSelect.addEventListener('change', renderFields);
  renderFields();
}

`;
