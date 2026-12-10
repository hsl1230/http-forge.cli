export const SUITE_NODE_EDITOR_SCRIPT = `
function defaultNode(type) {
  if (type === 'request') return { type: 'request', request: { collectionId: '', collectionName: '', requestId: '', name: '', method: 'GET', folderPath: '' } };
  if (type === 'script') return { type: 'script', name: 'Script', phase: 'pre', script: '', storage: 'inline' };
  if (type === 'if') return { type: 'if', name: 'If', if: 'true', then: [], else: [] };
  if (type === 'for') return { type: 'for', name: 'For', init: 'let i = 0', loopCondition: 'i < 3', update: 'i++', nodes: [] };
  if (type === 'while') return { type: 'while', name: 'While', while: 'true', nodes: [] };
  if (type === 'switch') return { type: 'switch', name: 'Switch', expression: '', cases: [], default: [] };
  if (type === 'suite') return { type: 'suite', name: 'Suite', suiteRef: '' };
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

/** Same normalization as the extension's _normalizeBlockRef. */
function normalizeBlockRefClient(ref) {
  if (!ref) return '';
  const raw = String(ref).trim().replace(/\\\\/g, '/').replace(/^\\.\\//, '');
  const name = raw.startsWith('blocks/') ? raw.slice('blocks/'.length) : raw;
  return 'blocks/' + name.replace(/\\.block\\.json\$/, '') + '.block.json';
}

/** Same normalization as the extension's _normalizeScriptRef. */
function normalizeScriptRefClient(ref) {
  if (!ref) return '';
  const name = String(ref).trim().replace(/\\\\/g, '/').replace(/^\\.\\//, '')
    .replace(/^scripts\\//, '').replace(/\\.js\$/, '');
  return name ? 'scripts/' + name + '.js' : '';
}

/** Datalist label for a script ref (the extension strips scripts/ and .js). */
function scriptRefLabel(ref) {
  return String(ref || '').replace(/^scripts\\//, '').replace(/\\.js\$/, '');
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

/** Create an external block/script file (the extension's New action). */
async function createExternalRef(kind, ref) {
  return api('/api/suites/' + encodeURIComponent(suiteId) + '/external', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: kind, ref: ref }),
  });
}

/**
 * Storage + reference row shared by script and block nodes. Mirrors the
 * extension's Storage select plus Ref input, datalist and New/Open action.
 */
function addExternalRefRow(box, options) {
  const kind = options.kind;
  const canonicalRefs = (options.canonicalRefs || []).slice();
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
  for (const entry of options.datalistValues || []) {
    const option = document.createElement('option');
    option.value = entry;
    list.appendChild(option);
  }
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary';
  button.id = 'node-' + kind + '-ref-action';
  button.textContent = 'New';
  wrap.append(input, list, button);
  row.append(name, wrap);
  box.appendChild(row);

  const normalize = kind === 'block' ? normalizeBlockRefClient : normalizeScriptRefClient;
  const syncButton = () => {
    const normalized = normalize(input.value.trim());
    button.textContent = normalized && canonicalRefs.indexOf(normalized) !== -1 ? 'Open' : 'New';
  };
  syncButton();
  input.addEventListener('input', syncButton);

  return {
    row: row,
    input: input,
    button: button,
    /** Record a file the server just created so the button flips to Open. */
    markCreated: (canonical) => {
      if (canonicalRefs.indexOf(canonical) === -1) canonicalRefs.push(canonical);
      const datalistValue = kind === 'block' ? canonical : scriptRefLabel(canonical);
      const exists = Array.from(list.options).some((option) => option.value === datalistValue);
      if (!exists) {
        const option = document.createElement('option');
        option.value = datalistValue;
        list.appendChild(option);
      }
      syncButton();
    },
    exists: (canonical) => canonicalRefs.indexOf(canonical) !== -1,
  };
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
    const canonicalScripts = (refs.scripts || []).slice();
    const storage = node.storage === 'external' ? 'external' : 'inline';
    const storageSelect = nodeSelect(
      body,
      'node-script-storage',
      'Storage (inline or external file)',
      [{ value: 'inline', label: 'Inline' }, { value: 'external', label: 'External' }],
      storage,
    );
    const refParts = addExternalRefRow(body, {
      kind: 'script',
      canonicalRefs: canonicalScripts,
      datalistValues: canonicalScripts.map(scriptRefLabel),
      label: 'Script Ref (file name, e.g. setup or setup.js)',
      value: node.scriptRef || '',
      placeholder: 'e.g. setup',
      visible: storage === 'external',
    });

    const editorHost = document.createElement('div');
    editorHost.id = 'node-script-editor-host';
    body.appendChild(editorHost);

    let editorMounted = false;
    const mountEditor = (value) => {
      if (editorMounted) {
        setMountedEditorValue(editorHost, value);
        return;
      }
      mountMonacoEditor(editorHost, 'node-script-source', value, 'javascript', null);
      editorMounted = true;
    };
    const syncScriptMode = () => {
      const isExternal = storageSelect.value === 'external';
      refParts.row.style.display = isExternal ? '' : 'none';
      editorHost.style.display = isExternal ? 'none' : '';
    };

    if (storage === 'inline') {
      const initial = typeof node.script === 'string'
        ? node.script
        : (Array.isArray(node.script) ? node.script.join('\\n') : '');
      mountEditor(initial);
    }
    syncScriptMode();

    // Only inline content is moved out when switching to external, matching
    // the extension (which never rewrites the file for an external node).
    let movedFromInline = false;
    let movedContent = '';
    storageSelect.addEventListener('change', () => {
      if (storageSelect.value === 'external') {
        if (editorMounted) {
          movedContent = $('node-script-source').value;
          movedFromInline = true;
        }
      } else {
        movedFromInline = false;
        if (!editorMounted) mountEditor('');
        const ref = refParts.input.value.trim();
        if (ref && refParts.exists(normalizeScriptRefClient(ref))) {
          readExternalRef('script', ref)
            .then((file) => setMountedEditorValue(editorHost, file && typeof file.content === 'string' ? file.content : ''))
            .catch((error) => showStatus(String(error), true));
        }
      }
      syncScriptMode();
    });
    editing.getMovedScript = () => (movedFromInline ? movedContent : undefined);

    nodeSelect(
      body,
      'node-script-phase',
      'Phase',
      [{ value: 'pre', label: 'pre-request' }, { value: 'post', label: 'post-response' }],
      node.phase || 'pre',
    );

    refParts.button.addEventListener('click', () => {
      const ref = refParts.input.value.trim();
      if (!ref) return;
      const canonical = normalizeScriptRefClient(ref);
      if (!refParts.exists(canonical)) {
        createExternalRef('script', ref)
          .then((result) => { refParts.markCreated(result && result.ref ? result.ref : canonical); })
          .catch((error) => showStatus(String(error), true));
        return;
      }
      window.open(
        '/suite-script.html?suite=' + encodeURIComponent(suiteId) + '&ref=' + encodeURIComponent(ref),
        '_blank',
      );
    });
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
    const canonicalBlocks = (refs.blocks || []).slice();
    const storage = node.storage === 'external' ? 'external' : 'inline';
    const storageSelect = nodeSelect(
      body,
      'node-block-storage',
      'Storage (inline or external file)',
      [{ value: 'inline', label: 'Inline' }, { value: 'external', label: 'External' }],
      storage,
    );
    const refParts = addExternalRefRow(body, {
      kind: 'block',
      canonicalRefs: canonicalBlocks,
      // The extension lists the canonical refs verbatim for blocks.
      datalistValues: canonicalBlocks,
      label: 'Block Ref (file path, e.g. blocks/auth-flow.block.json)',
      value: node.blockRef || '',
      placeholder: 'blocks/my-block.block.json (or just my-block)',
      visible: storage === 'external',
    });

    storageSelect.addEventListener('change', () => {
      refParts.row.style.display = storageSelect.value === 'external' ? '' : 'none';
    });

    refParts.button.addEventListener('click', () => {
      const ref = refParts.input.value.trim();
      if (!ref) return;
      const canonical = normalizeBlockRefClient(ref);
      if (!refParts.exists(canonical)) {
        createExternalRef('block', ref)
          .then((result) => { refParts.markCreated(result && result.ref ? result.ref : canonical); })
          .catch((error) => showStatus(String(error), true));
        return;
      }
      // Open the block in its own flow-tree panel, like the extension.
      window.open(
        '/suite.html?block=' + encodeURIComponent(suiteId) + '&ref=' + encodeURIComponent(ref),
        '_blank',
      );
    });

    hint(body, 'Group node – add children in the flow tree. When External, children are stored in a separate file.');
  } else if (node.type === 'suite') {
    const refInput = nodeInput(body, 'node-suite-ref', 'Suite Ref (path relative to the suites root, without extension)', node.suiteRef || '', 'e.g. sanity/page-composition/sanity-pc-menu');
    const refList = document.createElement('datalist');
    refList.id = 'node-suite-ref-list';
    for (const entry of availableSuiteRefs) {
      const option = document.createElement('option');
      option.value = entry.ref;
      if (entry.name) option.label = entry.name;
      refList.appendChild(option);
    }
    body.appendChild(refList);
    refInput.setAttribute('list', 'node-suite-ref-list');

    const statusLine = document.createElement('p');
    statusLine.className = 'muted';
    statusLine.id = 'node-suite-ref-status';
    statusLine.textContent = 'Resolving…';
    body.appendChild(statusLine);

    const openButton = document.createElement('button');
    openButton.type = 'button';
    openButton.className = 'secondary';
    openButton.id = 'node-suite-ref-open';
    openButton.textContent = 'Open Referenced Suite';
    openButton.disabled = true;
    openButton.addEventListener('click', () => openReferencedSuiteByRef(refInput.value));
    body.appendChild(openButton);

    hint(body, "Runs inline with this suite's config; the referenced suite's iterations, delay and stopOnError are ignored.");

    let validateTimer = null;
    const applyStatus = (ref, result) => {
      if (refInput.value.trim() !== ref) return;
      if (result && result.valid) {
        statusLine.textContent = '\u2713 ' + (result.name || result.ref || ref);
        openButton.disabled = false;
      } else {
        statusLine.textContent = '\u26A0 ' + ((result && result.error) || 'Suite not found');
        openButton.disabled = true;
      }
    };
    const validate = () => {
      const ref = refInput.value.trim();
      if (!ref) {
        statusLine.textContent = 'No Suite Ref set.';
        openButton.disabled = true;
        return;
      }
      const cached = suiteRefStatus.get(ref);
      if (cached) applyStatus(ref, cached);
      api('/api/suites/' + encodeURIComponent(suiteId) + '/references/validate?ref=' + encodeURIComponent(ref))
        .then((result) => {
          suiteRefStatus.set(ref, result);
          applyStatus(ref, result);
        })
        .catch((error) => {
          statusLine.textContent = '\u26A0 ' + String(error && error.message ? error.message : error);
          openButton.disabled = true;
        });
    };
    refInput.addEventListener('input', () => {
      clearTimeout(validateTimer);
      validateTimer = setTimeout(validate, 300);
    });
    validate();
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
    if (storageSelect) {
      node.storage = storageSelect.value;
      if (storageSelect.value === 'external') {
        node.scriptRef = refValue || nodeSlug(node.name || 'script');
        // Only write the file when inline content was moved out in this edit.
        const moved = editing.getMovedScript ? editing.getMovedScript() : undefined;
        if (moved !== undefined) node.script = moved;
      } else {
        node.script = ($('node-script-source') || {}).value || '';
      }
    } else {
      node.script = ($('node-script-source') || {}).value || '';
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
      }
    }
  } else if (node.type === 'suite') {
    node.suiteRef = $('node-suite-ref').value.trim() || '';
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
  if (typeof refreshSuiteRefContext === 'function') void refreshSuiteRefContext();
}

`;
