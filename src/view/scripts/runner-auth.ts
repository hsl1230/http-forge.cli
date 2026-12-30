import { AUTH_EDITOR_SCRIPT } from '../common/auth-common';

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

` + AUTH_EDITOR_SCRIPT;
