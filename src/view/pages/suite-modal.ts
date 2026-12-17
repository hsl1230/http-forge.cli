export const SUITE_MODAL_SCRIPT = `
function parseMs(value) {
  const parsed = parseFloat(String(value ?? '0'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatHistoryDuration(ms) {
  if (ms < 1000) return ms + 'ms';
  if (ms < 60000) return (ms / 1000).toFixed(1) + 's';
  const minutes = Math.floor(ms / 60000);
  const seconds = ((ms % 60000) / 1000).toFixed(0);
  return minutes + 'm ' + seconds + 's';
}

function renderSummaryCards(summary) {
  const cards = $('summary-cards');
  cards.hidden = false;
  cards.innerHTML = '';
  const add = (label, value, kind, id) => {
    const card = document.createElement('div');
    card.className = 'summary-card' + (kind ? ' ' + kind : '');
    if (id) card.id = id;
    const v = document.createElement('div'); v.className = 'value'; v.textContent = String(value);
    const l = document.createElement('div'); l.className = 'label'; l.textContent = label;
    card.append(v, l); cards.appendChild(card);
  };
  const total = summary.total ?? summary.totalRequests ?? 0;
  add('Passed', summary.passed || 0, 'success', 'summary-passed');
  add('Failed', summary.failed || 0, 'error', 'summary-failed');
  add('Warned', summary.warned || 0, 'warned', 'summary-warned');
  add('Skipped', summary.skipped || 0, 'warning', 'summary-skipped');
  add('Pass Rate', total ? Math.round((((summary.passed || 0) + (summary.warned || 0)) / total) * 100) + '%' : '0%', null, 'summary-pass-rate');
  add('Duration', summary.totalDuration !== undefined && summary.totalDuration !== null ? formatHistoryDuration(summary.totalDuration) : '', null, 'summary-duration');
}

let modalResult = null;
let modalDetails = null;
let modalToken = 0;
let modalBodyText = '';

function resultPassed(entry) {
  return entry.allPassed !== false && entry.p !== false && entry.passed !== false;
}

function resultStatus(entry) {
  return resultPassed(entry) ? (entry.warned === true ? 'warned' : 'passed') : 'failed';
}

function resultStatusIcon(status) {
  return status === 'failed' ? '✗' : status === 'warned' ? '⚠' : '✓';
}

function durationLabel(value) {
  if (value === undefined || value === null || value === '') return '';
  return typeof value === 'number' ? value + 'ms' : String(value);
}

function setResultModalTab(panelId) {
  document.querySelectorAll('#result-modal-tabs .result-modal-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.panel === panelId);
  });
  document.querySelectorAll('.result-modal-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === panelId);
  });
}

function setRequestSubtab(panelId) {
  document.querySelectorAll('.result-request-subtab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.panel === panelId);
  });
  document.querySelectorAll('.result-request-subpanel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === panelId);
  });
}

function closeResultModal() {
  $('result-modal').hidden = true;
  modalToken += 1;
  modalResult = null;
  modalDetails = null;
}

function displayBodyText(body, format) {
  if (body === undefined || body === null || body === '') return '';
  if (typeof body === 'string') {
    const trimmed = body.trim();
    if (!trimmed) return '';
    if (format === 'auto' || format === 'json') {
      try {
        return JSON.stringify(JSON.parse(trimmed), null, 2);
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  try {
    return JSON.stringify(body, null, 2);
  } catch {
    return String(body);
  }
}

function currentResponseBody() {
  if (modalDetails) return modalDetails.response ? modalDetails.response.body : undefined;
  return modalResult ? modalResult.responseBody : undefined;
}

function renderResponseBody() {
  const body = currentResponseBody();
  const text = displayBodyText(body, $('result-body-format').value);
  modalBodyText = text;
  if (text) {
    $('result-body-content').textContent = text;
    return;
  }
  $('result-body-content').textContent = body === undefined && !modalDetails
    ? 'No response body details are available for this run.'
    : 'No response body';
}

function renderHeadersTable(tbodyId, headers) {
  const tbody = $(tbodyId);
  tbody.innerHTML = '';
  const entries = headers && typeof headers === 'object' ? Object.entries(headers) : [];
  if (!entries.length) {
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 2;
    cell.className = 'muted';
    cell.textContent = 'No headers';
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }
  for (const [name, value] of entries) {
    const row = document.createElement('tr');
    const key = document.createElement('td');
    key.textContent = name;
    const val = document.createElement('td');
    val.textContent = Array.isArray(value) ? value.join(', ') : String(value ?? '');
    row.append(key, val);
    tbody.appendChild(row);
  }
}

function assertionStatus(assertion) {
  if (assertion.status) return assertion.status;
  if (assertion.skipped) return 'skipped';
  return assertion.passed ? 'passed' : 'failed';
}

function renderTestSummary(counts) {
  const box = $('result-test-summary');
  box.innerHTML = '';
  const items = [
    ['passed', '✓', 'passed'],
  ];
  if (counts.warned > 0) items.push(['warned', '⚠', 'warned']);
  items.push(['failed', '✗', 'failed']);
  if (counts.skipped > 0) items.push(['skipped', '⊘', 'skipped']);
  for (const [key, icon, label] of items) {
    const item = document.createElement('span');
    item.className = 'result-test-summary-item ' + key;
    item.textContent = icon + ' ' + counts[key] + ' ' + label;
    box.appendChild(item);
  }
}

function renderTestResults(assertions) {
  const rows = Array.isArray(assertions) ? assertions : [];
  const counts = { passed: 0, warned: 0, failed: 0, skipped: 0 };
  for (const assertion of rows) {
    const status = assertionStatus(assertion);
    counts[status] = (counts[status] || 0) + 1;
  }
  renderTestSummary(counts);
  const list = $('result-test-list');
  list.innerHTML = '';
  if (!rows.length) {
    list.textContent = 'No tests defined';
    return;
  }
  for (const assertion of rows) {
    const status = assertionStatus(assertion);
    const item = document.createElement('div');
    item.className = 'result-test-item ' + status;
    const icon = document.createElement('span');
    icon.className = 'result-test-icon';
    icon.textContent = status === 'failed' ? '✗' : status === 'skipped' ? '⊘' : status === 'warned' ? '⚠' : '✓';
    const content = document.createElement('div');
    content.className = 'result-test-content';
    const name = document.createElement('div');
    name.className = 'result-test-name';
    name.textContent = assertion.name || 'assertion';
    content.appendChild(name);
    if (assertion.message) {
      const message = document.createElement('div');
      message.className = 'result-test-message';
      message.textContent = assertion.message;
      content.appendChild(message);
    }
    item.append(icon, content);
    list.appendChild(item);
  }
}

function renderRequestDetails(details, entry) {
  const method = details ? details.method : entry.method;
  const url = details ? details.url : entry.url;
  const duration = details ? (details.response && details.response.time !== undefined ? details.response.time : details.duration) : (entry.httpDuration ?? entry.duration);
  $('result-request-url').textContent = url || '';
  $('result-request-method-duration').textContent = [method, durationLabel(duration)]
    .filter(Boolean).join(' • ');
  renderHeadersTable(
    'result-request-headers-table',
    details && details.request ? details.request.headers : entry.requestHeaders
  );
  const body = details && details.request ? details.request.body : entry.requestBody;
  const type = body && body.type ? body.type : '';
  const format = body && body.format ? body.format : '';
  const heading = $('result-request-body-heading');
  const content = body && Object.prototype.hasOwnProperty.call(body, 'content') ? body.content : body;
  const bodyText = displayBodyText(content, 'auto');
  const hasBody = type !== '' && type !== 'none' && bodyText !== '';
  heading.textContent = 'Request Body' + (type && type !== 'none' ? ' (' + type + (format ? ' / ' + format : '') + ')' : '');
  $('result-request-body-content').textContent = hasBody ? bodyText : 'No body';
  const bodyTab = document.querySelector('.result-request-subtab[data-panel="result-request-body-panel"]');
  if (bodyTab) bodyTab.hidden = !hasBody;
  if (!hasBody) setRequestSubtab('result-request-headers-panel');
}

function populateResultDetails(details) {
  modalDetails = details;
  const status = details.passed === false ? 'failed' : (details.warned === true ? 'warned' : 'passed');
  const icon = $('result-modal-status');
  icon.textContent = resultStatusIcon(status);
  icon.className = 'result-modal-status-icon ' + status;
  $('result-modal-title').textContent = details.name || 'request';
  const detailDuration = details.response && details.response.time !== undefined ? details.response.time : details.duration;
  $('result-modal-meta').textContent = [details.method, details.status]
    .filter((value) => value !== undefined && value !== null && value !== '').join(' ') +
    (detailDuration !== undefined && detailDuration !== null ? ' • ' + detailDuration + 'ms' : '');
  renderResponseBody();
  renderHeadersTable('result-headers-table', details.response ? details.response.headers : undefined);
  renderRequestDetails(details, modalResult || {});
  renderTestResults(details.assertions || []);
  setResultModalTab('result-body-panel');
}

function populateResultSummary(entry) {
  modalDetails = null;
  const status = resultStatus(entry);
  const icon = $('result-modal-status');
  icon.textContent = resultStatusIcon(status);
  icon.className = 'result-modal-status-icon ' + status;
  $('result-modal-title').textContent = entry.name || entry.n || 'request';
  $('result-modal-meta').textContent = [entry.method, entry.status]
    .filter((value) => value !== undefined && value !== null && value !== '').join(' ') +
    (entry.duration !== undefined && entry.duration !== null ? ' • ' + durationLabel(entry.duration) : '');
  $('result-body-content').textContent = 'Loading…';
  modalBodyText = '';
  renderHeadersTable('result-headers-table', entry.responseHeaders);
  renderRequestDetails(null, entry);
  if (Array.isArray(entry.assertions)) {
    renderTestResults(entry.assertions);
  } else {
    const total = Number(entry.assertions || 0);
    const failed = Number(entry.failedAssertions || 0);
    renderTestSummary({ passed: Math.max(0, total - failed), warned: entry.warned ? 1 : 0, failed, skipped: 0 });
    $('result-test-list').textContent = 'Test details are unavailable for this result.';
  }
  setResultModalTab('result-body-panel');
}

async function showResultModal(entry) {
  modalResult = entry;
  const token = ++modalToken;
  populateResultSummary(entry);
  $('result-modal').hidden = false;
  const file = entry.resultFile;
  if (!file || !currentRunId) {
    const consoleOutput = Array.isArray(entry.consoleOutput) ? entry.consoleOutput : [];
    $('result-body-content').textContent = consoleOutput.length
      ? consoleOutput.join('\\n')
      : 'Response details are unavailable for this result.';
    return;
  }
  try {
    const details = await api(
      '/api/runs/result?suiteId=' + encodeURIComponent(suiteId) +
      '&runId=' + encodeURIComponent(currentRunId) +
      '&file=' + encodeURIComponent(file)
    );
    if (token !== modalToken) return;
    populateResultDetails(details);
  } catch (error) {
    if (token !== modalToken) return;
    $('result-body-content').textContent = 'Unable to load response details: ' + String(error);
  }
}

async function copyResultBody() {
  const text = modalBodyText;
  try {
    await navigator.clipboard.writeText(text);
  } catch (error) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
  }
  const button = $('result-body-copy');
  const label = button.textContent;
  button.textContent = 'Copied!';
  setTimeout(() => { button.textContent = label; }, 1200);
}

`;
