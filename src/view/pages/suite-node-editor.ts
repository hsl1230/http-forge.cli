export const SUITE_NODE_EDITOR_SCRIPT = `
function defaultNode(type) {
  if (type === 'request') return { type: 'request', request: { collectionId: '', collectionName: '', requestId: '', name: '', method: 'GET', folderPath: '' } };
  if (type === 'script') return { type: 'script', name: 'Script', phase: 'pre', script: '' };
  if (type === 'if') return { type: 'if', name: 'If', if: 'true', then: [], else: [] };
  if (type === 'for') return { type: 'for', name: 'For', init: 'let i = 0', loopCondition: 'i < 3', update: 'i++', nodes: [] };
  if (type === 'while') return { type: 'while', name: 'While', while: 'true', nodes: [] };
  if (type === 'switch') return { type: 'switch', name: 'Switch', expression: '', cases: [], default: [] };
  return { type: 'block', name: 'Block', nodes: [] };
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

async function openNodeEditor(node, nodePath) {
  editing = { node, path: nodePath };
  $('node-modal-title').textContent = nodePath ? 'Edit ' + node.type + ' node' : 'Add ' + node.type + ' node';
  const body = $('node-modal-body');
  body.innerHTML = '';

  if (node.type === 'request') {
    if (nodePath) {
      const request = node.request || {};
      hint(body, 'Request nodes reference collection requests. Open the request tester to edit the suite copy.');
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
    const phaseRow = document.createElement('label'); phaseRow.className = 'setting-row';
    const phaseLabel = document.createElement('span'); phaseLabel.textContent = 'Phase';
    const phase = document.createElement('select'); phase.id = 'node-script-phase';
    for (const value of ['pre', 'post']) { const option = document.createElement('option'); option.value = value; option.textContent = value; phase.appendChild(option); }
    phase.value = node.phase || 'pre';
    phaseRow.append(phaseLabel, phase); body.appendChild(phaseRow);
    const scriptEditor = mountMonacoEditor(body, 'node-script-source', node.script || '', 'javascript', null);
  } else if (node.type === 'if') {
    fieldInput(body, 'node-if-name', 'Name', node.name || '');
    fieldInput(body, 'node-if-condition', 'Condition', node.if || '');
    hint(body, 'Then/else branches are added and edited from the flow tree.');
  } else if (node.type === 'while') {
    fieldInput(body, 'node-while-name', 'Name', node.name || '');
    fieldInput(body, 'node-while-condition', 'Condition', node.while || '');
    hint(body, 'Loop body nodes are edited from the flow tree.');
  } else if (node.type === 'for') {
    fieldInput(body, 'node-for-name', 'Name', node.name || '');
    fieldInput(body, 'node-for-init', 'Init', node.init || '');
    fieldInput(body, 'node-for-condition', 'Loop condition', node.loopCondition || '');
    fieldInput(body, 'node-for-update', 'Update', node.update || '');
    hint(body, 'Loop body nodes are edited from the flow tree.');
  } else if (node.type === 'switch') {
    fieldInput(body, 'node-switch-name', 'Name', node.name || '');
    fieldInput(body, 'node-switch-expression', 'Expression', node.expression || '');
    hint(body, 'Cases and the default branch are added and edited from the flow tree.');
  } else if (node.type === 'block') {
    fieldInput(body, 'node-block-name', 'Name', node.name || '');
    hint(body, 'Block child nodes are edited from the flow tree.');
  } else if (node.type === 'suite') {
    fieldInput(body, 'node-suite-name', 'Name', node.name || '');
    fieldInput(body, 'node-suite-path', 'Suite path', node.suitePath || '');
    hint(body, 'Path to an external suite file, relative to the suites directory or absolute.');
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
  if (node.type === 'request') {
    const collectionSelect = $('node-request-collection');
    if (!collectionSelect) {
      // Existing request nodes are edited through the Request Tester, not here.
      $('node-modal').hidden = true;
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
    node.phase = $('node-script-phase').value;
    node.script = $('node-script-source').value;
  } else if (node.type === 'if') {
    node.name = $('node-if-name').value;
    node.if = $('node-if-condition').value;
  } else if (node.type === 'while') {
    node.name = $('node-while-name').value;
    node.while = $('node-while-condition').value;
  } else if (node.type === 'for') {
    node.name = $('node-for-name').value;
    node.init = $('node-for-init').value;
    node.loopCondition = $('node-for-condition').value;
    node.update = $('node-for-update').value;
  } else if (node.type === 'switch') {
    node.name = $('node-switch-name').value;
    node.expression = $('node-switch-expression').value;
  } else if (node.type === 'block') {
    node.name = $('node-block-name').value;
  } else if (node.type === 'suite') {
    node.name = $('node-suite-name').value;
    node.suitePath = $('node-suite-path').value;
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
