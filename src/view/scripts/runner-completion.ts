export const RUNNER_COMPLETION_SCRIPT = `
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
  const lower = token.toLowerCase();
  return variableKeys
    .filter((key) => key.toLowerCase().startsWith(lower))
    .map((key) => ({ label: key, insertText: key, detail: 'variable' }));
}

function bodyCompletionProvider(detail) {
  const content = detail.body ? detail.body.content : undefined;
  const parsed = typeof content === 'string' ? parseJsonSafe(content) : content;
  const originalKeys = detail.body ? collectJsonKeys(parsed) : new Set();
  const isGraphql = detail.body && detail.body.type === 'graphql';

  return (text, pos, force) => {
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
    if (isGraphql) {
      snippets.push(
        { label: 'query', insertText: "query Name {\\n  \\n}", detail: 'GraphQL query' },
        { label: 'mutation', insertText: "mutation Name {\\n  \\n}", detail: 'GraphQL mutation' },
        { label: 'subscription', insertText: "subscription Name {\\n  \\n}", detail: 'GraphQL subscription' },
        { label: 'fragment', insertText: 'fragment Name on Type {\\n  \\n}', detail: 'GraphQL fragment' },
        { label: '$variables', insertText: '{"variables": {}}', detail: 'GraphQL variables' },
      );
    }

    const token = context.token.toLowerCase();
    if (!token && !force) return null;
    const items = snippets.filter((item) => item.label.toLowerCase().startsWith(token));
    return items.length ? { start: context.start, end: context.end, items } : null;
  };
}

function scriptCompletionProvider(text, pos, force) {
  const context = getCompletionContext(text, pos);
  if (context.kind === 'variable') {
    const items = variableCompletions(context.token);
    return items.length ? { start: context.start, end: context.end, items } : null;
  }
  if (!context.token && !force) return null;
  const token = context.token.toLowerCase();
  const items = PM_API.filter((item) => {
    const label = item.label.toLowerCase();
    return label.startsWith(token) || label.includes(token);
  });
  return items.length ? { start: context.start, end: context.end, items } : null;
}

function inputCompletionProvider(kind) {
  return (text, pos, force) => {
    const context = getCompletionContext(text, pos);
    if (context.kind === 'variable') {
      const items = variableCompletions(context.token);
      return items.length ? { start: context.start, end: context.end, items } : null;
    }
    if (!context.token && !force) return null;

    let values = [];
    if (kind === 'url') values = ['http://', 'https://', '{{baseUrl}}', '/'];
    else if (kind === 'query-key') values = ['page', 'limit', 'offset', 'sort', 'order', 'filter', 'q', 'search', 'include', 'fields'];
    else if (kind === 'query-value') values = ['true', 'false', '1', '10', '100'];
    else if (kind === 'header-key') values = ['Accept', 'Authorization', 'Cache-Control', 'Content-Type', 'Cookie', 'Origin', 'Referer', 'User-Agent', 'X-Api-Key', 'X-Request-Id', 'If-None-Match', 'Accept-Encoding'];
    else if (kind === 'header-value') values = ['application/json', 'application/xml', 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', 'Bearer ', 'Basic ', 'no-cache', 'gzip'];
    else if (kind === 'variable') values = variableKeys;

    const token = context.token.toLowerCase();
    const items = values
      .filter((value) => value.toLowerCase().startsWith(token))
      .map((value) => ({ label: value, insertText: value, detail: kind }));
    return items.length ? { start: context.start, end: context.end, items } : null;
  };
}

const completionState = { textarea: null, items: [], index: 0, start: 0, end: 0, blurTimer: null };

function hideCompletion() {
  if (completionState.blurTimer) {
    clearTimeout(completionState.blurTimer);
    completionState.blurTimer = null;
  }
  const popup = $('completion-popup');
  if (popup) {
    popup.hidden = true;
    popup.innerHTML = '';
  }
  completionState.textarea = null;
  completionState.items = [];
}

function renderCompletion() {
  const popup = $('completion-popup');
  const textarea = completionState.textarea;
  if (!popup || !textarea) return;
  popup.innerHTML = '';
  completionState.items.forEach((item, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = index === completionState.index ? 'active' : '';
    button.innerHTML = '<strong>' + esc(item.label) + '</strong>' +
      (item.detail ? '<span class="detail">' + esc(item.detail) + '</span>' : '');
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
  popup.style.width = Math.min(Math.max(260, rect.width * 0.7), 720) + 'px';
  popup.hidden = false;
}

function insertCompletion(item) {
  const textarea = completionState.textarea;
  if (!textarea) return;
  const before = textarea.value.slice(0, completionState.start);
  const after = textarea.value.slice(completionState.end);
  textarea.value = before + item.insertText + after;
  const caret = completionState.start + item.insertText.length;
  textarea.focus();
  textarea.setSelectionRange(caret, caret);
  hideCompletion();
}

function updateCompletion(textarea, provider, force) {
  if (completionState.blurTimer) {
    clearTimeout(completionState.blurTimer);
    completionState.blurTimer = null;
  }
  const output = provider(textarea.value, textarea.selectionStart, force);
  if (!output || !output.items.length) {
    hideCompletion();
    return;
  }
  completionState.textarea = textarea;
  completionState.items = output.items.slice(0, 60);
  completionState.index = 0;
  completionState.start = output.start;
  completionState.end = output.end;
  renderCompletion();
}

function attachCompletion(textarea, provider) {
  textarea.addEventListener('input', () => updateCompletion(textarea, provider, false));
  textarea.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === ' ') {
      event.preventDefault();
      updateCompletion(textarea, provider, true);
      return;
    }
    if (completionState.textarea !== textarea) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      completionState.index = (completionState.index + delta + completionState.items.length) % completionState.items.length;
      renderCompletion();
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      if (completionState.items.length) {
        event.preventDefault();
        insertCompletion(completionState.items[completionState.index]);
      }
    } else if (event.key === 'Escape') {
      hideCompletion();
    }
  });
  const onFocus = () => {
    if (completionState.blurTimer) {
      clearTimeout(completionState.blurTimer);
      completionState.blurTimer = null;
    }
    updateCompletion(textarea, provider, true);
  };
  if (textarea.tagName === 'INPUT') {
    textarea.addEventListener('focus', onFocus);
  }
  textarea.addEventListener('focus', () => {
    if (completionState.blurTimer) {
      clearTimeout(completionState.blurTimer);
      completionState.blurTimer = null;
    }
  });
  textarea.addEventListener('blur', () => {
    completionState.blurTimer = setTimeout(() => {
      if (completionState.textarea === textarea && document.activeElement !== textarea) {
        hideCompletion();
      }
    }, 150);
  });
}

`;
