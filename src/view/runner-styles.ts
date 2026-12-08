export const RUNNER_STYLES = `
:root{color-scheme:light dark;--line:#8884;--bg:#8881;--accent:#2563eb;--ok:#15803d;--bad:#b91c1c;--warn:#a16207}
*{box-sizing:border-box}body{font-family:system-ui,-apple-system,Segoe UI,sans-serif;margin:0;line-height:1.5}
header{display:flex;gap:1rem;align-items:center;justify-content:space-between;padding:.7rem 1.2rem;border-bottom:1px solid var(--line);position:sticky;top:0;background:Canvas;z-index:2}
header .brand{font-weight:700}header .muted,.muted{color:#777;font-size:.9rem}
header .env{display:flex;gap:.4rem;align-items:center;font-size:.9rem}
.layout{display:grid;grid-template-columns:300px minmax(0,1fr);min-height:calc(100vh - 53px)}
aside{border-right:1px solid var(--line);padding:.8rem;overflow:auto;max-height:calc(100vh - 53px)}
aside input{width:100%;padding:.45rem .6rem;font:inherit;margin-bottom:.6rem}
.manage{margin-bottom:.7rem;font-size:.85rem}.manage summary{cursor:pointer;color:#777;margin-bottom:.4rem}
.manage-actions{display:flex;flex-wrap:wrap;gap:.3rem}.manage-actions button{font-size:.78rem;padding:.28rem .45rem}
.manage select{width:100%;margin-bottom:.35rem}.run-output{max-height:220px;font-size:.72rem;background:var(--bg);padding:.5rem;border-radius:.3rem;overflow:auto;white-space:pre-wrap}
.tree-section{margin-bottom:.9rem}
.tree-header{display:flex;justify-content:space-between;align-items:center;font-weight:600;font-size:.82rem;text-transform:uppercase;letter-spacing:.03em;color:#666;padding:.2rem 0;border-bottom:1px solid var(--line)}
.tree-actions{display:flex;gap:.15rem}.tree-actions button{padding:.1rem .3rem;font-size:.9rem;border:0;background:none}
.tree{list-style:none;margin:.25rem 0;padding:0;font-size:.86rem}.tree ul{list-style:none;margin:0;padding-left:12px}
.tree-row{display:flex;align-items:center;gap:.3rem;padding:.18rem .3rem;border-radius:.25rem;cursor:pointer}
.tree-row:hover{background:var(--bg)}.tree-row.selected{background:var(--bg);outline:1px solid var(--line)}
.tree-twisty{width:1rem;text-align:center;color:#777;flex:0 0 auto}.tree-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tree-badge{margin-left:auto;font-size:.7rem;color:#777}
.tree-actions-bar{display:flex;gap:.25rem;flex-wrap:wrap;margin-top:.25rem}.tree-actions-bar button{font-size:.72rem;padding:.22rem .4rem}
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
#save-status{min-height:1.2em;margin:.2rem 0 .6rem}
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
@media(max-width:820px){.layout{grid-template-columns:1fr}aside{max-height:35vh;border-right:0;border-bottom:1px solid var(--line)}}
`;
