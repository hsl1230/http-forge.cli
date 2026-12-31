import { EXTENSION_THEME_STYLES } from '../styles/extension-theme';
import { escapeHtml, safeJsonForScript } from '../common/html-utils';
import { RUNNER_CORE_SCRIPT } from '../scripts/runner-core';
import { RUNNER_PARAMS_SCRIPT } from '../scripts/runner-params';
import { RUNNER_HISTORY_SCRIPT } from '../scripts/runner-history';
import { RUNNER_AUTH_SCRIPT } from '../scripts/runner-auth';
import { RUNNER_CRUD_SCRIPT } from '../scripts/runner-crud';
import { RUNNER_EDITORS_SCRIPT } from '../scripts/runner-editors';
import { RUNNER_LIVE_SCRIPT } from '../scripts/runner-live';
import { RUNNER_MODALS_SCRIPT } from '../scripts/runner-modals';
import { RUNNER_RUNS_SCRIPT } from '../scripts/runner-runs';
import { RUNNER_INIT_SCRIPT } from '../scripts/runner-init';
import { RUNNER_MCP_SCRIPT } from '../scripts/runner-mcp';
import { COMPLETION_SCRIPT } from '../common/completion';
import { RUNNER_CONTEXT_MENUS_SCRIPT } from '../scripts/runner-context-menus';
import { RUNNER_IMPORT_EXPORT_SCRIPT } from '../scripts/runner-import-export';
import { RUNNER_TREE_SCRIPT } from '../scripts/runner-tree';
import { RUNNER_STYLES } from '../styles/runner-styles';
import { brandSvg, codicon } from '../common/icons';
import type { ViewerWorkspace } from '../common/types';

