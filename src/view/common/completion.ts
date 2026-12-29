/**
 * Shared browser-side completion engine for the viewer.
 *
 * One implementation of the popup (context detection, providers, rendering,
 * caret-safe insertion, and key handling) is consumed by both the runner page
 * and the standalone editor pages. Keeping a single copy prevents the behaviour
 * drift that previously caused the runner and editor popups to diverge.
 *
 * Safety contract: pressing Enter/Tab only accepts a suggestion after the user
 * has explicitly engaged the popup (Ctrl+Space or an arrow-key selection).
 * An auto-opened popup never intercepts Enter, so typing code cannot be
 * silently rewritten.
 */

import { EXTENSION_COMPLETION_SCRIPT } from './extension-completion';

export const COMPLETION_SCRIPT = `
${EXTENSION_COMPLETION_SCRIPT}
/**
 * Live completion state shared with the extension-compatible template
 * provider and hover provider. The object identity stays stable; only its
 * fields are refreshed after environment/collection/global/session changes.
 */
const HF_COMPLETION = window.HttpForgeCompletion || {};
const HF_TEMPLATE_STATE = {
  resolvedEnvironment: null,
  collectionVariables: {},
  globalVariables: {},
  sessionVariables: {},
};
window.__httpForgeTemplateState = HF_TEMPLATE_STATE;
function currentHttpForgeTemplateState() {
  if (typeof window.getTemplateState === 'function') {
    try { return window.getTemplateState() || HF_TEMPLATE_STATE; } catch (error) { /* fall through */ }
  }
  return HF_TEMPLATE_STATE;
}
// A live view so Monaco providers observe a page's getTemplateState override
// (environment/collection/folder/suite editors expose different scopes).
const HF_MONACO_TEMPLATE_STATE = {
  get resolvedEnvironment() { return currentHttpForgeTemplateState().resolvedEnvironment; },
  get collectionVariables() { return currentHttpForgeTemplateState().collectionVariables || {}; },
  get globalVariables() { return currentHttpForgeTemplateState().globalVariables || {}; },
  get sessionVariables() { return currentHttpForgeTemplateState().sessionVariables || {}; },
};
if (typeof window.getTemplateState !== 'function') {
  window.getTemplateState = () => HF_TEMPLATE_STATE;
}

function installHttpForgeMonacoCompletions() {
  if (window.__httpForgeMonacoInstalled) return;
  const monaco = window.monaco;
  if (!monaco || !monaco.languages || typeof HF_COMPLETION.registerScriptCompletionProviders !== 'function') return;
  window.__httpForgeMonacoInstalled = true;
  try {
    if (typeof HF_COMPLETION.registerGraphQLLanguage === 'function') {
      HF_COMPLETION.registerGraphQLLanguage(monaco);
    }
  } catch (error) { console.warn('[http-forge] GraphQL language registration failed:', error); }
  try {
    if (typeof HF_COMPLETION.registerTemplateCompletionProviders === 'function') {
      HF_COMPLETION.registerTemplateCompletionProviders(HF_MONACO_TEMPLATE_STATE);
    }
  } catch (error) { console.warn('[http-forge] Template completion registration failed:', error); }
  try {
    if (typeof HF_COMPLETION.registerTemplateHoverProviders === 'function') {
      HF_COMPLETION.registerTemplateHoverProviders(HF_MONACO_TEMPLATE_STATE);
    }
  } catch (error) { console.warn('[http-forge] Template hover registration failed:', error); }
  try {
    if (typeof HF_COMPLETION.registerScriptCompletionProviders === 'function') {
      HF_COMPLETION.registerScriptCompletionProviders();
    }
  } catch (error) { console.warn('[http-forge] Script completion registration failed:', error); }
  try {
    if (typeof HF_COMPLETION.registerHttpForgeGraphQLCompletionProvider === 'function') {
      HF_COMPLETION.registerHttpForgeGraphQLCompletionProvider();
    }
  } catch (error) { console.warn('[http-forge] GraphQL completion registration failed:', error); }
}
window.__installHttpForgeMonacoCompletions = installHttpForgeMonacoCompletions;

let httpForgeCompletionRequestSeq = 0;
async function refreshHttpForgeCompletionState(collectionId) {
  if (collectionId !== undefined) window.__forgeCompletionCollectionId = collectionId || '';
  const id = window.__forgeCompletionCollectionId || '';
  const url = '/api/variables' + (id ? '?collectionId=' + encodeURIComponent(id) : '');
  const sequence = ++httpForgeCompletionRequestSeq;
  const response = await fetch(url);
  const data = await response.json().catch(() => ({ error: response.statusText }));
  if (!response.ok) throw new Error(data.error || response.statusText);
  // Ignore a slower response for an older page/collection context.
  if (sequence !== httpForgeCompletionRequestSeq) return data;
  HF_TEMPLATE_STATE.resolvedEnvironment = data.resolvedEnvironment || null;
  HF_TEMPLATE_STATE.collectionVariables = data.collectionVariables || {};
  HF_TEMPLATE_STATE.globalVariables = data.globalVariables || {};
  HF_TEMPLATE_STATE.sessionVariables = data.sessionVariables || {};
  window.__forgeVariableKeys = Array.isArray(data.variables) ? data.variables : [];
  if (typeof HF_COMPLETION.refreshTemplateInputTitles === 'function') {
    try { HF_COMPLETION.refreshTemplateInputTitles(); } catch (error) { /* ignore */ }
  }
  return data;
}
window.refreshHttpForgeCompletionState = refreshHttpForgeCompletionState;

function initHttpForgeTemplateInputAutocomplete() {
  if (window.__httpForgeTemplateInputInitialized) return;
  if (typeof HF_COMPLETION.initTemplateInputAutocomplete !== 'function') return;
  window.__httpForgeTemplateInputInitialized = true;
  try {
    HF_COMPLETION.initTemplateInputAutocomplete(() => currentHttpForgeTemplateState() || {});
  } catch (error) { /* ignore */ }
}
if (document.body) initHttpForgeTemplateInputAutocomplete();
else document.addEventListener('DOMContentLoaded', initHttpForgeTemplateInputAutocomplete, { once: true });

document.addEventListener('monaco-ready', installHttpForgeMonacoCompletions);
if (window.__monacoReady) installHttpForgeMonacoCompletions();

const PM_API = [
  { label: 'pm.test', insertText: "pm.test('name', () => {\\n  \\n});", detail: 'assertion block' },
  { label: 'pm.expect', insertText: 'pm.expect(', detail: 'assertion expression' },
  { label: 'pm.response', insertText: 'pm.response', detail: 'response object' },
  { label: 'pm.response.to.have.status', insertText: 'pm.response.to.have.status(200)', detail: 'status assertion' },
  { label: 'pm.response.json()', insertText: 'pm.response.json()', detail: 'parsed response body' },
  { label: 'pm.response.text()', insertText: 'pm.response.text()', detail: 'raw response body' },
  { label: 'pm.response.headers.get', insertText: "pm.response.headers.get('Content-Type')", detail: 'response header' },
  { label: 'pm.environment.get', insertText: "pm.environment.get('name')", detail: 'environment value' },
  { label: 'pm.environment.set', insertText: "pm.environment.set('name', value)", detail: 'set environment value' },
  { label: 'pm.variables.get', insertText: "pm.variables.get('name')", detail: 'local variable' },
  { label: 'pm.variables.set', insertText: "pm.variables.set('name', value)", detail: 'set local variable' },
  { label: 'pm.collectionVariables.get', insertText: "pm.collectionVariables.get('name')", detail: 'collection variable' },
  { label: 'pm.globals.get', insertText: "pm.globals.get('name')", detail: 'global variable' },
  { label: 'pm.request', insertText: 'pm.request', detail: 'request object' },
  { label: 'pm.sendRequest', insertText: "pm.sendRequest({ url: '', method: 'GET' }, (error, response) => {\\n  \\n});", detail: 'send an auxiliary request' },
  { label: 'pm.execution.setNextRequest', insertText: "pm.execution.setNextRequest('request name')", detail: 'flow control' },
  { label: 'console.log', insertText: 'console.log()', detail: 'log' },
  { label: 'JSON.parse', insertText: 'JSON.parse()', detail: 'parse JSON' },
  { label: 'JSON.stringify', insertText: 'JSON.stringify()', detail: 'stringify JSON' },
  { label: 'Object.keys', insertText: 'Object.keys()', detail: 'object keys' },
  { label: 'Array.isArray', insertText: 'Array.isArray()', detail: 'array check' },
  { label: 'require', insertText: "require('')", detail: 'load a module' },
];

function parseJsonSafe(text) {
  try { return JSON.parse(text); } catch (error) { return undefined; }
}

function collectJsonKeys(value, out) {
  out = out || new Set();
  if (Array.isArray(value)) value.forEach((entry) => collectJsonKeys(entry, out));
  else if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      out.add(key);
      collectJsonKeys(value[key], out);
    }
  }
  return out;
}

function completionVariableKeys() {
  return Array.isArray(window.__forgeVariableKeys) ? window.__forgeVariableKeys : [];
}

function getCompletionContext(text, pos) {
  const before = text.slice(0, pos);
  const open = before.lastIndexOf('{{');
  const close = before.lastIndexOf('}}');
  if (open > close && pos - open <= 80) {
    return { kind: 'variable', start: open + 2, end: pos, token: before.slice(open + 2) };
  }
  const match = before.match(/[A-Za-z0-9_$.]*$/);
  const token = match ? match[0] : '';
  return { kind: 'word', start: pos - token.length, end: pos, token };
}

function jsonKeyContext(text, pos) {
  const before = text.slice(0, pos);
  const quote = before.lastIndexOf('"');
  if (quote === -1) return null;
  const quoteCount = before.split('"').length - 1;
  if (quoteCount % 2 === 0) return null;
  const prior = before.slice(0, quote).trimEnd();
  if (!prior.endsWith('{') && !prior.endsWith(',')) return null;
  return { start: quote + 1, end: pos, token: before.slice(quote + 1) };
}

function variableCompletions(token) {
  const lower = (token || '').toLowerCase();
  return completionVariableKeys()
    .filter((key) => key.toLowerCase().startsWith(lower))
    .map((key) => ({ label: key, insertText: key, detail: 'variable' }));
}

function isInsideTemplate(text, pos) {
  const before = text.slice(0, pos);
  const open = before.lastIndexOf('{{');
  return open !== -1 && open > before.lastIndexOf('}}');
}

function snippetTextToPlain(value) {
  return String(value ?? '')
    .replace(/\\$\\{\\d+:([^}]*)\\}/g, '$1')
    .replace(/\\$\\{\\d+\\}/g, '')
    .replace(/\\$0/g, '');
}

function templatePopupProvider(text, pos) {
  if (typeof HF_COMPLETION.getTemplateSuggestions !== 'function') return null;
  const before = text.slice(0, pos);
  const result = HF_COMPLETION.getTemplateSuggestions(currentHttpForgeTemplateState(), before);
  if (!result || !Array.isArray(result.suggestions) || !result.suggestions.length) return null;
  const replaceLength = result.replaceLength || 0;
  const typed = before.slice(Math.max(0, before.length - replaceLength)).toLowerCase();
  const items = result.suggestions
    .filter((suggestion) => !typed || String(suggestion.label || '').toLowerCase().startsWith(typed))
    .map((suggestion) => ({
      label: suggestion.label,
      insertText: suggestion.insertText || suggestion.label,
      detail: suggestion.detail || '',
      documentation: suggestion.documentation,
      env: suggestion.env || (suggestion.kind === 'variable' ? 'variable' : suggestion.kind || ''),
      value: suggestion.value != null ? suggestion.value : '',
      kind: suggestion.kind,
      snippet: !!suggestion.snippet,
      template: true,
    }));
  if (!items.length) return null;
  return { start: pos - replaceLength, end: pos, items };
}

function bodyCompletionProvider(detail) {
  const content = detail.body ? detail.body.content : undefined;
  const parsed = typeof content === 'string' ? parseJsonSafe(content) : content;
  const originalKeys = detail.body ? collectJsonKeys(parsed) : new Set();
  const format = detail.body && detail.body.format
    ? detail.body.format
    : 'json';

  return (text, pos, force) => {
    const template = templatePopupProvider(text, pos);
    if (template) return template;
    if (isInsideTemplate(text, pos)) return null;
    if (format === 'javascript') return scriptCompletionProvider(text, pos, force);
    if (format !== 'json') return null;
    const context = getCompletionContext(text, pos);
    if (context.kind === 'variable') {
      const items = variableCompletions(context.token);
      return items.length ? { start: context.start, end: context.end, items } : null;
    }

    const keyContext = jsonKeyContext(text, pos);
    if (keyContext) {
      const items = [...originalKeys]
        .filter((key) => key.startsWith(keyContext.token))
        .map((key) => ({ label: key, insertText: key, detail: 'JSON key' }));
      if (items.length) return { start: keyContext.start, end: keyContext.end, items };
    }

    const snippets = [
      { label: '{}', insertText: '{}', detail: 'object' },
      { label: '[]', insertText: '[]', detail: 'array' },
      { label: 'true', insertText: 'true', detail: 'boolean' },
      { label: 'false', insertText: 'false', detail: 'boolean' },
      { label: 'null', insertText: 'null', detail: 'null' },
      { label: '"key": "value"', insertText: '"key": "value"', detail: 'property' },
    ];
    const token = context.token.toLowerCase();
    if (!token && !force) return null;
    const items = snippets.filter((item) => item.label.toLowerCase().startsWith(token));
    return items.length ? { start: context.start, end: context.end, items } : null;
  };
}

function scriptCompletionProvider(text, pos, force) {
  const template = templatePopupProvider(text, pos);
  if (template) return template;
  if (isInsideTemplate(text, pos)) return null;
  if (typeof HF_COMPLETION.getScriptRawSuggestions !== 'function') return null;

  const before = text.slice(0, pos);
  const lineStart = before.lastIndexOf('\\n') + 1;
  const lineText = before.slice(lineStart);
  const raw = HF_COMPLETION.getScriptRawSuggestions(lineText);
  if (!raw || !Array.isArray(raw.suggestions) || !raw.suggestions.length) return null;
  const token = lineText.slice(Math.max(0, lineText.length - (raw.replaceLength || 0))).toLowerCase();
  const items = raw.suggestions
    .filter((suggestion) => !token || String(suggestion.label || '').toLowerCase().startsWith(token))
    .map((suggestion) => ({
      label: suggestion.label,
      insertText: snippetTextToPlain(suggestion.insertText),
      detail: suggestion.detail || '',
      documentation: suggestion.documentation,
      kind: suggestion.kind,
      snippet: !!suggestion.snippet,
    }));
  if (!items.length) return null;
  return { start: pos - (raw.replaceLength || 0), end: pos, items };
}

function graphqlCompletionProvider() {
  return (text, pos) => {
    if (typeof HF_COMPLETION.getHttpForgeGraphQLCompletions !== 'function') return null;
    if (typeof HF_COMPLETION.getHttpForgeGraphQLSchema !== 'function' || !HF_COMPLETION.getHttpForgeGraphQLSchema()) return null;
    const rawItems = HF_COMPLETION.getHttpForgeGraphQLCompletions(text, pos);
    if (!rawItems || !rawItems.length) return null;
    const before = text.slice(0, pos);
    const prefixMatch = before.match(/([a-zA-Z_]\\w*)$/);
    const prefixLength = prefixMatch ? prefixMatch[1].length : 0;
    const items = rawItems.map((item) => ({
      label: item.label,
      insertText: snippetTextToPlain(item.insertText || item.label),
      detail: item.detail || '',
      documentation: item.description ? { value: item.description } : undefined,
      kind: item.kind,
      snippet: !!(item.insertText && item.insertText.includes('$')),
      sortText: String(item.sortOrder == null ? 0 : item.sortOrder).padStart(4, '0'),
    }));
    return { start: pos - prefixLength, end: pos, items };
  };
}

function inputCompletionProvider(kind) {
  return (text, pos, force) => {
    // Plain inputs are handled by the extension's template autocomplete
    // dropdown (including hover titles and brace auto-closing).
    if (isInsideTemplate(text, pos)) return null;
    const context = getCompletionContext(text, pos);
    if (!context.token && !force) return null;

    let values = [];
    if (kind === 'url') values = ['http://', 'https://', '{{baseUrl}}', '/'];
    else if (kind === 'query-key') values = ['page', 'limit', 'offset', 'sort', 'order', 'filter', 'q', 'search', 'include', 'fields'];
    else if (kind === 'query-value') values = ['true', 'false', '1', '10', '100'];
    else if (kind === 'header-key') values = ['Accept', 'Authorization', 'Cache-Control', 'Content-Type', 'Cookie', 'Origin', 'Referer', 'User-Agent', 'X-Api-Key', 'X-Request-Id', 'If-None-Match', 'Accept-Encoding'];
    else if (kind === 'header-value') values = ['application/json', 'application/xml', 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', 'Bearer ', 'Basic ', 'no-cache', 'gzip'];
    else if (kind === 'variable') values = completionVariableKeys();

    const token = context.token.toLowerCase();
    const items = values
      .filter((value) => value.toLowerCase().startsWith(token))
      .map((value) => ({ label: value, insertText: value, detail: kind }));
    return items.length ? { start: context.start, end: context.end, items } : null;
  };
}

const completionState = { textarea: null, items: [], index: 0, start: 0, end: 0, blurTimer: null, acceptable: false, justInserted: false };

function completionEsc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}

function hideCompletion() {
  if (completionState.blurTimer) {
    clearTimeout(completionState.blurTimer);
    completionState.blurTimer = null;
  }
  const popup = document.getElementById('completion-popup');
  if (popup) {
    popup.hidden = true;
    popup.innerHTML = '';
  }
  completionState.textarea = null;
  completionState.items = [];
  completionState.acceptable = false;
}

function renderCompletion() {
  const popup = document.getElementById('completion-popup');
  const textarea = completionState.textarea;
  if (!popup || !textarea) return;
  popup.innerHTML = '';
  completionState.items.forEach((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = index === completionState.index ? 'active' : '';
    button.innerHTML = '<strong>' + completionEsc(item.label) + '</strong>' +
      (item.detail ? '<span class="detail">' + completionEsc(item.detail) + '</span>' : '');
    if (item.documentation && item.documentation.value) button.title = item.documentation.value;
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
      if (completionState.blurTimer) {
        clearTimeout(completionState.blurTimer);
        completionState.blurTimer = null;
      }
      insertCompletion(item);
    });
    popup.appendChild(button);
  });
  const rect = textarea.getBoundingClientRect();
  popup.style.left = Math.max(8, rect.left + window.scrollX) + 'px';
  popup.style.top = (rect.bottom + 260 > window.innerHeight
    ? Math.max(8, rect.top + window.scrollY - 260)
    : rect.bottom + window.scrollY + 4) + 'px';
  popup.style.width = Math.min(Math.max(240, rect.width * 0.7), 720) + 'px';
  popup.hidden = false;
}

function insertCompletion(item) {
  const textarea = completionState.textarea;
  if (!textarea) return;
  const before = textarea.value.slice(0, completionState.start);
  const after = textarea.value.slice(completionState.end);
  let inserted = item.template ? String(item.insertText ?? '') : snippetTextToPlain(item.insertText);
  let newValue = before + inserted + after;
  const caret = completionState.start + inserted.length;
  // The plain-input template autocomplete always leaves the caret inside
  // {{...}}, appending the closing braces when the user has not typed them.
  if (item.template) {
    const afterInserted = newValue.slice(caret);
    if (!afterInserted.startsWith('}}')) {
      newValue = newValue.slice(0, caret) + '}}' + newValue.slice(caret);
    }
  }
  textarea.value = newValue;
  textarea.focus();
  textarea.setSelectionRange(caret, caret);
  completionState.justInserted = true;
  hideCompletion();
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

function updateCompletion(textarea, provider, force, acceptable) {
  if (completionState.blurTimer) {
    clearTimeout(completionState.blurTimer);
    completionState.blurTimer = null;
  }
  const output = provider(textarea.value, textarea.selectionStart, force);
  if (!output || !output.items || !output.items.length) {
    hideCompletion();
    return;
  }
  completionState.textarea = textarea;
  const isTemplate = output.items.some((item) => item && item.template);
  completionState.items = output.items.slice(0, isTemplate ? 12 : 60);
  completionState.index = 0;
  completionState.start = output.start;
  completionState.end = output.end;
  completionState.acceptable = !!acceptable;
  renderCompletion();
}

function attachCompletion(textarea, provider) {
  textarea.addEventListener('input', () => {
    if (completionState.justInserted) {
      completionState.justInserted = false;
      return;
    }
    updateCompletion(textarea, provider, false, false);
  });
  textarea.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === ' ') {
      event.preventDefault();
      updateCompletion(textarea, provider, true, true);
      return;
    }
    if (completionState.textarea !== textarea) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      completionState.index = (completionState.index + delta + completionState.items.length) % completionState.items.length;
      completionState.acceptable = true;
      renderCompletion();
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      // Only accept after explicit engagement; otherwise Enter must insert a
      // newline (auto-opened popups previously rewrote the user's code).
      if (completionState.acceptable && completionState.items.length) {
        event.preventDefault();
        insertCompletion(completionState.items[completionState.index]);
      }
    } else if (event.key === 'Escape') {
      hideCompletion();
    }
  });
  if (textarea.tagName === 'INPUT') {
    textarea.addEventListener('focus', () => {
      if (completionState.blurTimer) {
        clearTimeout(completionState.blurTimer);
        completionState.blurTimer = null;
      }
      updateCompletion(textarea, provider, true, false);
    });
  }
  textarea.addEventListener('blur', () => {
    completionState.blurTimer = setTimeout(() => {
      if (completionState.textarea === textarea && document.activeElement !== textarea) {
        hideCompletion();
      }
    }, 150);
  });
}
`;
