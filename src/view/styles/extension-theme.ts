/**
 * VS Code / extension visual theme for the browser workbench.
 *
 * Structural/visual parity only: the browser has no VS Code CSS variables, so
 * this module provides the same palette and component styling with fallbacks.
 * It is appended after the layout styles so it wins without rewriting markup.
 */

export const EXTENSION_THEME_STYLES = `
:root{
  color-scheme:dark;
  --success-color:#4caf50;
  --error-color:#f44336;
  --warning-color:#ff9800;
  --info-color:#2196f3;
  /* VS Code chart theme colors (dark defaults) used by tree icons. */
  --chart-blue:#3794ff;
  --chart-green:#89d185;
  --chart-yellow:#cca700;
  --chart-orange:#d18616;
  --chart-purple:#b180d7;
  --chart-red:#f14c4c;
  --vscode-progressBar-background:#0e70c0;
  --vscode-editor-background:#1e1e1e;
  --vscode-foreground:#cccccc;
  --vscode-descriptionForeground:#858585;
  --vscode-panel-border:#424242;
  --vscode-sideBar-background:#252526;
  --vscode-titleBar-activeBackground:#3c3c3c;
  --vscode-button-background:#0e639c;
  --vscode-button-hoverBackground:#1177bb;
  --vscode-button-foreground:#ffffff;
  --vscode-input-background:#3c3c3c;
  --vscode-input-foreground:#cccccc;
  --vscode-dropdown-background:#3c3c3c;
  --vscode-dropdown-foreground:#cccccc;
  --vscode-list-hoverBackground:#2a2d2e;
  --vscode-list-activeSelectionBackground:#094771;
  --vscode-tab-inactiveBackground:#2d2d2d;
  --vscode-tab-inactiveForeground:#808080;
  --vscode-tab-activeForeground:#ffffff;
  --vscode-focusBorder:#007acc;
  --vscode-textLink-foreground:#3794ff;
  --vscode-badge-background:#007acc;
  --vscode-badge-foreground:#ffffff;
  --vscode-errorForeground:#f14c4c;
  --vscode-statusBar-background:#007acc;
  --vscode-statusBar-foreground:#ffffff;
  --vscode-editor-font-family:'Consolas','Courier New',monospace;
}
body{background:var(--vscode-editor-background);color:var(--vscode-foreground);font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:13px}
a{color:var(--vscode-textLink-foreground)}
header,.editor-header{background:var(--vscode-titleBar-activeBackground);border-bottom:1px solid var(--vscode-panel-border);color:var(--vscode-foreground)}
header .muted,.editor-header .muted,.muted{color:var(--vscode-descriptionForeground)}
aside{background:var(--vscode-sideBar-background);border-right:1px solid var(--vscode-panel-border)}
button{background:var(--vscode-dropdown-background);color:var(--vscode-foreground);border:1px solid var(--vscode-panel-border);border-radius:4px}
button:hover{background:var(--vscode-list-hoverBackground)}
button.primary,.primary{background:var(--vscode-button-background);color:var(--vscode-button-foreground);border-color:var(--vscode-button-background);font-weight:600}
button.primary:hover,.primary:hover{background:var(--vscode-button-hoverBackground)}
input,select,textarea{background:var(--vscode-input-background);color:var(--vscode-input-foreground);border:1px solid var(--vscode-dropdown-background);border-radius:4px;font-family:inherit}
input:focus,select:focus,textarea:focus{outline:1px solid var(--vscode-focusBorder);outline-offset:0;border-color:var(--vscode-focusBorder)}
.method,.url-input,pre,code{font-family:var(--vscode-editor-font-family)}
.request-line{background:var(--vscode-input-background);border:1px solid var(--vscode-panel-border);border-radius:4px}
.tabs,.tab-bar{background:var(--vscode-tab-inactiveBackground);border-bottom:1px solid var(--vscode-panel-border)}
.tabs button,.tab{background:transparent;border:0;border-bottom:2px solid transparent;border-radius:0;color:var(--vscode-tab-inactiveForeground);padding:5px 10px}
.tabs button:hover,.tab:hover{background:var(--vscode-list-hoverBackground);color:var(--vscode-tab-activeForeground)}
.tabs button.active,.tab.active{color:var(--vscode-tab-activeForeground);border-bottom-color:var(--vscode-focusBorder);font-weight:600}
.tree-row:hover{background:var(--vscode-list-hoverBackground)}
.tree-row.selected{background:var(--vscode-list-activeSelectionBackground);outline:1px solid var(--vscode-focusBorder)}
.tree-header{color:var(--vscode-descriptionForeground);border-bottom:1px solid var(--vscode-panel-border)}
.tree-badge{color:var(--vscode-descriptionForeground)}
.kv-row input{font-family:var(--vscode-editor-font-family)}
table{border-collapse:collapse}th,td{border:1px solid var(--vscode-panel-border)}
th{background:var(--vscode-sideBar-background);color:var(--vscode-foreground);font-weight:600}
pre{background:var(--vscode-input-background);color:var(--vscode-foreground);border:1px solid var(--vscode-panel-border)}
.badge.ok{background:#4caf50}.badge.error{background:#f44336}.badge.warn{background:#ff9800}.badge.neutral{background:#666}
.context-menu,.completion-popup{background:var(--vscode-dropdown-background);border:1px solid var(--vscode-panel-border);color:var(--vscode-foreground);box-shadow:0 6px 24px #0007}
.context-menu button,.completion-popup button{background:transparent;border:0;border-radius:0;color:inherit}
.context-menu button:hover,.completion-popup button.active,.completion-popup button:hover{background:var(--vscode-list-hoverBackground)}
.response{border-top:1px solid var(--vscode-panel-border)}
.flow-node{background:var(--vscode-sideBar-background);border-color:var(--vscode-panel-border)}
.summary-card{background-color:var(--vscode-editor-background);border-color:var(--vscode-panel-border)}
.modal-card{background:var(--vscode-editor-background);color:var(--vscode-foreground);border:1px solid var(--vscode-panel-border)}
.status-line.error{color:var(--vscode-errorForeground)}
.setting-row input,.setting-row select{min-width:0}
.hf-brand-logo{display:inline-block;flex:0 0 auto;vertical-align:middle}
.hf-icon{display:inline-flex;align-items:center;justify-content:center;line-height:1;flex:0 0 auto;vertical-align:middle}
.hf-codicon{display:block}
.editor-brand{display:inline-flex;align-items:center;gap:6px;margin-right:6px}
.editor-brand strong{font-weight:600}
.panel-title-icon{display:inline-flex;align-items:center;margin-right:6px;vertical-align:middle}
.code-icon{display:inline-flex;align-items:center;gap:4px}
button .hf-icon,button .hf-codicon{pointer-events:none}
`;
