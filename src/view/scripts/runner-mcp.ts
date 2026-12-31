export const RUNNER_MCP_SCRIPT = `
const mcpStatusState = { running: false, port: null, busy: false };

function renderMcpStatusBar() {
  const button = $('mcp-toggle');
  if (!button) return;
  const label = $('mcp-toggle-label');
  if (label) {
    label.textContent = mcpStatusState.running
      ? 'MCP ● ' + mcpStatusState.port
      : 'MCP ○';
  }
  button.classList.toggle('running', mcpStatusState.running);
  button.disabled = mcpStatusState.busy;
  button.setAttribute('aria-pressed', mcpStatusState.running ? 'true' : 'false');
}

async function refreshMcpStatus() {
  try {
    const status = await api('/api/mcp/status');
    mcpStatusState.running = Boolean(status.running);
    mcpStatusState.port = status.port || null;
  } catch (error) {
    mcpStatusState.running = false;
    mcpStatusState.port = null;
  }
  renderMcpStatusBar();
}

async function toggleMcpServer() {
  if (mcpStatusState.busy) return;
  const wasRunning = mcpStatusState.running;
  mcpStatusState.busy = true;
  renderMcpStatusBar();
  try {
    const status = await api('/api/mcp/' + (wasRunning ? 'stop' : 'start'), { method: 'POST' });
    mcpStatusState.running = Boolean(status.running);
    mcpStatusState.port = status.port || null;
    setRunOutput(
      mcpStatusState.running
        ? 'HTTP Forge MCP Server started on port ' + mcpStatusState.port
        : 'HTTP Forge MCP Server stopped',
      'info',
    );
  } catch (error) {
    setRunOutput(
      'HTTP Forge MCP Server: ' + (error && error.message ? error.message : String(error)),
      'error',
    );
  } finally {
    mcpStatusState.busy = false;
    renderMcpStatusBar();
  }
}

function initMcpStatusBar() {
  const button = $('mcp-toggle');
  if (!button) return;
  button.addEventListener('click', () => { toggleMcpServer().catch(() => {}); });
  refreshMcpStatus().catch(() => {});
}
`;
