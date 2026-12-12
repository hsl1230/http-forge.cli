export const RUNNER_MODALS_SCRIPT = `
function openEditorTab(tab) {
  const existing = state.tabs.find((entry) => entry.key === tab.key);
  if (existing) {
    state.activeTab = existing.id;
  } else {
    const entry = { ...tab, id: state.tabSeq++ };
    state.tabs.push(entry);
    state.activeTab = entry.id;
  }
  renderEditorTabs();
}

function closeEditorTab(id) {
  state.tabs = state.tabs.filter((tab) => tab.id !== id);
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
    button.className = 'editor-tab' + (tab.id === state.activeTab ? ' active' : '');
    const label = document.createElement('span');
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
      state.activeTab = tab.id;
      renderEditorTabs();
    });
    bar.appendChild(button);
  }
  renderEditorContent();
}

function renderEditorContent() {
  const active = state.tabs.find((tab) => tab.id === state.activeTab);
  const welcomePane = $('welcome-pane');
  const requestPane = $('request-pane');
  const frame = $('editor-frame');
  if (!requestPane || !frame) return;
  if (welcomePane) welcomePane.hidden = Boolean(active);
  if (!active) {
    requestPane.hidden = true;
    frame.hidden = true;
    frame.removeAttribute('src');
    return;
  }
  if (active.type === 'request') {
    requestPane.hidden = false;
    frame.hidden = true;
    frame.removeAttribute('src');
    if (active.suiteId && active.slug) {
      if (
        !state.suiteRequest
        || state.suiteRequest.suiteId !== active.suiteId
        || state.suiteRequest.slug !== active.slug
      ) {
        openSuiteRequest(active.suiteId, active.slug).catch(showError);
      }
    } else if (active.requestId && active.requestId !== state.selectedId) {
      selectRequest(active.requestId).catch(showError);
    }
    return;
  }
  requestPane.hidden = true;
  frame.hidden = false;
  frame.src = active.url;
}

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