export function renderRunnerPage(collectionName: string, workspace: ViewerWorkspace): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Runner — ${escapeHtml(collectionName)}</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <style>${RUNNER_STYLES}${EXTENSION_THEME_STYLES}</style>
</head>
<body>
  <header>
    <div><span class="brand">${brandSvg(22, 'runner-brand')} HTTP Forge</span></div>
    <label class="env">Environment <select id="environment"></select></label>
    <a href="/">Documentation</a>
  </header>
  <main class="layout" id="layout">
    <aside id="sidebar">
      <input id="search" placeholder="Filter workspace…" aria-label="Filter workspace">
      <div class="tree-section">
        <div class="tree-header">
          <span>${codicon('folder-library')} Collections</span>
          <div class="tree-actions">
            <button id="import-collection" title="Import collection">${codicon('cloud-download')}</button>
            <button id="new-collection" title="New collection">${codicon('folder-library')}</button>
            <button id="run-collection" title="Run selected collection">${codicon('run-all')}</button>
            <button id="refresh-collections" title="Refresh collections">${codicon('refresh')}</button>
          </div>
        </div>
        <ul id="collection-tree" class="tree"></ul>
        <div class="tree-actions-bar">
          <button id="new-folder">${codicon('new-folder')} Folder</button>
          <button id="new-request">${codicon('add')} Request</button>
          <button id="rename-item">${codicon('edit')} Rename</button>
          <button id="delete-item">${codicon('trash')} Delete</button>
        </div>
      </div>
      <div class="tree-section">
        <div class="tree-header">
          <span>${codicon('beaker')} Test Suites</span>
          <div class="tree-actions">
            <button id="new-suite" title="New suite">${codicon('add')}</button>
            <button id="new-suite-folder" title="New suite folder">${codicon('new-folder')}</button>
            <button id="run-suite" title="Run selected suite(s)">${codicon('run-all')}</button>
            <button id="refresh-suites" title="Refresh suites">${codicon('refresh')}</button>
          </div>
        </div>
        <ul id="suite-tree" class="tree"></ul>
        <div class="tree-actions-bar">
          <button id="rename-suite">${codicon('edit')} Rename</button>
          <button id="delete-suite">${codicon('trash')} Delete</button>
        </div>
      </div>
      <div class="tree-section">
        <div class="tree-header">
          <span>${codicon('server-environment')} Environments</span>
          <div class="tree-actions">
            <button id="new-environment" title="New environment">${codicon('add')}</button>
            <button id="refresh-environments" title="Refresh environments">${codicon('refresh')}</button>
          </div>
        </div>
        <ul id="environment-tree" class="tree"></ul>
        <div class="tree-actions-bar">
          <button id="delete-environment">${codicon('trash')} Delete</button>
        </div>
      </div>
      <ul id="request-list" hidden></ul>
    </aside>

    <div class="resize-handle resize-v" id="resize-v" title="Resize sidebar"></div>

    <section class="right-stack">
      <section class="editor-area">
        <div class="editor-tabs" id="editor-tabs"></div>
        <div class="editor-content" id="editor-content">
          <div id="welcome-pane" class="welcome-pane">
            <div class="welcome-logo">${brandSvg(56, 'welcome-brand')}</div>
            <h1>HTTP Forge Runner</h1>
            <p>Welcome to the HTTP Forge runner. Select a request or suite from the workspace tree to open it in the editor. Run collections, folders, suites, or individual requests, and review responses, assertions, scripts, and history here.</p>
            <ul>
              <li><strong>Collections</strong> — browse requests, folders, and environments from the left rail.</li>
              <li><strong>Test Suites</strong> — open or run generated and hand-written suites.</li>
              <li><strong>Requests</strong> — edit method, URL, params, headers, body, scripts, and settings, then Send.</li>
              <li><strong>Console</strong> — inspect HTTP Forge run logs and per-request results.</li>
            </ul>
          </div>
          <div id="request-pane" class="request-pane" hidden>
            <div class="tester-content">
              <div class="history-sidebar" id="history-sidebar">
                <div class="sidebar-header">
                  <span>History (<span id="history-env">dev</span>)</span>
                  <button id="collapse-sidebar-btn" class="icon-btn" title="Collapse">◀</button>
                </div>
                <div class="history-list" id="history-list">
                  <div class="history-empty">No history yet</div>
                </div>
                <div class="sidebar-resize-handle" id="sidebar-resize-handle"></div>
              </div>
              <div class="sidebar-toggle hidden" id="sidebar-toggle">
                <button id="expand-sidebar-btn" class="icon-btn" title="Expand History">▶</button>
              </div>
              <div class="request-main" id="request-main">
            <div class="request-line" id="request-line">
              <select id="request-type-select" class="request-type-select" aria-label="Request type" title="Request type">
                <option value="http">HTTP</option>
                <option value="websocket">WebSocket</option>
                <option value="socketio">Socket.IO</option>
              </select>
              <select id="method-editor" aria-label="HTTP method"></select>
              <input id="url-editor" class="url-input" aria-label="Request URL">
              <button id="run" class="primary">Send</button>
              <button id="save" class="secondary">Save</button>
              <button id="reset" class="secondary">Reset</button>
            </div>
            <div id="request-meta" class="muted"></div>
            <div id="save-status" class="save-status" hidden>
              <span id="save-status-text"></span>
              <button type="button" id="save-status-close" class="secondary" title="Close save status">×</button>
            </div>
            <div class="tabs" id="request-tabs">
              <button data-tab="params">Params</button>
              <button data-tab="auth">Authorization</button>
              <button data-tab="headers">Headers</button>
              <button data-tab="body">Body</button>
              <button data-tab="scripts">Scripts</button>
              <button data-tab="messages" hidden>Messages</button>
              <button data-tab="settings">Settings</button>
              <button data-tab="body-schema">Body Schema</button>
              <button data-tab="response-schema">Response Schema</button>
            </div>
            <div id="editor"></div>
            <div class="resize-handle resize-h" id="resize-response" title="Resize response"></div>
            <div class="response" id="response-section">
              <div id="response-summary" class="summary muted">No response yet.</div>
              <div class="tabs" id="response-tabs">
                <button data-tab="body">Body</button>
                <button data-tab="frames" hidden>Frames</button>
                <button data-tab="headers">Headers</button>
                <button data-tab="cookies">Cookies</button>
                <button data-tab="sent-request">Sent Request</button>
                <button data-tab="tests">Tests</button>
                <button data-tab="raw">Raw</button>
              </div>
              <div id="response-content"></div>
            </div>
            <div id="request-loading-overlay" class="loading-overlay hidden" role="status" aria-live="polite">
              <div class="spinner" aria-hidden="true"></div>
              <span>Sending request...</span>
            </div>
            </div>
            </div>
          </div>
          <div id="editor-frames" class="editor-frames" hidden></div>
        </div>
      </section>

      <div class="resize-handle resize-h" id="resize-h" title="Resize console"></div>

      <section class="console-area" id="console-area">
        <div class="console-header">
          <span title="HTTP Forge output channel">${codicon('output')} HTTP Forge Console</span>
          <span class="console-actions">
            <label class="console-level-label" for="console-level">Level</label>
            <select id="console-level" class="console-level" title="Log level">
              <option value="debug">Debug</option>
              <option value="info">Info</option>
              <option value="warn">Warning</option>
              <option value="error">Error</option>
              <option value="off">Off</option>
            </select>
            <button id="clear-console" class="secondary">${codicon('clear-all')} Clear</button>
          </span>
        </div>
        <pre id="console-output" class="console-output"></pre>
      </section>
    </section>
  </main>
  <div class="status-bar" id="status-bar">
    <button id="mcp-toggle" class="status-bar-item" type="button" title="HTTP Forge MCP Server — click to toggle" aria-label="Toggle HTTP Forge MCP Server" aria-pressed="false">
      ${codicon('radio-tower', { size: 14, className: 'status-bar-icon' })}
      <span id="mcp-toggle-label">MCP ○</span>
    </button>
  </div>
  <div id="context-menu" class="context-menu" hidden></div>
  <div id="completion-popup" class="completion-popup" hidden></div>
  <div id="import-collection-modal" class="modal-backdrop" hidden>
    <div class="modal-card">
      <h3>Import collection</h3>
      <label for="import-collection-file">File (Postman, OpenAPI, HTTP Forge JSON, or HAR)</label>
      <input id="import-collection-file" type="file" accept=".json,.har,.yaml,.yml,.txt">
      <label for="import-collection-type">Format</label>
      <select id="import-collection-type">
        <option value="auto">Auto-detect</option>
        <option value="postman">Postman / HTTP Forge JSON</option>
        <option value="openapi">OpenAPI (JSON or YAML)</option>
        <option value="har">HAR archive</option>
        <option value="curl">cURL command</option>
      </select>
      <label for="import-collection-name">Name (optional)</label>
      <input id="import-collection-name" type="text" placeholder="Use the name from the file">
      <div class="panel-actions">
        <button id="import-collection-submit" class="primary" disabled>Import</button>
        <button id="import-collection-cancel" class="secondary">Cancel</button>
      </div>
      <div id="import-collection-status" class="muted"></div>
    </div>
  </div>
  <script>window.__FORGE_VIEWER__ = ${safeJsonForScript(workspace)};</script>
  <script>${RUNNER_CORE_SCRIPT}${RUNNER_PARAMS_SCRIPT}${RUNNER_HISTORY_SCRIPT}${RUNNER_AUTH_SCRIPT}${RUNNER_CRUD_SCRIPT}${RUNNER_EDITORS_SCRIPT}${RUNNER_LIVE_SCRIPT}${RUNNER_MODALS_SCRIPT}${RUNNER_RUNS_SCRIPT}${RUNNER_TREE_SCRIPT}${COMPLETION_SCRIPT}${RUNNER_IMPORT_EXPORT_SCRIPT}${RUNNER_CONTEXT_MENUS_SCRIPT}${RUNNER_MCP_SCRIPT}${RUNNER_INIT_SCRIPT}
