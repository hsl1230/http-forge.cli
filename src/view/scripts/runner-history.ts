export const RUNNER_HISTORY_SCRIPT = `
function historyFormatTime(timestamp) {
  try {
    return new Date(timestamp).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (error) {
    return '';
  }
}

function historyFormatDuration(ms) {
  const value = typeof ms === 'number' && isFinite(ms) ? ms : 0;
  return value.toLocaleString() + 'ms';
}

function historyTarget() {
  if (!state || !state.detail || state.suiteRequest) return null;
  const environment = state.selectedEnvironment || ($('environment') ? $('environment').value : '');
  const requestId = state.selectedId || (state.detail && state.detail.id);
  if (!state.collectionId || !requestId || !environment) return null;
  return { collectionId: state.collectionId, requestId: requestId, environment: environment };
}

function applyHistorySidebarState() {
  const sidebar = $('history-sidebar');
  const toggle = $('sidebar-toggle');
  if (!sidebar || !toggle) return;
  if (state.suiteRequest) {
    sidebar.style.display = 'none';
    toggle.style.display = 'none';
    return;
  }
  sidebar.style.display = '';
  toggle.style.display = '';
  toggle.classList.toggle('hidden', !sidebar.classList.contains('collapsed'));
  const envLabel = $('history-env');
  if (envLabel) {
    envLabel.textContent = state.selectedEnvironment || ($('environment') ? $('environment').value : '') || 'dev';
  }
}

function historyEmptyElement() {
  const empty = document.createElement('div');
  empty.className = 'history-empty';
  empty.textContent = 'No history yet';
  return empty;
}

function renderRequestHistory(groups) {
  const box = $('history-list');
  if (!box) return;
  box.innerHTML = '';
  const list = Array.isArray(groups) ? groups : [];
  list.forEach(function(group) {
    if (!group || !Array.isArray(group.entries) || group.entries.length === 0) return;
    box.appendChild(historyCreateGroup(group));
  });
  if (!box.children.length) box.appendChild(historyEmptyElement());
}

function historyCreateGroup(group) {
  const wrapper = document.createElement('div');
  wrapper.className = 'history-group' + (group.isCurrent ? ' current-branch' : '');
  const header = document.createElement('div');
  header.className = 'history-group-header';

  const chevron = document.createElement('span');
  chevron.className = 'chevron';
  chevron.textContent = '▼';
  header.appendChild(chevron);

  const label = document.createElement('span');
  if (group.ticket) label.className = 'ticket-link';
  label.textContent = group.ticket || group.branch || 'Unknown';
  header.appendChild(label);

  if (group.isCurrent) {
    const current = document.createElement('span');
    current.className = 'current-badge';
    current.title = 'Current branch';
    current.textContent = '📍';
    header.appendChild(current);
  }
  if (group.isShared) {
    const badge = document.createElement('span');
    badge.className = 'shared-badge';
    badge.textContent = 'shared';
    header.appendChild(badge);
    const rename = document.createElement('button');
    rename.type = 'button';
    rename.className = 'rename-button';
    rename.title = 'Rename shared group';
    rename.textContent = '✎';
    rename.addEventListener('click', function(event) {
      event.stopPropagation();
      historyRenameSharedGroup(group.branch).catch(showError);
    });
    header.appendChild(rename);
  }

  header.addEventListener('click', function() {
    wrapper.classList.toggle('collapsed');
  });

  const entries = document.createElement('div');
  entries.className = 'history-group-entries';
  group.entries.forEach(function(entry) {
    entries.appendChild(historyCreateEntry(entry, Boolean(group.isShared)));
  });

  wrapper.appendChild(header);
  wrapper.appendChild(entries);
  return wrapper;
}

function historyCreateEntry(entry, isShared) {
  const statusCode = (entry.response && entry.response.status) || entry.statusCode || 0;
  const timestamp = entry.timestamp || Date.now();
  const executionTime = (entry.response && entry.response.time) || 0;
  let durationClass = '';
  if (executionTime > 0) {
    if (executionTime < 500) durationClass = 'fast';
    else if (executionTime > 3000) durationClass = 'very-slow';
    else if (executionTime > 1000) durationClass = 'slow';
  }

  const row = document.createElement('div');
  row.className = 'history-entry';
  row.dataset.entryId = entry.id || '';

  const time = document.createElement('span');
  time.className = 'time';
  time.textContent = historyFormatTime(timestamp);

  const status = document.createElement('span');
  status.className = 'status ' + (statusCode >= 200 && statusCode < 400 ? 'success' : 'error');
  status.textContent = String(statusCode);

  const duration = document.createElement('span');
  duration.className = 'duration ' + durationClass;
  duration.textContent = historyFormatDuration(executionTime);

  const action = document.createElement('button');
  action.type = 'button';
  action.className = 'icon-btn ' + (isShared ? 'move-btn' : 'share-btn');
  action.title = isShared ? 'Move to shared group' : 'Share';
  action.textContent = isShared ? '⇄' : '⤴';
  action.addEventListener('click', function(event) {
    event.stopPropagation();
    if (isShared) historyMoveSharedEntry(entry.id).catch(showError);
    else historyShareEntry(entry.id).catch(showError);
  });

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'icon-btn delete-btn';
  remove.title = 'Delete';
  remove.textContent = '×';
  remove.addEventListener('click', function(event) {
    event.stopPropagation();
    historyDeleteEntry(entry.id, isShared).catch(showError);
  });

  row.addEventListener('click', function() {
    document.querySelectorAll('.history-entry.active').forEach(function(el) { el.classList.remove('active'); });
    row.classList.add('active');
    historyUseEntry(entry, isShared).catch(showError);
  });

  row.appendChild(time);
  row.appendChild(status);
  row.appendChild(duration);
  row.appendChild(action);
  row.appendChild(remove);
  return row;
}

async function refreshRequestHistory() {
  applyHistorySidebarState();
  const target = historyTarget();
  const box = $('history-list');
  if (!box) return;
  if (!target) {
    if (state.suiteRequest) return;
    box.innerHTML = '';
    box.appendChild(historyEmptyElement());
    return;
  }
  const key = target.collectionId + '|' + target.requestId + '|' + target.environment;
  try {
    const data = await api(
      '/api/history/groups?collectionId=' + encodeURIComponent(target.collectionId) +
      '&requestId=' + encodeURIComponent(target.requestId) +
      '&environment=' + encodeURIComponent(target.environment)
    );
    const current = historyTarget();
    if (!current) return;
    if (current.collectionId + '|' + current.requestId + '|' + current.environment !== key) return;
    const envLabel = $('history-env');
    if (envLabel) envLabel.textContent = target.environment;
    renderRequestHistory(data && data.history ? data.history : []);
  } catch (error) {
    const current = historyTarget();
    if (current && current.collectionId + '|' + current.requestId + '|' + current.environment === key) {
      box.innerHTML = '';
      box.appendChild(historyEmptyElement());
    }
  }
}

async function historyUseEntry(entry, isShared) {
  if (!entry) return;
  const target = historyTarget();
  if (!target) return;
  const query =
    'collectionId=' + encodeURIComponent(target.collectionId) +
    '&requestId=' + encodeURIComponent(target.requestId) +
    '&entryId=' + encodeURIComponent(entry.id) +
    '&environment=' + encodeURIComponent(target.environment) +
    (isShared ? '&shared=1' : '');
  try {
    const full = await api('/api/history/response?' + query);
    const current = historyTarget();
    if (!current) return;
    if (current.collectionId !== target.collectionId ||
        current.requestId !== target.requestId ||
        current.environment !== target.environment) return;
    state.response = full ? {
      status: full.status,
      ok: full.status >= 200 && full.status < 400,
      statusText: full.statusText,
      headers: full.headers,
      cookies: full.cookies,
      body: full.body,
      duration: full.time,
      consoleOutput: []
    } : null;
    state.responseTab = 'body';
    renderResponse();
    if (typeof setRunOutput === 'function') setRunOutput('Loaded history entry.', 'info');
  } catch (error) {
    if (typeof setRunOutput === 'function') {
      setRunOutput(String(error && error.message ? error.message : error), 'error');
    }
  }
}

async function historyPost(path, payload) {
  return api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

function historyApplyGroupsResponse(data) {
  if (data && Array.isArray(data.history)) {
    renderRequestHistory(data.history);
  } else if (typeof refreshRequestHistory === 'function') {
    refreshRequestHistory();
  }
}

async function historyShareEntry(entryId) {
  const target = historyTarget();
  if (!target) return;
  const tag = window.prompt('Enter tag/group name for shared history');
  if (!tag || !tag.trim()) return;
  const data = await historyPost('/api/history/share', Object.assign({}, target, {
    entryId: entryId,
    tag: tag.trim()
  }));
  historyApplyGroupsResponse(data);
}

async function historyMoveSharedEntry(entryId) {
  const target = historyTarget();
  if (!target) return;
  const tag = window.prompt('Enter new shared group name');
  if (!tag || !tag.trim()) return;
  const data = await historyPost('/api/history/move', Object.assign({}, target, {
    entryId: entryId,
    tag: tag.trim()
  }));
  historyApplyGroupsResponse(data);
}

async function historyDeleteEntry(entryId, isShared) {
  const target = historyTarget();
  if (!target) return;
  const data = await historyPost('/api/history/delete', Object.assign({}, target, {
    entryId: entryId,
    shared: Boolean(isShared)
  }));
  historyApplyGroupsResponse(data);
}

async function historyRenameSharedGroup(tag) {
  const target = historyTarget();
  if (!target) return;
  const next = window.prompt('Rename shared group', tag || '');
  if (!next || !next.trim() || next.trim() === tag) return;
  const data = await historyPost('/api/history/rename-group', Object.assign({}, target, {
    oldTag: tag,
    newTag: next.trim()
  }));
  historyApplyGroupsResponse(data);
}

function initHistorySidebar() {
  const sidebar = $('history-sidebar');
  const handle = $('sidebar-resize-handle');
  const collapse = $('collapse-sidebar-btn');
  const expand = $('expand-sidebar-btn');
  const toggle = $('sidebar-toggle');
  if (!sidebar) return;

  if (collapse && toggle) {
    collapse.addEventListener('click', function() {
      sidebar.classList.add('collapsed');
      toggle.classList.remove('hidden');
    });
  }
  if (expand && toggle) {
    expand.addEventListener('click', function() {
      sidebar.classList.remove('collapsed');
      toggle.classList.add('hidden');
    });
  }

  if (handle) {
    let resizing = false;
    let startX = 0;
    let startWidth = 0;
    handle.addEventListener('mousedown', function(event) {
      resizing = true;
      startX = event.clientX;
      startWidth = sidebar.offsetWidth;
      handle.classList.add('dragging');
      document.body.classList.add('resizing');
      event.preventDefault();
    });
    document.addEventListener('mousemove', function(event) {
      if (!resizing) return;
      const width = Math.max(150, Math.min(400, startWidth + event.clientX - startX));
      sidebar.style.width = width + 'px';
    });
    document.addEventListener('mouseup', function() {
      if (!resizing) return;
      resizing = false;
      handle.classList.remove('dragging');
      document.body.classList.remove('resizing');
    });
  }
  applyHistorySidebarState();
}
`;
