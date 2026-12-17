export const SUITE_FLOW_SCRIPT = `
function markDirty(dirty) {
  $('dirty-state').textContent = dirty ? 'Unsaved changes' : '';
  if (typeof setEditorDirty === 'function') setEditorDirty(dirty);
}

/**
 * Flow node catalogue (icon, label, color, description). Kept in sync with the
 * VS Code flow editor's NODE_TYPES so the CLI and extension show the same node
 * icons and picker cards.
 */
const NODE_TYPES = [
  { type: 'request', label: 'Request', icon: '\\u{1F310}', color: '#4caf50', description: 'Run a request from a collection' },
  { type: 'script', label: 'Script', icon: '\\u26A1', color: '#9c27b0', description: 'Run JS — pm.variables, pm.environment…' },
  { type: 'if', label: 'If / Else', icon: '\\u25C7', color: '#2196f3', description: 'Branch on a JS condition' },
  { type: 'for', label: 'For Loop', icon: '\\u21BB', color: '#ff9800', description: 'init / condition / update loop' },
  { type: 'while', label: 'While Loop', icon: '\\u21BA', color: '#ff5722', description: 'Loop while a condition is true' },
  { type: 'switch', label: 'Switch', icon: '\\u21CC', color: '#009688', description: 'Multi-branch switch on an expression' },
  { type: 'block', label: 'Block', icon: '\\u25A3', color: '#607d8b', description: 'Group of nodes' },
  { type: 'suite', label: 'Suite', icon: '\\u{1F4C4}', color: '#795548', description: 'Execute an external suite by path' },
];
const NODE_TYPE_MAP = {};
for (const nodeType of NODE_TYPES) NODE_TYPE_MAP[nodeType.type] = nodeType;

function nodeTypeMeta(type) {
  return NODE_TYPE_MAP[type] || { type: type || 'node', label: type || 'node', icon: '\\u2022', color: '#607d8b', description: '' };
}

function createNodeBadge(type) {
  const meta = nodeTypeMeta(type);
  const badge = document.createElement('span');
  badge.className = 'node-badge';
  badge.style.background = meta.color;
  badge.title = meta.type;
  badge.textContent = meta.icon;
  return badge;
}

function nodeName(node) { return node.name || node.type || 'node'; }

function _nodeSummary(node) {
  if (!node) return '';
  if (node.type === 'request') {
    const r = node.request || {};
    const parts = [r.collectionName, r.folderPath].filter(Boolean);
    return parts.length ? parts.join(' › ') : (r.method || '');
  }
  if (node.type === 'script') {
    if (node.scriptRef) return 'ref → ' + node.scriptRef;
    const src = typeof node.script === 'string' ? node.script : (node.script || []).join('\\n');
    const first = String(src || '').trim().split('\\n')[0].trim();
    return first || '(empty)';
  }
  if (node.type === 'if') return node.if || node.condition || '(no condition)';
  if (node.type === 'for') {
    const condition = node.loopCondition !== undefined && node.loopCondition !== null
      ? node.loopCondition
      : (node.condition !== undefined && node.condition !== null ? node.condition : 'true');
    return 'cond: ' + condition + (node.maxIterations ? ', max ' + node.maxIterations : '');
  }
  if (node.type === 'while') {
    return (node.while || node.condition || 'false') + (node.maxIterations ? ', max ' + node.maxIterations : '');
  }
  if (node.type === 'switch') return 'switch(' + (node.expression || '?') + ')';
  if (node.type === 'block') {
    return node.storage === 'external'
      ? 'external: ' + (node.blockRef || 'block')
      : ((node.nodes || []).length + ' node(s)');
  }
  if (node.type === 'suite') {
    const ref = node.suiteRef || '(no ref)';
    const status = node.suiteRef ? suiteRefStatus.get(node.suiteRef) : null;
    if (status && status.valid === false) return ref + ' \u26A0';
    const label = status && status.valid && status.name && status.name !== status.ref
      ? status.name + ' \u2014 ' + ref
      : ref;
    const changed = status && status.valid && status.stale === true ? ' \u00B7 changed' : '';
    return label + changed + (node.hook === true ? ' (hook)' : '');
  }
  return node.type || '';
}

function nodeSummary(node) {
  const s = _nodeSummary(node);
  return s.length > 60 ? s.slice(0, 57) + '...' : s;
}

function getByPath(root, path) {
  let current = root;
  for (const part of path) current = current[part];
  return current;
}
function setByPath(root, path, value) {
  let current = root;
  for (let i = 0; i < path.length - 1; i++) current = current[path[i]];
  current[path[path.length - 1]] = value;
}
function deleteByPath(root, path) {
  let current = root;
  for (let i = 0; i < path.length - 1; i++) current = current[path[i]];
  if (Array.isArray(current)) current.splice(path[path.length - 1], 1);
  else delete current[path[path.length - 1]];
}

function nodeChildren(node) {
  const lists = [];
  if (Array.isArray(node.nodes)) lists.push({ label: 'nodes', path: ['nodes'], items: node.nodes });
  if (Array.isArray(node.then)) lists.push({ label: 'then', path: ['then'], items: node.then });
  if (Array.isArray(node.else)) lists.push({ label: 'else', path: ['else'], items: node.else });
  if (Array.isArray(node.default)) lists.push({ label: 'default', path: ['default'], items: node.default });
  if (Array.isArray(node.cases)) {
    node.cases.forEach((entry, index) => {
      if (Array.isArray(entry.nodes)) lists.push({ label: 'case ' + index, path: ['cases', index, 'nodes'], items: entry.nodes });
    });
  }
  return lists;
}

function suiteRefId(ref) {
  let id = String(ref || '').replace(/\\\\/g, '/');
  if (id.endsWith('/suite.json')) id = id.slice(0, -'/suite.json'.length);
  else if (id.endsWith('.suite.json')) id = id.slice(0, -'.suite.json'.length);
  const parts = id.split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
}

function loadSuitePreviewByRef(ref) {
  const trimmed = String(ref || '').trim();
  if (!trimmed) return Promise.reject(new Error('This suite node has no Suite Ref.'));
  return api(
    '/api/suites/' + encodeURIComponent(suiteId) + '/references?ref=' + encodeURIComponent(trimmed),
  );
}

function loadSuitePreview(node) {
  return loadSuitePreviewByRef(node && node.suiteRef);
}

function collectSuiteRefs(nodes) {
  const refs = new Set();
  const walk = (list) => {
    for (const node of list || []) {
      if (!node || typeof node !== 'object') continue;
      if (node.type === 'suite' && node.hook !== true
        && typeof node.suiteRef === 'string' && node.suiteRef.trim()) {
        refs.add(node.suiteRef.trim());
      }
      for (const key of ['nodes', 'then', 'else', 'default']) {
        if (Array.isArray(node[key])) walk(node[key]);
      }
      if (Array.isArray(node.elseif)) {
        for (const branch of node.elseif) if (branch && Array.isArray(branch.nodes)) walk(branch.nodes);
      }
      if (Array.isArray(node.cases)) {
        for (const entry of node.cases) if (entry && Array.isArray(entry.nodes)) walk(entry.nodes);
      }
    }
  };
  walk(nodes);
  return Array.from(refs);
}

async function refreshSuiteRefContext() {
  try {
    const suites = await api('/api/suites');
    availableSuiteRefs = suites.map((suite) => ({
      ref: suite.folderPath ? suite.folderPath + '/' + suite.id : suite.id,
      name: suite.name,
    }));
  } catch (error) {
    availableSuiteRefs = [];
  }
  suiteRefStatus.clear();
  const refs = collectSuiteRefs(suiteData && suiteData.nodes ? suiteData.nodes : []);
  if (refs.length) {
    try {
      const response = await api('/api/suites/' + encodeURIComponent(suiteId) + '/references/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refs }),
      });
      const results = (response && response.results) || {};
      for (const ref of Object.keys(results)) suiteRefStatus.set(ref, results[ref]);
    } catch (error) {
      // Keep the previous map; the summary simply omits warnings.
    }
  }
  renderFlow();
}

function loadSuitePreviewFor(nodeKey, node) {
  suitePreviews.set(nodeKey, { ref: node.suiteRef, status: 'loading' });
  renderFlow();
  return loadSuitePreview(node)
    .then((data) => {
      suitePreviews.set(nodeKey, {
        ref: node.suiteRef,
        status: 'loaded',
        name: data && data.name,
        nodes: (data && data.nodes) || [],
      });
    })
    .catch((error) => {
      suitePreviews.set(nodeKey, {
        ref: node.suiteRef,
        status: 'error',
        error: String(error && error.message ? error.message : error),
      });
    })
    .then(() => renderFlow());
}

function loadNestedSuitePreview(key, ref) {
  nestedSuitePreviews.set(key, { ref, status: 'loading' });
  renderFlow();
  return loadSuitePreviewByRef(ref)
    .then((data) => {
      nestedSuitePreviews.set(key, {
        ref,
        status: 'loaded',
        name: data && data.name,
        nodes: (data && data.nodes) || [],
      });
    })
    .catch((error) => {
      nestedSuitePreviews.set(key, {
        ref,
        status: 'error',
        error: String(error && error.message ? error.message : error),
      });
    })
    .then(() => renderFlow());
}

function pathPartsFromKey(key) {
  return String(key).split('.').map((part) => (/^\d+\$/.test(part) ? Number(part) : part));
}

window.addEventListener('focus', () => {
  if (!suiteData) return;
  for (const key of Array.from(expandedSuiteNodes)) {
    const node = getByPath(suiteData, pathPartsFromKey(key));
    if (node && node.type === 'suite') {
      void loadSuitePreviewFor(key, node);
    }
  }
  for (const key of Array.from(expandedNestedSuiteNodes)) {
    const entry = nestedSuitePreviews.get(key);
    if (entry && entry.ref && entry.status !== 'loading') {
      void loadNestedSuitePreview(key, entry.ref);
    }
  }
  void refreshSuiteRefContext();
});

function renderSuitePreview(container, preview, node, nodeKey) {
  if (!String(node.suiteRef || '').trim()) {
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = 'This suite node has no Suite Ref yet.';
    container.appendChild(note);
    return;
  }
  if (!preview || preview.status === 'loading') {
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = 'Loading referenced suite…';
    container.appendChild(note);
    return;
  }
  if (preview.status === 'error') {
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = 'Could not load referenced suite: ' + preview.error;
    container.appendChild(note);
    return;
  }

  const note = document.createElement('p');
  note.className = 'muted';
  note.textContent = 'Referenced suite “' + (preview.name || node.suiteRef) + '” — read-only preview. Use ⋯ → Open Referenced Suite to edit.';
  container.appendChild(note);

  const list = document.createElement('div');
  list.className = 'flow-children';
  const previewNodes = Array.isArray(preview.nodes) ? preview.nodes : [];
  if (!previewNodes.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'This suite has no nodes.';
    list.appendChild(empty);
  }
  const chain = [String(node.suiteRef || '').trim()];
  previewNodes.forEach((child, index) => {
    appendPreviewNode(list, child, 'nested:' + nodeKey + '/' + index, chain);
  });
  container.appendChild(list);
}

/** Child lists for a read-only preview card (branches are labelled). */
function previewBranchLists(node) {
  const lists = [];
  if (Array.isArray(node.then)) lists.push({ label: 'then', items: node.then });
  if (Array.isArray(node.elseif)) {
    node.elseif.forEach((branch) => {
      if (branch && Array.isArray(branch.nodes)) {
        lists.push({ label: 'else if: ' + (branch.condition || 'true'), items: branch.nodes });
      }
    });
  }
  if (Array.isArray(node.else)) lists.push({ label: 'else', items: node.else });
  if (Array.isArray(node.cases)) {
    node.cases.forEach((entry, index) => {
      if (entry && Array.isArray(entry.nodes)) {
        const matcher = entry.equals !== undefined ? String(entry.equals) : (entry.condition || 'case ' + index);
        lists.push({ label: 'case ' + matcher, items: entry.nodes });
      }
    });
  }
  if (Array.isArray(node.default)) lists.push({ label: 'default', items: node.default });
  if (Array.isArray(node.nodes)) lists.push({ label: '', items: node.nodes });
  return lists;
}

/** Render a previewed node and all of its foldable children (read-only). */
function appendPreviewNode(container, node, key, chain) {
  const card = document.createElement('div');
  card.className = 'flow-node';
  card.style.opacity = '0.85';
  const title = document.createElement('div');
  title.className = 'flow-title';
  const badge = createNodeBadge(node && node.type);
  const label = document.createElement('strong');
  label.className = 'node-label';
  label.textContent = nodeName(node || {});
  card.appendChild(title);
  const summary = document.createElement('div');
  summary.className = 'node-summary muted';
  summary.textContent = nodeSummary(node);
  if (node && node.type === 'suite' && node.suiteRef) {
    const status = suiteRefStatus.get(node.suiteRef);
    summary.title = status && status.valid && status.stale === true
      ? node.suiteRef + ' \u2014 changed since the last run'
      : node.suiteRef;
  }
  if (node && node.enabled === false) {
    summary.textContent += ' (disabled)';
    card.style.opacity = '0.55';
  }

  if (!node || node.type !== 'suite') {
    title.append(badge, label);
    card.appendChild(summary);
    for (const [listIndex, list] of previewBranchLists(node || {}).entries()) {
      if (!list.items.length) continue;
      const box = document.createElement('div');
      box.className = 'flow-children';
      if (list.label) {
        const branchLabel = document.createElement('div');
        branchLabel.className = 'muted';
        branchLabel.textContent = list.label;
        box.appendChild(branchLabel);
      }
      list.items.forEach((child, childIndex) => {
        appendPreviewNode(box, child, key + '/' + listIndex + '/' + childIndex, chain);
      });
      card.appendChild(box);
    }
    container.appendChild(card);
    return;
  }

  // Nested suite node: expand on demand, with cycle and depth guards.
  const ref = String(node.suiteRef || '').trim();
  let reason = '';
  if (!ref) reason = 'This suite node has no Suite Ref yet.';
  else if (chain.includes(ref)) reason = 'Cycle: \\u201C' + ref + '\\u201D already appears above.';
  else if (chain.length >= PREVIEW_MAX_DEPTH) reason = 'Nested suite previews stop at depth ' + PREVIEW_MAX_DEPTH + '.';

  if (reason) {
    title.append(badge, label);
    summary.textContent += ' \\u26A0';
    summary.title = reason;
  } else {
    const expanded = expandedNestedSuiteNodes.has(key);
    const twisty = document.createElement('span');
    twisty.className = 'twisty';
    twisty.textContent = expanded ? '\\u25BE' : '\\u25B8';
    twisty.title = expanded ? 'Collapse nested suite' : 'Preview nested suite';
    twisty.addEventListener('click', (event) => {
      event.stopPropagation();
      if (expandedNestedSuiteNodes.has(key)) {
        expandedNestedSuiteNodes.delete(key);
        renderFlow();
        return;
      }
      expandedNestedSuiteNodes.add(key);
      void loadNestedSuitePreview(key, ref);
    });
    title.append(twisty, badge, label);
  }
  card.appendChild(title);
  card.appendChild(summary);

  if (!reason && expandedNestedSuiteNodes.has(key)) {
    const nestedPreview = nestedSuitePreviews.get(key);
    const box = document.createElement('div');
    box.className = 'flow-children';
    const note = document.createElement('p');
    note.className = 'muted';
    if (!nestedPreview || nestedPreview.status === 'loading') {
      note.textContent = 'Loading referenced suite\\u2026';
    } else if (nestedPreview.status === 'error') {
      note.textContent = 'Could not load referenced suite: ' + nestedPreview.error;
    } else {
      note.textContent = 'Referenced suite \\u201C' + (nestedPreview.name || ref) + '\\u201D \\u2014 read-only preview.';
      box.appendChild(note);
      const nestedNodes = Array.isArray(nestedPreview.nodes) ? nestedPreview.nodes : [];
      if (!nestedNodes.length) {
        const empty = document.createElement('p');
        empty.className = 'muted';
        empty.textContent = 'This suite has no nodes.';
        box.appendChild(empty);
      }
      const nextChain = chain.concat(ref);
      nestedNodes.forEach((child, index) => {
        appendPreviewNode(box, child, key + '/' + index, nextChain);
      });
      card.appendChild(box);
      container.appendChild(card);
      return;
    }
    box.appendChild(note);
    card.appendChild(box);
  }
  container.appendChild(card);
}

function renderNodes(nodes, listPath, container, level) {
  container.innerHTML = '';
  if (!nodes.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'No nodes here.';
    container.appendChild(empty);
    return;
  }
  nodes.forEach((node, index) => {
    const nodePath = listPath.concat([index]);
    const nodeKey = nodePath.join('.');
    const isSuiteNode = node.type === 'suite';
    const previewStored = isSuiteNode ? suitePreviews.get(nodeKey) : null;
    const preview = previewStored && previewStored.ref === node.suiteRef ? previewStored : null;
    const suiteExpanded = isSuiteNode && expandedSuiteNodes.has(nodeKey);
    const children = isSuiteNode ? [] : nodeChildren(node);
    const hasChildren = isSuiteNode ? true : children.some((child) => child.items.length > 0);
    const collapsed = isSuiteNode ? !suiteExpanded : collapsedNodes.has(nodeKey);

    const card = document.createElement('div');
    card.className = 'flow-node';
    const title = document.createElement('div');
    title.className = 'flow-title';

    const twisty = document.createElement('span');
    twisty.className = 'twisty';
    twisty.textContent = hasChildren ? (collapsed ? '▸' : '▾') : '';
    if (hasChildren) {
      twisty.title = collapsed
        ? (isSuiteNode ? 'Preview referenced suite' : 'Expand node')
        : 'Collapse node';
      twisty.addEventListener('click', (event) => {
        event.stopPropagation();
        if (isSuiteNode) {
          if (expandedSuiteNodes.has(nodeKey)) {
            expandedSuiteNodes.delete(nodeKey);
            renderFlow();
            return;
          }
          expandedSuiteNodes.add(nodeKey);
          void loadSuitePreviewFor(nodeKey, node);
          return;
        }
        if (collapsedNodes.has(nodeKey)) collapsedNodes.delete(nodeKey);
        else collapsedNodes.add(nodeKey);
        renderFlow();
      });
    }

    const badge = createNodeBadge(node.type);
    const label = document.createElement('strong');
    label.className = 'node-label';
    label.textContent = nodeName(node);
    const menuBtn = document.createElement('button');
    menuBtn.className = 'btn secondary btn-sm';
    menuBtn.textContent = '⋯';
    menuBtn.style.marginLeft = 'auto';
    menuBtn.addEventListener('click', (e) => { e.stopPropagation(); showNodeContextMenu(e, node, nodes, nodePath); });
    title.append(twisty, badge, label, menuBtn);
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      showNodeContextMenu(e, node, nodes, nodePath);
    });
    card.appendChild(title);
    const summary = document.createElement('div');
    summary.className = 'node-summary muted';
    summary.textContent = nodeSummary(node);
    if (node.type === 'suite' && node.suiteRef) {
      const status = suiteRefStatus.get(node.suiteRef);
      summary.title = status && status.valid && status.stale === true
        ? node.suiteRef + ' \u2014 changed since the last run'
        : node.suiteRef;
    }
    if (node.enabled === false) summary.textContent += ' (disabled)';
    card.appendChild(summary);

    if (!collapsed) {
      if (isSuiteNode) {
        const previewBox = document.createElement('div');
        previewBox.className = 'flow-children';
        card.appendChild(previewBox);
        renderSuitePreview(previewBox, preview, node, nodeKey);
      } else {
        for (const child of children) {
          if (!child.items.length) continue;
          const childBox = document.createElement('div');
          childBox.className = 'flow-children';
          card.appendChild(childBox);
          renderNodes(child.items, nodePath.concat(child.path), childBox, level + 1);
        }
      }
    }
    container.appendChild(card);
  });
}

function placeContextMenu(menu, event) {
  const margin = 4;
  const rect = menu.getBoundingClientRect();
  const left = Math.max(margin, Math.min(event.clientX, window.innerWidth - rect.width - margin));
  const top = Math.max(margin, Math.min(event.clientY, window.innerHeight - rect.height - margin));
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
}

function showEditorContextMenu(event, items) {
  const existing = document.querySelector('.editor-context-menu');
  if (existing) existing.remove();
  const menu = document.createElement('div');
  menu.className = 'context-menu editor-context-menu';
  for (const item of items) {
    const button = document.createElement('button');
    button.textContent = item.label;
    if (item.danger) button.className = 'danger';
    button.addEventListener('click', (clickEvent) => {
      clickEvent.stopPropagation();
      menu.remove();
      Promise.resolve().then(item.action).catch((error) => showStatus(String(error), true));
    });
    menu.appendChild(button);
  }
  document.body.appendChild(menu);
  placeContextMenu(menu, event);
  const close = (clickEvent) => {
    if (!menu.contains(clickEvent.target)) {
      menu.remove();
      document.removeEventListener('click', close);
    }
  };
  setTimeout(() => document.addEventListener('click', close), 0);
}

function openReferencedSuiteByRef(value) {
  const ref = String(value || '').trim();
  if (!ref) {
    showStatus('This suite node has no Suite Ref.', true);
    return;
  }
  const status = suiteRefStatus.get(ref);
  const id = (status && status.suiteId) || suiteRefId(ref);
  if (!id) {
    showStatus('Could not resolve the referenced suite id.', true);
    return;
  }
  window.open('/suite.html?id=' + encodeURIComponent(id), '_blank');
}

function openReferencedSuite(node) {
  openReferencedSuiteByRef(node && node.suiteRef);
}

function showNodeContextMenu(event, node, siblings, nodePath) {
  const enabled = node.enabled !== false;
  const items = [
    { label: '\\u270E Edit', action: () => openNodeEditor(node, nodePath) },
  ];
  if (node.type === 'request') {
    items.push(
      { label: '\\u2197 Open Original', action: () => openRequestTester(node.request, 'original') },
      { label: '\\u21BA Reset to Collection', action: () => resetSuiteRequest(node.request) },
    );
  }
  if (node.type === 'suite') {
    items.push({ label: '\\u2197 Open Referenced Suite', action: () => openReferencedSuite(node) });
  }
  if (node.type === 'block' || node.type === 'for' || node.type === 'while') {
    items.push({ label: '+ Child node', action: () => {
      node.nodes = Array.isArray(node.nodes) ? node.nodes : [];
      showBranchTypePicker(node.nodes, nodePath.concat(['nodes']));
    } });
  }
  if (node.type === 'if') {
    items.push({ label: '+ Then', action: () => {
      node.then = Array.isArray(node.then) ? node.then : [];
      showBranchTypePicker(node.then, nodePath.concat(['then']));
    } });
    items.push({ label: '+ Else', action: () => {
      node.else = Array.isArray(node.else) ? node.else : [];
      showBranchTypePicker(node.else, nodePath.concat(['else']));
    } });
  }
  if (node.type === 'switch') {
    items.push({ label: '+ Case', action: () => {
      node.cases = Array.isArray(node.cases) ? node.cases : [];
      node.cases.push({ value: 'case', nodes: [] });
      markDirty(true);
      renderFlow();
      showStatus('Case added. Edit the switch node to set its value.');
    } });
    items.push({ label: '+ Default', action: () => {
      node.default = Array.isArray(node.default) ? node.default : [];
      showBranchTypePicker(node.default, nodePath.concat(['default']));
    } });
  }
  const index = siblings.indexOf(node);
  const moveTo = (target) => {
    if (target < 0 || target >= siblings.length) return;
    const [moved] = siblings.splice(index, 1);
    siblings.splice(target, 0, moved);
    markDirty(true);
    renderFlow();
  };
  items.push(
    { label: '\\u2191 Move Up', action: () => moveTo(index - 1) },
    { label: '\\u2193 Move Down', action: () => moveTo(index + 1) },
    { label: enabled ? '\\u25CB Disable' : '\\u25CF Enable', action: () => { node.enabled = node.enabled === false ? undefined : false; markDirty(true); renderFlow(); } },
    { label: '\\xD7 Remove', danger: true, action: () => { const idx = siblings.indexOf(node); if (idx >= 0) siblings.splice(idx, 1); markDirty(true); renderFlow(); } },
  );
  showEditorContextMenu(event, items);
}

function openRequestTester(request, scope) {
  if (!request) {
    showStatus('This result has no request reference.', true);
    return;
  }
  const useSuiteCopy = scope === 'suite' && request.slug;
  const message = {
    type: 'http-forge-open-request',
    mode: useSuiteCopy ? 'suite' : 'original',
    suiteId,
    slug: useSuiteCopy ? request.slug : undefined,
    collectionId: request.collectionId,
    requestId: request.requestId,
    name: request.name,
  };
  if (window.parent !== window) {
    window.parent.postMessage(message, '*');
    return;
  }
  const params = new URLSearchParams();
  if (useSuiteCopy) {
    params.set('suiteId', suiteId);
    params.set('slug', request.slug);
  } else {
    if (request.collectionId) params.set('collectionId', request.collectionId);
    if (request.requestId) params.set('requestId', request.requestId);
  }
  if (![...params.keys()].length) {
    showStatus('This result has no request reference.', true);
    return;
  }
  window.location.href = '/runner.html?' + params.toString();
}

async function resetSuiteRequest(request) {
  if (!request || !request.slug) {
    showStatus('This request is not stored in the suite folder, so it cannot be reset.', true);
    return;
  }
  if (!confirm('Reset to collection version? Your suite customizations will be lost.')) return;
  await api(
    '/api/suites/' + encodeURIComponent(suiteId) +
    '/requests/' + encodeURIComponent(request.slug) + '/reset',
    { method: 'POST' },
  );
  await reloadSuite();
  showStatus('Reset ' + (request.name || request.slug) + ' to the collection version.');
}

function findSuiteRequest(nodes, entry) {
  const requestId = entry.requestId || entry.r;
  for (const node of nodes || []) {
    if (node.type === 'request' && node.request) {
      const request = node.request;
      if (requestId && request.requestId === requestId) return request;
      if (!requestId && entry.name && request.name === entry.name) return request;
    }
    const lists = [];
    for (const key of ['nodes', 'then', 'else', 'default']) {
      if (Array.isArray(node[key])) lists.push(node[key]);
    }
    if (Array.isArray(node.elseif)) {
      for (const branch of node.elseif) if (Array.isArray(branch.nodes)) lists.push(branch.nodes);
    }
    if (Array.isArray(node.cases)) {
      for (const entryCase of node.cases) if (Array.isArray(entryCase.nodes)) lists.push(entryCase.nodes);
    }
    for (const list of lists) {
      const found = findSuiteRequest(list, entry);
      if (found) return found;
    }
  }
  return null;
}

async function resultRequestContext(entry) {
  const requestId = entry.requestId || entry.r;
  let collectionId = entry.collectionId;
  if (!collectionId && entry.collectionName) {
    const workspace = await api('/api/workspace');
    const match = (workspace.collections || []).find((candidate) => candidate.name === entry.collectionName);
    if (match) collectionId = match.id;
  }
  return { collectionId, requestId, name: entry.name || entry.n };
}

async function editResultRequest(entry) {
  const request = findSuiteRequest(suiteData.nodes, entry) || await resultRequestContext(entry);
  openRequestTester(request, 'suite');
}

async function openOriginalResultRequest(entry) {
  const request = findSuiteRequest(suiteData.nodes, entry) || await resultRequestContext(entry);
  openRequestTester(request, 'original');
}

function renderFlow() {
  renderNodes(suiteData.nodes || [], ['nodes'], $('flow-nodes-list'), 0);
}

function loadSuite(data) {
  suitePreviews.clear();
  expandedSuiteNodes.clear();
  nestedSuitePreviews.clear();
  expandedNestedSuiteNodes.clear();
  suiteRefStatus.clear();
  suiteData = data;
  $('suite-name').value = data.name || '';
  $('suite-description').value = data.description || '';
  $('iterations').value = (data.config && data.config.iterations) || 1;
  $('delay').value = (data.config && data.config.delayBetweenRequests) || 0;
  $('stop-on-error').checked = Boolean(data.config && data.config.stopOnError);
  renderFlow();
  markDirty(false);
  void refreshSuiteRefContext();
}

/**
 * Materialize external block children so the flow tree matches the extension,
 * which loads a block's nodes when it is expanded. Content is read fresh from
 * the block file; inline blocks are left untouched.
 */
async function hydrateExternalBlocks(nodes) {
  for (const node of nodes || []) {
    if (!node || typeof node !== 'object') continue;
    if (node.type === 'block' && node.storage === 'external' && node.blockRef) {
      try {
        const file = await readExternalRef('block', node.blockRef);
        const data = JSON.parse(file.content || '{}');
        node.nodes = Array.isArray(data.nodes) ? data.nodes : [];
        await hydrateExternalBlocks(node.nodes);
      } catch (error) {
        // Missing or unreadable block file: keep the node metadata only.
        if (!Array.isArray(node.nodes)) node.nodes = [];
      }
      continue;
    }
    for (const key of ['nodes', 'then', 'else', 'default']) {
      if (Array.isArray(node[key])) await hydrateExternalBlocks(node[key]);
    }
    if (Array.isArray(node.elseif)) {
      for (const branch of node.elseif) {
        if (branch && Array.isArray(branch.nodes)) await hydrateExternalBlocks(branch.nodes);
      }
    }
    if (Array.isArray(node.cases)) {
      for (const entry of node.cases) {
        if (entry && Array.isArray(entry.nodes)) await hydrateExternalBlocks(entry.nodes);
      }
    }
  }
}

async function reloadSuite() {
  if (blockMode) {
    const file = await api(
      '/api/suites/' + encodeURIComponent(suiteId) + '/external/file' +
      '?kind=block&ref=' + encodeURIComponent(blockRef),
    );
    let data = {};
    try { data = JSON.parse(file.content || '{}'); } catch (error) { data = {}; }
    const nodes = Array.isArray(data.nodes) ? data.nodes : [];
    await hydrateExternalBlocks(nodes);
    loadSuite({ id: data.id || 'block', name: data.name || 'Block', nodes: nodes, scripts: {}, config: {} });
    return;
  }
  const data = await api('/api/suites/' + encodeURIComponent(suiteId));
  await hydrateExternalBlocks(data.nodes || []);
  loadSuite(data);
  await loadHistory();
}

`;
