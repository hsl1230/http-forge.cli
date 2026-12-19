export const SUITE_PICKERS_SCRIPT = `
function addNodeTypeCards(grid, onPick) {
  for (const meta of NODE_TYPES) {
    const card = document.createElement('button');
    card.className = 'node-type-card';
    card.dataset.type = meta.type;
    const icon = document.createElement('span');
    icon.className = 'ntc-icon';
    icon.style.color = meta.color;
    icon.textContent = meta.icon;
    const label = document.createElement('span');
    label.className = 'ntc-label';
    label.textContent = meta.label;
    const description = document.createElement('span');
    description.className = 'ntc-desc';
    description.textContent = meta.description;
    card.append(icon, label, description);
    card.addEventListener('click', () => onPick(meta));
    grid.appendChild(card);
  }
}

function showTypePicker() {
  const grid = $('node-type-grid');
  grid.innerHTML = '';
  addNodeTypeCards(grid, (meta) => {
    $('type-modal').hidden = true;
    openNodeEditor(defaultNode(meta.type), null).catch((error) => showStatus(String(error), true));
  });
  $('type-modal').hidden = false;
}

function showBranchTypePicker(targetArray, nodePath) {
  const grid = $('node-type-grid');
  grid.innerHTML = '';
  addNodeTypeCards(grid, (meta) => {
    $('type-modal').hidden = true;
    const node = defaultNode(meta.type);
    targetArray.push(node);
    markDirty(true);
    renderFlow();
    openNodeEditor(node, nodePath.concat([targetArray.length - 1])).catch((error) => showStatus(String(error), true));
  });
}
`;
