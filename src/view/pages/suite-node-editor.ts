export const SUITE_NODE_EDITOR_SCRIPT = `
function defaultNode(type) {
  if (type === 'request') return { type: 'request', request: { collectionId: '', collectionName: '', requestId: '', name: '', method: 'GET', folderPath: '' } };
  if (type === 'script') return { type: 'script', name: 'Script', phase: 'pre', script: '', storage: 'inline' };
  if (type === 'if') return { type: 'if', name: 'If', if: 'true', then: [], else: [] };
  if (type === 'for') return { type: 'for', name: 'For', init: 'let i = 0', loopCondition: 'i < 3', update: 'i++', nodes: [] };
  if (type === 'while') return { type: 'while', name: 'While', while: 'true', nodes: [] };
  if (type === 'switch') return { type: 'switch', name: 'Switch', expression: '', cases: [], default: [] };
  return { type: 'block', name: 'Block', nodes: [], storage: 'inline' };
}

function readonlyField(box, label, value) {
  const row = document.createElement('label');
  row.className = 'setting-row';
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.type = 'text';
  input.value = value === undefined || value === null ? '' : String(value);
  input.readOnly = true;
  row.append(name, input);
  box.appendChild(row);
}

/** Text input with a label and placeholder, matching the extension's nef-field. */
function nodeInput(box, id, label, value, placeholder, type) {
  const row = document.createElement('label');
  row.className = 'setting-row';
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.type = type || 'text';
  input.id = id;
  input.value = value === undefined || value === null ? '' : String(value);
  if (placeholder) input.placeholder = placeholder;
  row.append(name, input);
  box.appendChild(row);
  return input;
}

/** Select with a label; choices may be plain strings or { value, label }. */
function nodeSelect(box, id, label, choices, value) {
  const row = document.createElement('label');
  row.className = 'setting-row';
  const name = document.createElement('span');
  name.textContent = label;
  const select = document.createElement('select');
  select.id = id;
  for (const choice of choices) {
    const option = document.createElement('option');
    const isObject = choice && typeof choice === 'object';
    option.value = isObject ? choice.value : choice;
    option.textContent = isObject ? choice.label : choice;
    select.appendChild(option);
  }
  if (value !== undefined && value !== null) select.value = value;
  row.append(name, select);
  box.appendChild(row);
  return select;
}

function nodeSlug(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+\$/g, '');
}

function stripExternalRef(ref, kind) {
  const text = String(ref || '').replace(/\\\\/g, '/');
  if (kind === 'block') return text.replace(/^blocks\\//, '').replace(/\\.block\\.json\$/, '');
  return text.replace(/^scripts\\//, '').replace(/\\.js\$/, '');
}

function externalRefSet(refs, kind, name) {
  const list = (refs && refs[kind === 'block' ? 'blocks' : 'scripts']) || [];
  const canonical = kind === 'block' ? 'blocks/' + name + '.block.json' : 'scripts/' + name + '.js';
  return list.indexOf(canonical) !== -1;
}

async function loadExternalRefs() {
  try {
    return await api('/api/suites/' + encodeURIComponent(suiteId) + '/external');
  } catch (error) {
    return { blocks: [], scripts: [] };
  }
}

async function readExternalRef(kind, ref) {
  return api(
    '/api/suites/' + encodeURIComponent(suiteId) + '/external/file' +
    '?kind=' + encodeURIComponent(kind) + '&ref=' + encodeURIComponent(ref),
  );
}

/**
 * Set the content of an editor mounted by mountMonacoEditor(), keeping the
 * hidden textarea (used by save) and the Monaco model in sync.
 */
function setMountedEditorValue(container, value) {
  const text = value === undefined || value === null ? '' : String(value);
  if (container && container.__monacoEditor) container.__monacoEditor.setValue(text);
  const textarea = container ? container.querySelector('textarea') : null;
  if (textarea) textarea.value = text;
}

/**
 * Storage + reference row shared by script and block nodes. Mirrors the
 * extension's Storage select plus Ref input, datalist and New/Open action.
 */
function addExternalRefRow(box, options) {
  const kind = options.kind;
  const refs = options.refs;
  const row = document.createElement('label');
  row.className = 'setting-row';
  row.id = 'node-' + kind + '-ref-row';
  row.style.display = options.visible ? '' : 'none';
  const name = document.createElement('span');
  name.textContent = options.label;
  const wrap = document.createElement('span');
  wrap.style.display = 'flex';
  wrap.style.gap = '4px';
  wrap.style.flex = '1';
  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'node-' + kind + '-ref';
  input.value = options.value || '';
  if (options.placeholder) input.placeholder = options.placeholder;
  input.setAttribute('list', 'node-' + kind + '-ref-list');
  input.style.flex = '1';
  const list = document.createElement('datalist');
  list.id = 'node-' + kind + '-ref-list';
  const names = kind === 'block' ? (refs.blocks || []) : (refs.scripts || []);
  for (const entry of names) {
    const option = document.createElement('option');
    option.value = stripExternalRef(entry, kind);
    list.appendChild(option);
  }
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary';
  button.id = 'node-' + kind + '-ref-action';
  button.textContent = options.value && externalRefSet(refs, kind, stripExternalRef(options.value, kind)) ? 'Open' : 'New';
  wrap.append(input, list, button);
  row.append(name, wrap);
  box.appendChild(row);
  return { row: row, input: input, button: button, refs: refs };
}

async function openNodeEditor(node, nodePath) {
  editing = { node, path: nodePath };
  $('node-modal-title').textContent = nodePath ? 'Edit ' + node.type + ' node' : 'Add ' + node.type + ' node';
  const body = $('node-modal-body');
  body.innerHTML = '';

  // Common fields for every node type, matching the extension's form.
  nodeInput(body, 'node-name', 'Label', node.name || '', 'Optional display name');
  nodeInput(body, 'node-condition', 'Guard Condition (skip if false)', node.condition || '', "pm.variables.get('skip') !== 'true'");

  if (node.type === 'request') {
    if (nodePath) {
      const request = node.request || {};
      hint(body, 'Request nodes reference collection requests. Use + Add Node and choose Request in the Flow panel.');
      readonlyField(body, 'Collection', request.collectionName || request.collectionId);
      readonlyField(body, 'Request ID', request.requestId);
      readonlyField(body, 'Name', request.name);
      const openButton = document.createElement('button');
      openButton.className = 'primary';
      openButton.textContent = 'Open Request Tester Editor';
      openButton.addEventListener('click', () => {
        $('node-modal').hidden = true;
        openRequestTester(request, request.slug ? 'suite' : 'original');
      });
      body.appendChild(openButton);
    } else {
      const collections = await api('/api/collections');
      const collectionSelect = document.createElement('select');
      collectionSelect.id = 'node-request-collection';
      for (const collection of collections) {
        const option = document.createElement('option');
        option.value = collection.id; option.textContent = collection.name;
        collectionSelect.appendChild(option);
      }
      const requestRow = document.createElement('label'); requestRow.className = 'setting-row';
      const requestLabel = document.createElement('span'); requestLabel.textContent = 'Collection';
      requestRow.append(requestLabel, collectionSelect);
      body.appendChild(requestRow);

      const searchRow = document.createElement('label'); searchRow.className = 'setting-row';
      const searchLabel = document.createElement('span'); searchLabel.textContent = 'Search';
      const searchInput = document.createElement('input'); searchInput.id = 'node-request-search'; searchInput.type = 'text'; searchInput.placeholder = 'Filter requests...';
      searchRow.append(searchLabel, searchInput);
      body.appendChild(searchRow);

      const requestSelect = document.createElement('select');
      requestSelect.id = 'node-request-id';
      const requestRow2 = document.createElement('label'); requestRow2.className = 'setting-row';
      const requestLabel2 = document.createElement('span'); requestLabel2.textContent = 'Request';
      requestRow2.append(requestLabel2, requestSelect);
      body.appendChild(requestRow2);
      let allRequests = [];
      const renderRequestOptions = (filter) => {
        requestSelect.innerHTML = '';
        const q = (filter || '').toLowerCase();
        for (const request of allRequests) {
          const label = request.method + ' ' + request.name + (request.folderPath ? ' — ' + request.folderPath : '');
          if (q && !label.toLowerCase().includes(q)) continue;
          const option = document.createElement('option');
          option.value = request.id;
          option.textContent = label;
          requestSelect.appendChild(option);
        }
      };
      const loadRequests = async () => {
        allRequests = await api('/api/requests?collectionId=' + encodeURIComponent(collectionSelect.value));
        renderRequestOptions(searchInput.value);
      };
      collectionSelect.addEventListener('change', () => loadRequests().catch((error) => showStatus(String(error), true)));
      searchInput.addEventListener('input', () => renderRequestOptions(searchInput.value));
      await loadRequests();
    }
  } else if (node.type === 'script') {
    const refs = await loadExternalRefs();
    const storage = node.storage === 'external' ? 'external' : 'inline';
    const storageSelect = nodeSelect(
      body,
      'node-script-storage',
      'Storage (inline or external file)',
      [{ value: 'inline', label: 'Inline' }, { value: 'external', label: 'External' }],
      storage,
    );
    const refValue = stripExternalRef(node.scriptRef, 'script');
    const refParts = addExternalRefRow(body, {
      kind: 'script',
      refs: refs,
      label: 'Script Ref (file name, e.g. setup or setup.js)',
      value: refValue,
      placeholder: 'e.g. setup',
      visible: storage === 'external',
    });

    let initial = typeof node.script === 'string'
      ? node.script
      : (Array.isArray(node.script) ? node.script.join('\\n') : '');
    let externalLoaded = false;
    if (storage === 'external' && refValue) {
      try {
        const file = await readExternalRef('script', refValue);
        initial = file && typeof file.content === 'string' ? file.content : '';
        externalLoaded = true;
      } catch (error) {
        initial = '';
      }
    }
    const editorHost = document.createElement('div');
    editorHost.id = 'node-script-editor-host';
    body.appendChild(editorHost);
    mountMonacoEditor(editorHost, 'node-script-source', initial, 'javascript', null);

    nodeSelect(
      body,
      'node-script-phase',
      'Phase',
      [{ value: 'pre', label: 'pre-request' }, { value: 'post', label: 'post-response' }],
      node.phase || 'pre',
    );

    storageSelect.addEventListener('change', () => {
      refParts.row.style.display = storageSelect.value === 'external' ? '' : 'none';
    });
    refParts.button.addEventListener('click', () => {
      const ref = refParts.input.value.trim();
      if (!ref) return;
      const exists = externalRefSet(refParts.refs, 'script', ref);
      if (!exists) {
        // The file is created on save from the inline content.
        refParts.button.textContent = 'Open';
        return;
      }
      readExternalRef('script', ref)
        .then((file) => {
          externalLoaded = true;
          setMountedEditorValue(editorHost, file && typeof file.content === 'string' ? file.content : '');
          refParts.button.textContent = 'Open';
        })
        .catch((error) => showStatus(String(error), true));
    });
    editing.getExternalScriptContent = () => {
      const textarea = $('node-script-source');
      return {
        loaded: externalLoaded,
        value: textarea ? textarea.value : initial,
      };
    };
  } else if (node.type === 'if') {
    nodeInput(body, 'node-if-condition', 'Condition (JS expression → truthy/falsy)', node.if || '', "pm.variables.get('role') === 'admin'");
    hint(body, 'Manage then and else branches in the flow tree.');
  } else if (node.type === 'while') {
    nodeInput(body, 'node-while-condition', 'Loop While (JS expression, continues while truthy)', node.while || '', "pm.variables.get('retry') === 'true'");
    nodeInput(body, 'node-max-iterations', 'Max Iterations', node.maxIterations === undefined ? '100' : node.maxIterations, '', 'number');
    hint(body, 'Add loop body nodes in the flow tree.');
  } else if (node.type === 'for') {
    nodeInput(body, 'node-for-init', 'Init Script (runs once before loop)', node.init || '', "pm.variables.set('i', 0);");
    nodeInput(body, 'node-for-condition', 'Loop Condition', node.loopCondition || node.condition || '', "Number(pm.variables.get('i')) < 5");
    nodeInput(body, 'node-for-update', 'Update (runs after each body)', node.update || '', "pm.variables.set('i', Number(pm.variables.get('i')) + 1);");
    nodeInput(body, 'node-max-iterations', 'Max Iterations', node.maxIterations === undefined ? '100' : node.maxIterations, '', 'number');
    hint(body, 'Add loop body nodes in the flow tree.');
  } else if (node.type === 'switch') {
    nodeInput(body, 'node-switch-expression', 'Switch Expression (JS expression evaluated once)', node.expression || '', "pm.variables.get('status')");
    hint(body, 'Manage cases and the default branch in the flow tree using + Add Case and + Add Default.');
  } else if (node.type === 'block') {
    const refs = await loadExternalRefs();
    const storage = node.storage === 'external' ? 'external' : 'inline';
    const storageSelect = nodeSelect(
      body,
      'node-block-storage',
      'Storage (inline or external file)',
      [{ value: 'inline', label: 'Inline' }, { value: 'external', label: 'External' }],
      storage,
    );
    const refValue = stripExternalRef(node.blockRef, 'block');
    const refParts = addExternalRefRow(body, {
      kind: 'block',
      refs: refs,
      label: 'Block Ref (file path, e.g. blocks/auth-flow.block.json)',
      value: refValue,
      placeholder: 'blocks/my-block.block.json (or just my-block)',
      visible: storage === 'external',
    });

    const nodesLabel = document.createElement('label');
    nodesLabel.className = 'setting-row';
    nodesLabel.id = 'node-block-nodes-row';
    nodesLabel.style.display = storage === 'external' ? '' : 'none';
    nodesLabel.style.alignItems = 'flex-start';
    const nodesName = document.createElement('span');
    nodesName.textContent = 'Block nodes (JSON)';
    const nodesEditor = document.createElement('textarea');
    nodesEditor.id = 'node-block-nodes';
    nodesEditor.style.minHeight = '140px';
    nodesEditor.style.flex = '1';
    nodesEditor.value = JSON.stringify({ nodes: Array.isArray(node.nodes) ? node.nodes : [] }, null, 2);
    nodesLabel.append(nodesName, nodesEditor);
    body.appendChild(nodesLabel);

    let externalLoaded = false;
    if (storage === 'external' && refValue) {
      try {
        const file = await readExternalRef('block', refValue);
        externalLoaded = true;
        nodesEditor.value = file && typeof file.content === 'string'
          ? file.content
          : JSON.stringify({ nodes: [] }, null, 2);
      } catch (error) {
        externalLoaded = true;
      }
    }
    editing.getExternalBlockNodes = () => ({
      loaded: externalLoaded,
      value: nodesEditor.value,
    });

    storageSelect.addEventListener('change', () => {
      const isExternal = storageSelect.value === 'external';
      refParts.row.style.display = isExternal ? '' : 'none';
      nodesLabel.style.display = isExternal ? '' : 'none';
      // The editor is the source of truth once the node is external: it holds
      // the loaded file content, or the inline children being moved out.
      if (isExternal) externalLoaded = true;
    });
    refParts.button.addEventListener('click', () => {
      const ref = refParts.input.value.trim();
      if (!ref) return;
      if (!externalRefSet(refParts.refs, 'block', ref)) {
        refParts.button.textContent = 'Open';
        nodesEditor.value = JSON.stringify({ nodes: [] }, null, 2);
        externalLoaded = true;
        return;
      }
      readExternalRef('block', ref)
        .then((file) => {
          externalLoaded = true;
          nodesEditor.value = file && typeof file.content === 'string'
            ? file.content
            : JSON.stringify({ nodes: [] }, null, 2);
          refParts.button.textContent = 'Open';
        })
        .catch((error) => showStatus(String(error), true));
    });
    hint(body, 'Group node – add children in the flow tree. When External, children are stored in a separate file.');
  } else if (node.type === 'suite') {
    nodeInput(body, 'node-suite-path', 'Suite Path (path to external suite file)', node.suitePath || '', 'e.g. sanity/page-composition/setup.suite.json');
    hint(body, "Executes the referenced suite's nodes inline.");
  } else {
    hint(body, 'Edit this node as JSON. Nested child node arrays can also be edited from the flow tree.');
    const textarea = document.createElement('textarea'); textarea.id = 'node-json-source'; textarea.value = JSON.stringify(node, null, 2);
    body.appendChild(textarea);
  }

  $('node-modal').hidden = false;
}

async function saveNodeEditor() {
  if (!editing) return;
  const node = editing.node;

  // Common fields, assigned for every node type (as the extension does).
  const nameInput = $('node-name');
  const conditionInput = $('node-condition');
  if (nameInput) node.name = nameInput.value.trim() || undefined;
  if (conditionInput) node.condition = conditionInput.value.trim() || undefined;

  if (node.type === 'request') {
    const collectionSelect = $('node-request-collection');
    if (!collectionSelect) {
      // Existing request nodes are edited through the Request Tester, not here.
      markDirty(true);
      $('node-modal').hidden = true;
      renderFlow();
      return;
    }
    const collectionId = collectionSelect.value;
    const requestId = $('node-request-id').value;
    const collections = await api('/api/collections');
    const collection = collections.find((entry) => entry.id === collectionId);
    const requests = await api('/api/requests?collectionId=' + encodeURIComponent(collectionId));
    const request = requests.find((entry) => entry.id === requestId);
    if (!collection || !request) throw new Error('Select a collection and request');
    node.request = {
      collectionId,
      collectionName: collection.name,
      requestId,
      name: request.name,
      method: request.method,
      folderPath: request.folderPath || '',
      slug: requestId,
    };
  } else if (node.type === 'script') {
    const storageSelect = $('node-script-storage');
    const refInput = $('node-script-ref');
    const refValue = refInput ? refInput.value.trim() : '';
    const content = editing.getExternalScriptContent ? editing.getExternalScriptContent() : null;
    if (storageSelect) {
      node.storage = storageSelect.value;
      if (storageSelect.value === 'external') {
        node.scriptRef = refValue || nodeSlug(node.name || 'script');
        if (content) node.script = content.value;
      } else {
        // Keep scriptRef so the core can move the file content back on save.
        if (content) node.script = content.value;
      }
    } else if (content) {
      node.script = content.value;
    }
    node.phase = $('node-script-phase') ? $('node-script-phase').value : (node.phase || 'pre');
  } else if (node.type === 'if') {
    node.if = $('node-if-condition').value.trim() || '';
  } else if (node.type === 'while') {
    node.while = $('node-while-condition').value.trim() || 'false';
    node.maxIterations = parseInt($('node-max-iterations').value, 10) || 100;
  } else if (node.type === 'for') {
    node.init = $('node-for-init').value.trim() || undefined;
    // loopCondition is the dedicated field; never overwrite the guard condition.
    node.loopCondition = $('node-for-condition').value.trim() || 'true';
    node.update = $('node-for-update').value.trim() || undefined;
    node.maxIterations = parseInt($('node-max-iterations').value, 10) || 100;
  } else if (node.type === 'switch') {
    node.expression = $('node-switch-expression').value.trim() || '';
  } else if (node.type === 'block') {
    const storageSelect = $('node-block-storage');
    if (storageSelect) {
      node.storage = storageSelect.value;
      if (storageSelect.value === 'external') {
        const refInput = $('node-block-ref');
        const refValue = refInput ? refInput.value.trim() : '';
        node.blockRef = refValue || nodeSlug(node.name || 'block');
        const external = editing.getExternalBlockNodes ? editing.getExternalBlockNodes() : null;
        if (external && external.loaded) {
          const text = (external.value || '').trim();
          if (text) {
            let parsed;
            try {
              parsed = JSON.parse(text);
            } catch (error) {
              throw new Error('Block nodes must be valid JSON');
            }
            node.nodes = Array.isArray(parsed)
              ? parsed
              : (Array.isArray(parsed && parsed.nodes) ? parsed.nodes : []);
          }
        }
      }
    }
  } else if (node.type === 'suite') {
    node.suitePath = $('node-suite-path').value.trim() || '';
  } else {
    const parsed = JSON.parse($('node-json-source').value);
    Object.keys(node).forEach((key) => delete node[key]);
    Object.assign(node, parsed);
  }
  if (!editing.path) {
    suiteData.nodes = suiteData.nodes || [];
    suiteData.nodes.push(node);
  }
  markDirty(true);
  $('node-modal').hidden = true;
  renderFlow();
}

`;
