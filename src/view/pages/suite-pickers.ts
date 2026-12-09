export const SUITE_PICKERS_SCRIPT = `
function showTypePicker() {
  const grid = $('node-type-grid');
  grid.innerHTML = '';
  for (const type of NODE_TYPES) {
    const button = document.createElement('button');
    button.className = 'secondary';
    button.textContent = type;
    button.addEventListener('click', () => {
      $('type-modal').hidden = true;
      openNodeEditor(defaultNode(type), null).catch((error) => showStatus(String(error), true));
    });
    grid.appendChild(button);
  }
  $('type-modal').hidden = false;
}

function showBranchTypePicker(targetArray, nodePath) {
  const grid = $('node-type-grid');
  grid.innerHTML = '';
  for (const type of NODE_TYPES) {
    const button = document.createElement('button');
    button.className = 'secondary';
    button.textContent = type;
    button.addEventListener('click', () => {
      $('type-modal').hidden = true;
      const node = defaultNode(type);
      targetArray.push(node);
      markDirty(true);
      renderFlow();
      openNodeEditor(node, nodePath.concat([targetArray.length - 1])).catch((error) => showStatus(String(error), true));
    });
    grid.appendChild(button);
  }
}
`;