init().catch((error) => { console.error(error); document.body.innerHTML = '<pre style="padding:1rem;color:#b91c1c">' + esc(String(error && error.stack ? error.stack : error)) + '</pre>'; });</script>
</body>
</html>`;
}

export function withViewerChrome(html: string): string {
  const style = `<style>
.hf-viewer-nav{display:flex;gap:1rem;align-items:center;justify-content:space-between;padding:.55rem 1.2rem;background:#111827;color:#f9fafb;font:14px system-ui,sans-serif;position:sticky;top:0;z-index:10}
.hf-viewer-nav a{color:#93c5fd;text-decoration:none;font-weight:600}
.hf-viewer-nav a:hover{text-decoration:underline}
.hf-viewer-nav .hf-viewer-links{display:flex;gap:1rem;align-items:center}
</style>`;
  const nav = `<div class="hf-viewer-nav">
  <span><strong>${brandSvg(18, 'viewer-brand')} HTTP Forge Viewer</strong></span>
  <span class="hf-viewer-links">
    <a href="/runner.html">Open Request Workbench →</a>
    <a href="/">Documentation</a>
  </span>
</div>`;
  let output = html.replace('</head>', `<link rel="icon" type="image/svg+xml" href="/favicon.svg">${style}</head>`);
  output = output.replace(/<body([^>]*)>/i, `<body$1>${nav}`);
  return output;
}
