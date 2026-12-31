export const RUNNER_STYLES = `
:root{color-scheme:light dark;--line:#8884;--bg:#8881;--accent:#2563eb;--ok:#15803d;--bad:#b91c1c;--warn:#a16207}
*{box-sizing:border-box}body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;margin:0}
header{display:flex;gap:1rem;align-items:center;justify-content:space-between;padding:.1rem 1.0rem;border-bottom:1px solid var(--line);position:sticky;top:0;background:Canvas;z-index:2}
[hidden]{display:none !important}
header .brand{font-weight:700;display:inline-flex;align-items:center;gap:.35rem}header .muted,.muted{color:#777;font-size:.9rem}
.welcome-pane{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:2rem;text-align:center;gap:.8rem}
.welcome-pane h1{margin:0;font-size:1.6rem}
.welcome-logo{display:flex;justify-content:center}
.welcome-pane p{max-width:720px;color:#777;margin:0}
.welcome-pane ul{max-width:720px;text-align:left;margin:.5rem 0 0;padding-left:1.2rem}
.welcome-pane li{margin:.25rem 0}
header .env{display:flex;gap:.4rem;align-items:center;font-size:.9rem}
.layout{display:grid;grid-template-columns:var(--sidebar-width,320px) 4px minmax(0,1fr);height:calc(100vh - 56px);min-height:0;overflow:hidden}
aside{border-right:1px solid var(--line);padding:.8rem;overflow:auto;height:100%;max-height:none}
.resize-handle{background:var(--line);position:relative;z-index:5;flex:0 0 auto}
.resize-handle:hover{background:var(--vscode-focusBorder,#007acc)}
.resize-v{cursor:ew-resize}.resize-h{cursor:ns-resize;height:4px}
.right-stack{display:grid;grid-template-rows:minmax(0,1fr) 4px var(--console-height,220px);min-width:0;min-height:0}
.editor-area{display:flex;flex-direction:column;min-height:0;overflow:hidden}
.editor-tabs{display:flex;background:var(--vscode-tab-inactiveBackground,#2d2d2d);border-bottom:1px solid var(--line);min-height:32px;overflow-x:auto}
.editor-tab{display:flex;align-items:center;gap:.35rem;padding:.3rem .6rem;border:0;border-right:1px solid var(--line);border-radius:0;background:transparent;color:#808080;white-space:nowrap}
.editor-tab.active{background:var(--vscode-editor-background,#1e1e1e);color:#fff;border-bottom:2px solid var(--vscode-focusBorder,#007acc)}
.editor-tab.dirty > .editor-tab-label::after{content:' ●';color:#e0a800;font-size:.75em}
.editor-tab .close{padding:0 .2rem;border:0;background:transparent;color:inherit}
.editor-tab-icon{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:0 0 auto}
.editor-content{flex:1;min-height:0;overflow:hidden;position:relative}
.request-pane{height:100%;overflow:hidden;padding:0;display:flex;flex-direction:column;position:relative}
.tester-content{display:flex;flex:1;min-height:0;height:100%;overflow:hidden}
.request-main{flex:1;min-width:0;min-height:0;height:100%;padding:1rem 1.2rem;display:flex;flex-direction:column;position:relative;overflow:hidden}
.request-main > .request-line,.request-main > #request-meta,.request-main > .tabs{flex:0 0 auto}
#editor{flex:1 1 0;min-height:0;overflow:auto}
.resize-response{flex:0 0 4px;cursor:ns-resize;background:var(--line)}
.resize-response:hover{background:var(--vscode-focusBorder,#007acc)}
.response{flex:0 0 auto;height:var(--response-height,240px);min-height:80px;max-height:60vh;overflow:auto;display:flex;flex-direction:column;border-top:1px solid var(--line);margin-top:.5rem}
.response #response-summary{flex:0 0 auto}
.response .tabs{flex:0 0 auto}
#response-content{flex:1 1 auto;min-height:0;overflow:auto}
.request-pane #response-content pre,.request-pane #editor pre{max-height:none;overflow:visible}
.request-pane textarea{field-sizing:content;max-height:none}
.resizing{user-select:none}.resizing iframe,.resizing .editor-frame{pointer-events:none}
.editor-frames{width:100%;height:100%}
.editor-frame{width:100%;height:100%;border:0;display:block;background:var(--vscode-editor-background,#1e1e1e)}
.editor-frame[hidden]{display:none!important}
.request-pane .loading-overlay{position:absolute;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:rgba(0,0,0,.5);pointer-events:auto}
.request-pane .loading-overlay.hidden{display:none!important;pointer-events:none}
.request-pane .loading-overlay .spinner{width:40px;height:40px;border:3px solid var(--vscode-editor-background,#1e1e1e);border-top-color:var(--vscode-button-background,#0e639c);border-radius:50%;animation:hf-spin 1s linear infinite}
@keyframes hf-spin{to{transform:rotate(360deg)}}
.console-area{display:flex;flex-direction:column;min-height:0;border-top:1px solid var(--line);background:var(--vscode-editor-background,#1e1e1e)}
.console-header{display:flex;justify-content:space-between;align-items:center;padding:.3rem .7rem;border-bottom:1px solid var(--line);font-weight:600;font-size:.85rem}
.console-actions{display:flex;align-items:center;gap:.4rem;font-weight:400}
.console-level-label{font-size:.75rem;opacity:.8}
.console-level{font-size:.75rem;padding:.1rem .3rem;border-radius:3px;border:1px solid var(--line);background:var(--vscode-dropdown-background,#2d2d2d);color:var(--vscode-dropdown-foreground,#ccc)}
.console-output{flex:1;margin:0;overflow:auto;padding:.5rem .7rem;font-size:.8rem;background:transparent;border:0;border-radius:0;max-height:none;white-space:pre-wrap}
.console-line{padding:.1rem 0;border-bottom:1px solid #ffffff08}
.console-line.error{color:var(--vscode-errorForeground,#f14c4c)}
.console-line.warn{color:#ff9800}
.console-line.info{color:var(--vscode-foreground,#ccc)}
.console-line.debug{color:var(--vscode-descriptionForeground,#8a8a8a)}
aside input{width:100%;padding:.45rem .6rem;font:inherit;margin-bottom:.6rem}
.manage{margin-bottom:.7rem;font-size:.85rem}.manage summary{cursor:pointer;color:#777;margin-bottom:.4rem}
.manage-actions{display:flex;flex-wrap:wrap;gap:.3rem}.manage-actions button{font-size:.78rem;padding:.28rem .45rem}
.manage select{width:100%;margin-bottom:.35rem}.run-output{max-height:220px;font-size:.72rem;background:var(--bg);padding:.5rem;border-radius:.3rem;overflow:auto;white-space:pre-wrap}
.tree-section{margin-bottom:.9rem}
.tree-header{display:flex;justify-content:space-between;align-items:center;font-weight:600;font-size:.82rem;text-transform:uppercase;letter-spacing:.03em;color:#666;padding:.2rem 0;border-bottom:1px solid var(--line)}
.tree-header > span{display:inline-flex;align-items:center;gap:.3rem}
.tree-actions{display:flex;gap:.15rem}.tree-actions button{display:inline-flex;align-items:center;justify-content:center;padding:.1rem .3rem;font-size:.9rem;border:0;background:none}
.tree{list-style:none;margin:.25rem 0;padding:0;font-size:.86rem}.tree ul{list-style:none;margin:0;padding-left:12px}
.tree-row{display:flex;align-items:center;gap:.3rem;padding:.18rem .3rem;border-radius:.25rem;cursor:pointer}
.tree-row:hover{background:var(--bg)}.tree-row.selected{background:var(--bg);outline:1px solid var(--line)}
.tree-twisty{width:1rem;text-align:center;color:#777;flex:0 0 auto}.tree-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tree-icon{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:0 0 auto}
.tree-badge{margin-left:auto;font-size:.7rem;color:#777}
.tree-actions-bar{display:flex;gap:.25rem;flex-wrap:wrap;margin-top:.25rem}.tree-actions-bar button{display:inline-flex;align-items:center;gap:.2rem;font-size:.72rem;padding:.22rem .4rem}
.tree-empty{color:#777;font-size:.8rem;padding:.25rem}
.context-menu{position:absolute;z-index:40;background:Canvas;border:1px solid var(--line);border-radius:.4rem;box-shadow:0 8px 24px #0003;min-width:190px;padding:.25rem;font-size:.86rem}
.context-menu button{display:block;width:100%;text-align:left;border:0;border-radius:0;background:none;padding:.35rem .5rem}
.context-menu button:hover{background:var(--bg)}
.panel-title{font-size:1.05rem;font-weight:700;margin:0 0 .2rem}.panel-subtitle{color:#777;font-size:.85rem;margin:0 0 1rem}
.panel-actions{display:flex;gap:.4rem;flex-wrap:wrap;margin:.8rem 0}
.panel-section{border-top:1px solid var(--line);padding-top:.8rem;margin-top:.8rem}
#request-list{list-style:none;margin:0;padding:0}
#request-list li{padding:.45rem .5rem;border-radius:.35rem;cursor:pointer;border:1px solid transparent}
#request-list li:hover{background:var(--bg)}#request-list li.active{background:var(--bg);border-color:var(--line)}
#request-list .name{font-weight:600}#request-list .path{color:#777;font-size:.78rem;overflow-wrap:anywhere}
.method{font-family:ui-monospace,monospace;font-weight:700;font-size:.78rem}
.workbench{padding:1rem 1.2rem;min-width:0}
.request-line{display:flex;gap:.45rem;align-items:center;flex-wrap:wrap;padding:.55rem;border:1px solid var(--line);border-radius:.45rem;background:var(--bg);margin-bottom:.5rem}
.request-line select{width:110px}
.url-input{flex:1;min-width:280px;font-family:ui-monospace,SFMono-Regular,monospace}
.save-status{position:absolute;top:.6rem;right:1rem;z-index:20;display:flex;align-items:center;gap:.4rem;padding:.35rem .6rem;border:1px solid var(--line);border-radius:.4rem;background:Canvas;box-shadow:0 6px 18px #0003;max-width:calc(100% - 2rem)}
.save-status[hidden]{display:none !important}
.save-status-text{font-size:.85rem}
#save-status-close{padding:.1rem .35rem;font-size:.9rem;line-height:1}
.setting-row{display:grid;grid-template-columns:minmax(180px,240px) minmax(140px,1fr);gap:.6rem;align-items:center;margin:.45rem 0}
.setting-row .hint{grid-column:2;color:#777;font-size:.8rem}
.script-label{font-weight:600;margin:.8rem 0 .3rem}
.completion-popup{position:absolute;z-index:30;background:Canvas;border:1px solid var(--line);border-radius:.4rem;box-shadow:0 8px 24px #0003;max-height:260px;overflow:auto;min-width:240px;font-size:.86rem}
.completion-popup button{display:block;width:100%;text-align:left;border:0;border-radius:0;background:none;padding:.35rem .55rem}
.completion-popup button.active,.completion-popup button:hover{background:var(--bg)}
.completion-popup .detail{color:#777;font-size:.76rem;margin-left:.5rem}
.tabs{display:flex;gap:.25rem;border-bottom:1px solid var(--line);margin:1rem 0 .8rem;flex-wrap:wrap}
.tabs button{background:none;border:0;border-bottom:2px solid transparent;padding:.4rem .7rem;font:inherit;cursor:pointer;color:inherit}
.tabs button.active{border-bottom-color:var(--accent);font-weight:600}
.kv{display:flex;flex-direction:column;gap:.35rem;margin-bottom:.6rem}
.kv-row{display:grid;grid-template-columns:minmax(120px,1fr) minmax(160px,2fr) auto;gap:.35rem}
.body-type-selector{display:flex;flex-wrap:wrap;gap:.25rem .75rem;align-items:center;border-bottom:1px solid var(--line);padding-bottom:.5rem;margin-bottom:.7rem}
.body-type-option{display:flex;align-items:center;gap:.3rem;font-size:.9rem;cursor:pointer}
.body-type-option input{width:auto;margin:0}
.raw-format-selector{display:flex;align-items:center;gap:.4rem;margin-left:auto}
.raw-format-selector select{width:auto}
.body-panel{display:none;flex-direction:column;gap:.5rem;min-height:0}
.body-panel.active{display:flex}
.body-placeholder{padding:2rem;text-align:center;color:#777}
.param-list{display:flex;flex-direction:column;gap:.35rem;margin-bottom:.6rem}
.param-row{display:flex;gap:.35rem;align-items:center}
.param-row .key{flex:1;min-width:120px}
.param-row .value,.param-row .text-value{flex:2;min-width:160px}
.param-row .type-select{width:80px}
.param-row .param-checkbox{width:auto;margin:0}
.param-row .remove-btn{padding:.2rem .45rem}
.form-data-row .file-value{display:none;flex:2;align-items:center;gap:.35rem;min-width:0}
.form-data-row.file-type .text-value{display:none}
.form-data-row.file-type .file-value{display:flex}
.form-data-row .file-name{color:#777;font-size:.8rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.body-raw-editor .monaco-editor-wrapper{height:320px !important}
.binary-upload{display:flex;align-items:center;gap:.6rem}
.binary-upload .file-name{color:#777}
.kv-row input,textarea,select{font:inherit;padding:.38rem .5rem;border:1px solid var(--line);border-radius:.3rem;background:Canvas;color:inherit}
textarea{width:100%;min-height:220px;font-family:ui-monospace,SFMono-Regular,monospace;font-size:.86rem}
button{font:inherit;padding:.4rem .75rem;border-radius:.35rem;border:1px solid var(--line);background:var(--bg);cursor:pointer}
button.primary{background:var(--accent);color:white;border-color:var(--accent)}button:disabled{opacity:.6;cursor:wait}
button.secondary{font-size:.85rem}.actions{display:flex;gap:.6rem;align-items:center;margin:.8rem 0 1.2rem}
.response{border-top:1px solid var(--line);padding-top:.8rem}
.badge{display:inline-block;padding:.1rem .45rem;border-radius:999px;font-size:.78rem;font-weight:700;color:white}
.badge.ok{background:var(--ok)}.badge.error{background:var(--bad)}.badge.warn{background:var(--warn)}.badge.neutral{background:#666}
.summary{display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;margin-bottom:.5rem}
table{border-collapse:collapse;width:100%;margin:.4rem 0}th,td{border:1px solid var(--line);padding:.35rem .5rem;text-align:left;vertical-align:top;font-size:.88rem}
pre{background:var(--bg);padding:.8rem;overflow:auto;border-radius:.4rem;max-height:55vh;white-space:pre-wrap;overflow-wrap:anywhere}
.empty{padding:2rem;text-align:center;color:#777}
.modal-backdrop{position:fixed;inset:0;background:#0006;display:flex;align-items:center;justify-content:center;z-index:50}
.modal-backdrop[hidden]{display:none !important}
.modal-card{background:Canvas;color:inherit;border:1px solid var(--line);border-radius:.5rem;padding:1rem;max-width:780px;width:calc(100vw - 2rem);max-height:86vh;overflow:auto;box-shadow:0 12px 40px #0005}
.modal-card h3{margin-top:0}
#import-collection-modal label{display:block;margin:.6rem 0 .25rem;font-size:.85rem;color:#777}
#import-collection-modal input[type=file],#import-collection-modal select,#import-collection-modal input[type=text]{width:100%}
.history-item{display:flex;gap:.5rem;align-items:center;padding:.4rem;border-bottom:1px solid var(--line);font-size:.85rem}
.history-item .grow{flex:1;min-width:0}
.history-item .muted{color:#777}
.scripts-tabs-container{display:flex;flex-direction:row;height:calc(100vh - 200px);min-height:250px;border:1px solid var(--line,#8884);border-radius:4px;overflow:hidden}
.script-tabs-vertical{display:flex;flex-direction:column;width:120px;min-width:120px;border-right:1px solid var(--vscode-panel-border,#3c3c3c);background:var(--vscode-sideBar-background,#252526)}
.script-tab-vertical{display:flex;align-items:center;gap:8px;padding:12px;border:none;background:transparent;color:var(--vscode-foreground,#cccccc);cursor:pointer;text-align:left;border-left:3px solid transparent;font-size:12px;transition:all .15s ease}
.script-tab-vertical:hover{background:var(--vscode-list-hoverBackground,#2a2d2e)}
.script-tab-vertical.active{background:var(--vscode-list-activeSelectionBackground,#094771);color:var(--vscode-list-activeSelectionForeground,#ffffff);border-left-color:var(--vscode-focusBorder,#007acc)}
.script-tab-icon{font-size:10px;opacity:.7}
.script-tab-label{font-weight:500}
.script-panels{flex:1;display:flex;flex-direction:column;min-width:0;overflow:hidden;background:var(--vscode-editor-background,#1e1e1e)}
.script-tab-panel{display:none;flex:1;flex-direction:column;padding:4px;overflow:hidden}
.script-tab-panel.active{display:flex}
.script-tab-panel .monaco-editor-wrapper{flex:1;min-height:0}
.request-line .request-type-select{width:110px}
.ws-hidden{display:none!important}
.ws-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:.5rem .9rem;margin:.4rem 0 .8rem}
.ws-field{display:flex;flex-direction:column;gap:.25rem;font-size:.85rem}
.ws-field textarea{min-height:64px}
.ws-message-list{display:flex;flex-direction:column;gap:.6rem;margin:.4rem 0 .6rem}
.ws-message-row{border:1px solid var(--line);border-radius:.4rem;padding:.5rem;display:flex;flex-direction:column;gap:.4rem;background:var(--bg)}
.ws-message-head{display:flex;gap:.35rem;align-items:center;flex-wrap:wrap}
.ws-message-head .ws-msg-enabled{width:auto;margin:0}
.ws-message-head .ws-msg-name{flex:1;min-width:120px}
.ws-message-head .ws-msg-type,.ws-message-head .ws-msg-format,.ws-message-head .ws-msg-encoding{width:auto}
.ws-message-row .ws-msg-data{min-height:60px;font-family:ui-monospace,SFMono-Regular,monospace;font-size:.82rem}
.ws-msg-socketio{display:flex;gap:.75rem;align-items:center;flex-wrap:wrap;font-size:.82rem}
.ws-msg-socketio .ws-inline-field{display:flex;align-items:center;gap:.35rem}
.ws-msg-socketio .ws-inline-field input{min-width:120px}
.ws-ack-toggle{display:flex;align-items:center;gap:.3rem}
.ws-ack-toggle input{width:auto;margin:0}
.ws-listener-row{display:grid;grid-template-columns:auto minmax(120px,1fr) minmax(180px,2fr) auto;gap:.35rem;align-items:center;margin-bottom:.35rem}
.ws-listener-row .ws-listener-enabled{width:auto;margin:0}
.ws-connection-settings .setting-row{grid-template-columns:minmax(150px,220px) minmax(100px,140px) minmax(0,1fr)}
.graphql-toolbar{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap;margin:0 0 .6rem}
.graphql-toolbar select{width:auto}
.graphql-status{font-size:.82rem;color:#777}
.graphql-status.ok{color:var(--ok)}
.graphql-status.error{color:var(--bad)}
.graphql-explorer{border:1px solid var(--line);border-radius:.4rem;margin-top:.5rem;max-height:280px;overflow:auto;background:Canvas}
.graphql-explorer-header{display:flex;gap:.35rem;align-items:center;padding:.35rem;border-bottom:1px solid var(--line);position:sticky;top:0;background:Canvas}
.graphql-explorer-header input{flex:1}
.graphql-type-tree{font-size:.82rem;padding:.35rem}
.graphql-type{margin:.15rem 0}
.graphql-type summary{cursor:pointer;padding:.15rem 0}
.graphql-field{padding:.1rem 0 .1rem 1rem;display:flex;gap:.35rem;align-items:baseline}
.graphql-field code{font-size:.82rem}
.param-editor{display:flex;flex-direction:column;gap:8px;margin-bottom:.6rem}
.param-editor .param-row-wrapper{display:flex;flex-direction:column;gap:0}
.param-editor .param-row{display:flex;gap:8px;align-items:center}
.param-editor .param-row .param-checkbox{flex:0 0 auto;width:16px;height:16px;margin:0;cursor:pointer;accent-color:var(--vscode-focusBorder,#007acc)}
.param-editor .param-row input:not(.param-checkbox),.param-editor .param-row select{flex:1;min-width:0;padding:6px 10px;border:1px solid var(--vscode-input-border,#3c3c3c);background:var(--vscode-input-background,#3c3c3c);color:var(--vscode-input-foreground,#cccccc);border-radius:4px;font-size:13px}
.param-editor .param-row input:focus,.param-editor .param-row select:focus{outline:none;border-color:var(--vscode-focusBorder,#007acc)}
.param-editor .param-row input.key{flex:0 0 180px;min-width:0}
.param-editor .param-row input.value,.param-editor .param-row select.value{flex:1;min-width:0}
.param-editor .param-row input:disabled{opacity:.7;cursor:not-allowed}
.param-editor .param-row.is-disabled input:not(.param-checkbox),.param-editor .param-row.is-disabled select{opacity:.5}
.param-editor .param-row .remove-btn{padding:4px 8px;font-size:14px;opacity:.6;flex:0 0 auto}
.param-editor .param-row .remove-btn:hover{opacity:1;color:#f44336}
.param-editor .param-row .schema-toggle{flex:0 0 auto;padding:2px 6px;font-size:11px;line-height:1;background:transparent;border:1px solid transparent;color:var(--vscode-descriptionForeground,#808080);border-radius:3px;cursor:pointer;opacity:.5;transition:opacity .15s,border-color .15s}
.param-editor .param-row .schema-toggle:hover{opacity:1;border-color:var(--vscode-input-border,#3c3c3c)}
.param-editor .param-row .schema-toggle.has-meta{opacity:.8;color:var(--vscode-textLink-foreground,#3794ff)}
.param-editor .param-row .schema-toggle.active{opacity:1;border-color:var(--vscode-focusBorder,#007acc);color:var(--vscode-textLink-foreground,#3794ff)}
.param-editor .param-row.is-deprecated input.key{text-decoration:line-through;opacity:.6}
.param-editor .param-row.is-required input.key{border-left:2px solid #f44336}
.param-editor .add-param-btn{margin-top:2px;padding:6px 12px;background:transparent;border:1px dashed var(--vscode-button-border,#007acc);color:var(--vscode-textLink-foreground,#3794ff);border-radius:4px;cursor:pointer;font-size:12px}
.param-editor .add-param-btn:hover{background:var(--vscode-list-hoverBackground,#2a2d2e)}
.param-meta-detail{display:none;padding:6px 8px 8px 34px;background:var(--vscode-editor-background,#1e1e1e);border:1px solid var(--vscode-input-border,#3c3c3c);border-top:none;border-radius:0 0 4px 4px;margin-top:-4px;margin-bottom:4px}
.param-meta-detail.open{display:flex;flex-direction:column}
.param-editor .param-row-wrapper[data-type="path"] .param-meta-detail{padding-left:8px}
.param-meta-detail .meta-field{display:flex;flex-direction:column;gap:2px}
.param-meta-detail .meta-field.full-width{grid-column:1/-1}
.param-meta-detail .meta-field label{font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:var(--vscode-descriptionForeground,#808080);font-weight:600}
.param-meta-detail .meta-field input,.param-meta-detail .meta-field select,.param-meta-detail .meta-field textarea{padding:3px 6px;font-size:12px;border:1px solid var(--vscode-input-border,#3c3c3c);background:var(--vscode-input-background,#3c3c3c);color:var(--vscode-input-foreground,#cccccc);border-radius:3px}
.param-meta-detail .meta-field input:focus,.param-meta-detail .meta-field select:focus,.param-meta-detail .meta-field textarea:focus{outline:none;border-color:var(--vscode-focusBorder,#007acc)}
.param-meta-detail .meta-field textarea{resize:vertical;min-height:28px;max-height:80px;font-family:inherit}
.param-meta-detail .meta-toggles{grid-column:1/-1;display:flex;gap:16px;align-items:center}
.param-meta-detail .meta-toggle-label{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--vscode-foreground,#cccccc);cursor:pointer}
.param-meta-detail .meta-toggle-label input[type="checkbox"]{width:14px;height:14px;margin:0;accent-color:var(--vscode-focusBorder,#007acc)}
.param-meta-detail .enum-editor{grid-column:1/-1;display:flex;flex-direction:column;gap:4px}
.param-meta-detail .enum-tags{display:flex;flex-wrap:wrap;gap:4px}
.param-meta-detail .enum-tag{display:inline-flex;align-items:center;gap:3px;padding:2px 6px;font-size:11px;background:var(--vscode-badge-background,#4d4d4d);color:var(--vscode-badge-foreground,#cccccc);border-radius:3px}
.param-meta-detail .enum-tag .remove-enum{cursor:pointer;opacity:.6;font-size:10px}
.param-meta-detail .enum-tag .remove-enum:hover{opacity:1;color:#f44336}
.param-meta-detail .enum-input-row{display:flex;gap:4px}
.param-meta-detail .enum-input-row input{flex:1;padding:3px 6px;font-size:12px;border:1px solid var(--vscode-input-border,#3c3c3c);background:var(--vscode-input-background,#3c3c3c);color:var(--vscode-input-foreground,#cccccc);border-radius:3px}
.param-meta-detail .enum-input-row button{padding:3px 8px;font-size:11px;background:var(--vscode-button-secondaryBackground,#3a3d41);color:var(--vscode-button-secondaryForeground,#cccccc);border:1px solid var(--vscode-input-border,#3c3c3c);border-radius:3px;cursor:pointer}
.param-meta-detail .constraint-group{margin-top:6px;padding:4px 0 2px}
.param-meta-detail .constraint-group .group-label{font-size:9px;text-transform:uppercase;letter-spacing:.5px;color:var(--vscode-descriptionForeground,#808080);opacity:.7;margin-bottom:2px;display:block}
.param-meta-detail .constraint-fields-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px 8px;margin-top:4px}
.param-meta-detail .constraint-fields-grid.two-col{grid-template-columns:1fr 1fr}
.param-meta-detail .meta-section{padding:8px 0;border-bottom:1px solid var(--vscode-input-border,#3c3c3c)}
.param-meta-detail .meta-section:first-child{padding-top:0}
.param-meta-detail .meta-section:last-child{border-bottom:none;padding-bottom:0}
.param-meta-detail .meta-section-parameter,.param-meta-detail .meta-section-schema{display:flex;flex-direction:column;gap:6px}
.param-meta-detail .meta-section>.section-label{font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:var(--vscode-descriptionForeground,#808080);font-weight:600;margin-bottom:6px;display:block}
.param-meta-detail .schema-type-row{display:flex;gap:12px;align-items:flex-end;margin-bottom:6px}
.param-meta-detail .schema-type-row .meta-field{flex:1}
.param-meta-detail .schema-type-row .nullable-toggle{padding-bottom:4px;white-space:nowrap}
.param-meta-detail .section-sublabel{font-size:10px;text-transform:uppercase;letter-spacing:.5px;color:var(--vscode-descriptionForeground,#808080);font-weight:600}
.param-meta-detail .constraint-inline-pairs{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-end}
.param-meta-detail .constraint-inline-pair{display:flex;align-items:flex-end;gap:6px}
.param-meta-detail .inline-toggle{padding-bottom:3px;white-space:nowrap}
.param-meta-detail .constraint-type-hint{padding:6px 0;font-size:11px;font-style:italic;color:var(--vscode-descriptionForeground,#808080)}
.param-meta-detail .oneof-variant-item{display:flex;align-items:center;gap:6px;margin-top:4px;padding:4px 6px;background:var(--vscode-textBlockQuote-background,#2d2d2d);border:1px solid var(--vscode-input-border,#3c3c3c);border-radius:3px;font-size:11px;cursor:pointer;transition:border-color .15s}
.param-meta-detail .oneof-variant-item:hover{border-color:var(--vscode-focusBorder,#007acc)}
.param-meta-detail .oneof-variant-label{font-weight:600;color:var(--vscode-foreground,#cccccc);white-space:nowrap;flex-shrink:0}
.param-meta-detail .oneof-variant-summary{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--vscode-descriptionForeground,#808080)}
.param-meta-detail .oneof-variant-summary b{color:var(--vscode-foreground,#cccccc);font-weight:600}
.param-meta-detail .oneof-variant-summary code{font-family:var(--vscode-editor-font-family,'Cascadia Code',monospace);font-size:10px}
.param-meta-detail .oneof-remove-btn{font-size:14px;line-height:1;padding:0 4px;color:var(--vscode-descriptionForeground,#808080);background:none;border:none;cursor:pointer;flex-shrink:0}
.param-meta-detail .oneof-remove-btn:hover{color:#f44336}
.param-meta-detail .oneof-add-btn{margin-top:4px;padding:2px 8px;font-size:11px;background:var(--vscode-button-secondaryBackground,#3a3d41);color:var(--vscode-button-secondaryForeground,#cccccc);border:1px solid var(--vscode-input-border,#3c3c3c);border-radius:3px;cursor:pointer}
.param-meta-detail .oneof-add-btn:hover{background:var(--vscode-button-secondaryHoverBackground,#45494e)}
.param-meta-detail .constraint-fields-grid .meta-field{min-width:0}
.param-editor{margin-bottom:.6rem}
.request-pane h3{font-size:12px;font-weight:600;text-transform:uppercase;color:var(--vscode-descriptionForeground,#808080);margin:8px 0}
.schema-tab-content{display:flex;flex-direction:column;height:100%;overflow:hidden}
.pane.schema-tab-content{height:100%;min-height:0}
.schema-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.schema-toolbar button.small{padding:4px 10px;font-size:11px}
.schema-status{font-size:11px;color:#808080;margin-left:auto}
.schema-status.success{color:var(--ok)}
.schema-status.error{color:var(--bad)}
.schema-status.info{color:var(--accent)}
.schema-status-tabs{display:flex;gap:2px;padding:0 0 4px 0;border-bottom:1px solid var(--line);overflow-x:auto;margin-top:.4rem}
.schema-status-tabs:empty{display:none}
.schema-status-tab{padding:3px 10px;font-size:11px;font-weight:600;background:transparent;border:1px solid transparent;border-bottom:none;color:#808080;cursor:pointer;border-radius:3px 3px 0 0;white-space:nowrap}
.schema-status-tab:hover{color:inherit;background:var(--bg)}
.schema-status-tab.active{color:inherit;border-color:var(--line);background:Canvas}
.schema-status-tab[data-status^="2"]{color:var(--ok)}
.schema-status-tab[data-status^="4"]{color:var(--warn)}
.schema-status-tab[data-status^="5"]{color:var(--bad)}
.schema-status-tab.active[data-status^="2"]{color:var(--ok)}
.schema-status-tab.active[data-status^="4"]{color:var(--warn)}
.schema-status-tab.active[data-status^="5"]{color:var(--bad)}
.schema-editor-wrapper{flex:1;min-height:150px;margin-top:.5rem;display:flex;flex-direction:column}
.schema-editor-wrapper .monaco-editor-wrapper{height:100%!important;flex:1;min-height:150px}
.tabs button[data-tab="body"].has-schema::after{content:'{}';font-size:9px;margin-left:4px;padding:1px 3px;background:#4d4d4d;color:#ccc;border-radius:2px;vertical-align:super}
.history-sidebar{width:280px;min-width:150px;max-width:400px;flex:0 0 auto;background-color:var(--vscode-sideBar-background,#252526);border-right:1px solid var(--vscode-panel-border,#424242);display:flex;flex-direction:column;overflow:hidden;position:relative}
.history-sidebar.collapsed{display:none}
.sidebar-resize-handle{position:absolute;top:0;right:0;width:4px;height:100%;cursor:ew-resize;background:transparent;z-index:10}
.sidebar-resize-handle:hover,.sidebar-resize-handle.dragging{background-color:var(--vscode-focusBorder,#007fd4)}
.sidebar-toggle{display:flex;align-items:flex-start;padding:8px 4px;background-color:var(--vscode-sideBar-background,#252526);border-right:1px solid var(--vscode-panel-border,#424242);flex:0 0 auto}
.sidebar-toggle.hidden{display:none}
.sidebar-header{display:flex;justify-content:space-between;align-items:center;padding:4px 8px;border-bottom:1px solid var(--vscode-panel-border,#424242);font-weight:600}
.history-sidebar .history-list{flex:1;overflow-y:auto;padding:8px 0}
.history-sidebar .icon-btn{padding:2px 6px;border:0;background:transparent;color:inherit;font-size:12px;line-height:1;cursor:pointer}
.history-sidebar .icon-btn:hover{background:var(--vscode-list-hoverBackground,#2a2d2e)}
.history-empty{padding:24px 16px;text-align:center;color:var(--vscode-disabledForeground,#808080);font-style:italic}
.history-group{margin-bottom:12px}
.history-group-header{padding:8px 12px;font-weight:600;color:var(--vscode-textLink-foreground,#3794ff);display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none}
.history-group-header .chevron{font-size:10px;transition:transform .2s ease;color:var(--vscode-disabledForeground,#808080)}
.history-group.collapsed .chevron{transform:rotate(-90deg)}
.history-group-header:hover{background-color:var(--vscode-list-hoverBackground,#2a2d2e)}
.history-group-entries{overflow:hidden;transition:max-height .2s ease}
.history-group.collapsed .history-group-entries{display:none}
.history-group-header .ticket-link{cursor:pointer}
.history-group-header .ticket-link:hover{text-decoration:underline}
.history-group-header .shared-badge{font-size:10px;padding:2px 6px;border-radius:10px;background:var(--vscode-badge-background,#007acc);color:var(--vscode-badge-foreground,#fff);text-transform:uppercase;letter-spacing:.3px}
.history-group-header .rename-button{display:inline-flex;align-items:center;gap:4px;font-size:10px;padding:2px 6px;border-radius:10px;border:1px solid var(--vscode-badge-background,#007acc);background:transparent;color:var(--vscode-foreground,#cccccc);cursor:pointer;opacity:.85}
.history-group-header .rename-button:hover{background:var(--vscode-list-hoverBackground,#2a2d2e);opacity:1}
.history-entry{padding:8px 12px 8px 24px;display:flex;align-items:center;gap:8px;cursor:pointer;border-left:3px solid transparent}
.history-entry:hover{background-color:var(--vscode-list-hoverBackground,#2a2d2e)}
.history-entry .time{font-size:10px;color:var(--vscode-disabledForeground,#808080);min-width:75px;text-align:left}
.history-entry .status{font-size:10px;font-weight:600;padding:2px 6px;border-radius:4px;min-width:32px;text-align:center;margin-left:4px}
.history-entry .status.success{color:#fff;background-color:#4caf50}
.history-entry .status.error{color:#fff;background-color:#f44336}
.history-entry .duration{font-size:10px;color:var(--vscode-disabledForeground,#808080);min-width:50px;text-align:right}
.history-entry .duration.fast{color:#4caf50}
.history-entry .duration.slow{color:#ff9800}
.history-entry .duration.very-slow{color:#f44336}
.history-entry.active{background-color:var(--vscode-list-activeSelectionBackground,#094771);border-left-color:var(--vscode-focusBorder,#007fd4)}
.history-entry.active:hover{background-color:var(--vscode-list-activeSelectionBackground,#094771)}
.history-entry .delete-btn{margin-left:0;opacity:0;font-size:12px;padding:2px 6px}
.history-entry .share-btn,.history-entry .move-btn{margin-left:auto;opacity:0;font-size:12px;padding:2px 6px}
.history-entry:hover .delete-btn{opacity:.6}
.history-entry:hover .share-btn,.history-entry:hover .move-btn{opacity:.6}
.history-entry .delete-btn:hover{opacity:1;color:#f44336}
.history-entry .share-btn:hover,.history-entry .move-btn:hover{opacity:1;color:var(--vscode-textLink-foreground,#3794ff)}
@media(max-width:820px){.layout{grid-template-columns:1fr;grid-template-rows:35vh 4px minmax(0,1fr)}.resize-v{display:none}aside{border-right:0;border-bottom:1px solid var(--line)}.right-stack{grid-template-rows:minmax(0,1fr) 4px 35vh}}
.combobox-container{position:relative;display:inline-flex;flex:1;min-width:0}
.combobox-container input.value{width:100%}
.combobox-dropdown{position:absolute;top:100%;left:0;right:0;z-index:1000;max-height:160px;overflow-y:auto;background:var(--vscode-dropdown-background,#3c3c3c);border:1px solid var(--vscode-dropdown-border,#454545);border-radius:2px;box-shadow:0 2px 8px rgba(0,0,0,.36);margin-top:1px}
.combobox-dropdown.hidden{display:none}
.combobox-option{padding:4px 8px;cursor:pointer;color:var(--vscode-dropdown-foreground,#cccccc);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}
.combobox-option:hover,.combobox-option.highlighted{background:var(--vscode-list-hoverBackground,#2a2d2e)}

/* Auth Section */
.hidden{display:none !important}
.status-bar{position:fixed;left:0;right:0;bottom:0;height:22px;display:flex;justify-content:flex-end;align-items:center;gap:2px;padding:0 6px;background:var(--vscode-statusBar-background,#007acc);color:var(--vscode-statusBar-foreground,#ffffff);font-size:12px;line-height:22px;z-index:70;box-shadow:0 -1px 0 rgba(0,0,0,.15)}
.status-bar-item{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;border:0;border-radius:0;background:transparent;color:inherit;font:inherit;line-height:22px;cursor:pointer}
.status-bar-item:hover{background:rgba(255,255,255,.12)}
.status-bar-item:disabled{cursor:wait;opacity:.8}
.status-bar-item:focus-visible{outline:1px solid #ffffff;outline-offset:-1px}
.status-bar-item .status-bar-icon{width:14px;height:14px;display:block}
.auth-section{margin-top:8px;margin-bottom:16px}
.auth-section label{display:block;margin-bottom:6px;font-weight:500}
.auth-section select,.auth-section input{width:100%;padding:8px 12px;border:1px solid var(--vscode-input-border,#3c3c3c);background-color:var(--vscode-input-background,#3c3c3c);color:var(--vscode-input-foreground,#cccccc);border-radius:4px;box-sizing:border-box}

/* OAuth2 Section */
.oauth2-form label{margin-top:10px}
.oauth2-form label:first-child{margin-top:0}
#oauth2-authcode-fields.oauth2-basic-fields{display:grid;grid-template-columns:repeat(2,1fr);column-gap:16px;row-gap:8px}
#oauth2-authcode-fields .field-pair{display:flex;flex-direction:column}
.oauth2-basic-fields{display:grid;grid-template-columns:repeat(2,1fr);column-gap:16px;row-gap:8px}
.oauth2-basic-fields .field-pair{display:flex;flex-direction:column}
.oauth2-basic-fields label{margin-top:10px}
.oauth2-basic-fields label:first-child{margin-top:0}
.oauth2-advanced-fields{display:grid;grid-template-columns:repeat(2,1fr);column-gap:16px;row-gap:8px}
.oauth2-advanced-fields .field-pair{display:flex;flex-direction:column}
.oauth2-advanced-fields label{margin-top:10px}
.oauth2-advanced-fields label:first-child{margin-top:0}
.oauth2-toggle{display:flex;align-items:center;gap:8px;margin:8px 0}
.oauth2-toggle input[type="checkbox"]{width:auto;margin:0}
.oauth2-toggle label{display:inline;margin:0;font-weight:normal}
.oauth2-advanced{margin-top:12px;border:1px solid var(--vscode-panel-border,#424242);border-radius:4px;padding:8px}
.oauth2-advanced summary{cursor:pointer;font-weight:500;color:var(--vscode-descriptionForeground,#808080);padding:4px 0}
.oauth2-token-status{margin-top:16px;padding-top:12px;border-top:1px solid var(--vscode-panel-border,#424242);display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.oauth2-btn{padding:6px 14px;border:none;border-radius:4px;cursor:pointer;font-size:12px;font-weight:500}
.oauth2-btn-primary{background-color:var(--vscode-button-background,#0e639c);color:var(--vscode-button-foreground,#ffffff)}
.oauth2-btn-primary:hover{background-color:var(--vscode-button-hoverBackground,#1177bb)}
.oauth2-btn-secondary{background-color:var(--vscode-button-secondaryBackground,#3a3d41);color:var(--vscode-button-secondaryForeground,#cccccc)}
.oauth2-btn-secondary:hover{background-color:var(--vscode-button-secondaryHoverBackground,#45494e)}
#oauth2-token-info{width:100%;margin-top:8px;padding:8px;background-color:var(--vscode-editor-background,#1e1e1e);border:1px solid var(--vscode-panel-border,#424242);border-radius:4px}
.oauth2-token-label{font-weight:500;margin-right:6px;color:var(--vscode-descriptionForeground,#808080)}
.oauth2-token-preview{font-family:var(--vscode-editor-font-family,'Consolas',monospace);font-size:11px;word-break:break-all;color:var(--vscode-textLink-foreground,#3794ff)}
.oauth2-token-expires{display:block;margin-top:4px;font-size:11px;color:var(--vscode-descriptionForeground,#808080)}
.oauth2-token-error{width:100%;margin-top:8px;padding:8px;background-color:var(--vscode-inputValidation-errorBackground,#5a1d1d);border:1px solid var(--vscode-inputValidation-errorBorder,#be1100);border-radius:4px;color:var(--vscode-errorForeground,#f48771);font-size:12px}
`;
