export const RUNNER_MODALS_SCRIPT = `
function markActiveRequestDirty() {
  const active = state.tabs.find((tab) => tab.id === state.activeTab);
  if (!active || active.type !== 'request' || !state.detail) return;
  if (active.dirty) return;
  active.dirty = true;
  syncTabDirtyIndicators();
}

function clearActiveRequestDirty() {
  const active = state.tabs.find((tab) => tab.id === state.activeTab);
  if (!active || !active.dirty) return;
  active.dirty = false;
  syncTabDirtyIndicators();
}

function syncTabDirtyIndicators() {
  for (const tab of state.tabs) {
    const button = document.querySelector('.editor-tab[data-tab-id="' + tab.id + '"]');
    if (!button) continue;
    button.classList.toggle('dirty', Boolean(tab.dirty));
  }
}

function captureRequestDetailEdits() {
  if (!state.detail) return null;
  const detail = JSON.parse(JSON.stringify(state.detail));
  const methodEditor = $('method-editor');
  if (methodEditor) detail.method = methodEditor.value;
  const urlEditor = $('url-editor');
  if (urlEditor) detail.url = urlEditor.value;
  if ($('query-editor')) detail.query = paramCollectEntries($('query-editor'));
  if ($('headers-editor')) detail.headers = paramCollectEntries($('headers-editor'));
  if ($('variables-editor')) detail.params = paramCollectRecord($('variables-editor'));
  const auth = collectAuth('request', detail.auth);
  if (auth) detail.auth = auth;
  const requestType = currentRequestType();
  detail.requestType = requestType;
  if (requestType === 'websocket') {
    detail.method = 'GET';
    detail.websocket = collectWebSocketConfig();
  } else {
    const body = collectRequestBody();
    if (body) detail.body = body;
  }
  const scripts = collectMountedScripts();
  if (scripts) detail.scripts = { ...(detail.scripts || {}), ...scripts };
  const settings = collectSettings();
  if (settings && Object.keys(settings).length) detail.settings = { ...(detail.settings || {}), ...settings };
  return detail;
}

function saveActiveTabSnapshot() {
  const active = state.tabs.find((tab) => tab.id === state.activeTab);
  if (!active || active.type !== 'request') return;
  if (!state.detail) return;
  active.snapshot = {
    collectionId: state.collectionId,
    selectedId: state.selectedId,
    suiteRequest: state.suiteRequest ? { ...state.suiteRequest } : null,
    detail: captureRequestDetailEdits(),
    response: state.response,
    tab: state.tab,
    responseTab: state.responseTab,
    requests: state.requests,
  };
}

function restoreRequestTabSnapshot(tab) {
  const snapshot = tab.snapshot;
  if (!snapshot) return false;
  state.collectionId = snapshot.collectionId || state.collectionId;
  state.requests = snapshot.requests || state.requests;
  state.selectedId = snapshot.selectedId;
  state.suiteRequest = snapshot.suiteRequest ? { ...snapshot.suiteRequest } : null;
  state.detail = snapshot.detail;
  state.response = snapshot.response;
  state.tab = snapshot.tab || 'params';
  state.responseTab = snapshot.responseTab || 'body';
  renderList();
  renderRequest();
  renderResponse();
  if (typeof refreshRequestHistory === 'function') refreshRequestHistory();
  return true;
}

function loadRequestTabFromServer(active) {
  const load = async () => {
    if (active.suiteId && active.slug) {
      await openSuiteRequest(active.suiteId, active.slug);
      return;
    }
    if (!active.requestId) return;
    if (active.collectionId && active.collectionId !== state.collectionId) {
      await loadCollectionForRequest(active.collectionId);
    }
    await selectRequest(active.requestId);
  };
  return load().catch(showError);
}

function openEditorTab(tab) {
  const existing = state.tabs.find((entry) => entry.key === tab.key);
  if (existing) {
    if (state.activeTab !== existing.id) {
      saveActiveTabSnapshot();
      state.activeTab = existing.id;
    }
  } else {
    saveActiveTabSnapshot();
    const entry = { ...tab, id: state.tabSeq++ };
    state.tabs.push(entry);
    state.activeTab = entry.id;
  }
  renderEditorTabs();
}

function closeEditorTab(id) {
  const tab = state.tabs.find((entry) => entry.id === id);
  if (!tab) return;
  if (tab.dirty && !window.confirm('"' + (tab.title || 'Editor') + '" has unsaved changes. Close anyway?')) return;
  if (tab.frame && tab.frame.parentNode) tab.frame.parentNode.removeChild(tab.frame);
  state.tabs = state.tabs.filter((entry) => entry.id !== id);
  if (state.activeTab === id) {
    state.activeTab = state.tabs.length ? state.tabs[state.tabs.length - 1].id : null;
  }
  renderEditorTabs();
}

function renderEditorTabs() {
  const bar = $('editor-tabs');
  if (!bar) return;
  bar.innerHTML = '';
  for (const tab of state.tabs) {
    const button = document.createElement('button');
    button.dataset.tabId = String(tab.id);
    button.className = 'editor-tab' + (tab.id === state.activeTab ? ' active' : '') + (tab.dirty ? ' dirty' : '');
    button.title = tab.title + (tab.dirty ? ' (unsaved changes)' : '');
    if (tab.icon) {
      const icon = document.createElement('span');
      icon.className = 'editor-tab-icon';
      if (window.HF_CODICONS && window.HF_CODICONS[tab.icon]) {
        icon.appendChild(window.hfIcon(tab.icon, { color: tab.iconColor }));
      } else {
        icon.textContent = tab.icon;
      }
      button.appendChild(icon);
    }
    const label = document.createElement('span');
    label.className = 'editor-tab-label';
    label.textContent = tab.title;
    const close = document.createElement('button');
    close.className = 'close';
    close.textContent = '×';
    close.title = 'Close';
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      closeEditorTab(tab.id);
    });
    button.append(label, close);
    button.addEventListener('click', () => {
      if (state.activeTab === tab.id) return;
      saveActiveTabSnapshot();
      state.activeTab = tab.id;
      renderEditorTabs();
    });
    bar.appendChild(button);
  }
  renderEditorContent();
}

function hideEditorFrames() {
  const container = $('editor-frames');
  if (container) container.hidden = true;
  document.querySelectorAll('#editor-frames .editor-frame').forEach((frame) => { frame.hidden = true; });
}

function showEditorFrame(tab) {
  const container = $('editor-frames');
  if (!container) return;
  container.hidden = false;
  for (const candidate of state.tabs) {
    if (candidate.frame) candidate.frame.hidden = candidate.id !== tab.id;
  }
  if (!tab.frame) {
    const frame = document.createElement('iframe');
    frame.className = 'editor-frame';
    frame.title = tab.title || 'Editor';
    frame.src = tab.url;
    container.appendChild(frame);
    tab.frame = frame;
  }
}

function renderEditorContent() {
  const active = state.tabs.find((tab) => tab.id === state.activeTab);
  const welcomePane = $('welcome-pane');
  const requestPane = $('request-pane');
  const framesContainer = $('editor-frames');
  if (!requestPane || !framesContainer) return;
  if (welcomePane) welcomePane.hidden = Boolean(active);
  if (!active) {
    requestPane.hidden = true;
    hideEditorFrames();
    return;
  }
  if (active.type === 'request') {
    requestPane.hidden = false;
    hideEditorFrames();
    if (restoreRequestTabSnapshot(active)) return;
    if (active.suiteId && active.slug) {
      if (
        !state.suiteRequest
        || state.suiteRequest.suiteId !== active.suiteId
        || state.suiteRequest.slug !== active.slug
      ) {
        void loadRequestTabFromServer(active);
      }
    } else if (active.requestId && (
      active.requestId !== state.selectedId
      || state.suiteRequest
      || (active.collectionId && active.collectionId !== state.collectionId)
    )) {
      void loadRequestTabFromServer(active);
    }
    return;
  }
  requestPane.hidden = true;
  showEditorFrame(active);
}

window.addEventListener('beforeunload', (event) => {
  if (!state.tabs.some((tab) => tab.dirty)) return;
  event.preventDefault();
  event.returnValue = '';
});

function initResizers() {
  const layout = $('layout');
  const sidebar = $('sidebar');
  const consoleArea = $('console-area');
  const responseSection = $('response-section');
  if (!layout || !sidebar || !consoleArea) return;

  try {
    const saved = JSON.parse(localStorage.getItem('hf-viewer-layout') || '{}');
    if (saved.sidebar) layout.style.setProperty('--sidebar-width', saved.sidebar + 'px');
    if (saved.console) layout.style.setProperty('--console-height', saved.console + 'px');
    if (saved.response) layout.style.setProperty('--response-height', saved.response + 'px');
  } catch (error) { /* ignore corrupt layout state */ }

  let drag = null;
  $('resize-v').addEventListener('mousedown', (event) => {
    drag = { type: 'v', start: event.clientX, size: sidebar.offsetWidth };
    document.body.style.cursor = 'ew-resize';
    document.body.classList.add('resizing');
    event.preventDefault();
  });
  $('resize-h').addEventListener('mousedown', (event) => {
    drag = { type: 'h', start: event.clientY, size: consoleArea.offsetHeight };
    document.body.style.cursor = 'ns-resize';
    document.body.classList.add('resizing');
    event.preventDefault();
  });
  const responseResize = $('resize-response');
  if (responseResize && responseSection) {
    responseResize.addEventListener('mousedown', (event) => {
      drag = { type: 'response', start: event.clientY, size: responseSection.offsetHeight };
      document.body.style.cursor = 'ns-resize';
      document.body.classList.add('resizing');
      event.preventDefault();
    });
  }
  document.addEventListener('mousemove', (event) => {
    if (!drag) return;
    if (drag.type === 'v') {
      const width = Math.max(200, Math.min(window.innerWidth - 300, drag.size + event.clientX - drag.start));
      layout.style.setProperty('--sidebar-width', width + 'px');
    } else if (drag.type === 'h') {
      const height = Math.max(80, Math.min(window.innerHeight - 200, drag.size - (event.clientY - drag.start)));
      layout.style.setProperty('--console-height', height + 'px');
    } else if (drag.type === 'response') {
      const height = Math.max(80, Math.min(window.innerHeight - 120, drag.size - (event.clientY - drag.start)));
      layout.style.setProperty('--response-height', height + 'px');
    }
  });
  document.addEventListener('mouseup', () => {
    if (!drag) return;
    const previousType = drag.type;
    drag = null;
    document.body.style.cursor = '';
    document.body.classList.remove('resizing');
    localStorage.setItem('hf-viewer-layout', JSON.stringify({
      sidebar: sidebar.offsetWidth,
      console: consoleArea.offsetHeight,
      response: responseSection ? responseSection.offsetHeight : 240,
    }));
  });
}

`;
