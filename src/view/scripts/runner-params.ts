export const RUNNER_PARAMS_SCRIPT = `
const PARAM_TYPES = ['string', 'integer', 'number', 'boolean', 'array'];
const PARAM_FORMAT_SUGGESTIONS = ['date-time', 'date', 'time', 'email', 'uri', 'uuid', 'hostname', 'ipv4', 'ipv6', 'byte', 'binary', 'password', 'int32', 'int64', 'float', 'double'];

function ensureParamFormatDatalist() {
  if (document.getElementById('format-suggestions')) return;
  const list = document.createElement('datalist');
  list.id = 'format-suggestions';
  for (const value of PARAM_FORMAT_SUGGESTIONS) {
    const option = document.createElement('option');
    option.value = value;
    list.appendChild(option);
  }
  document.body.appendChild(list);
}
ensureParamFormatDatalist();

function paramMetaHasContent(meta) {
  if (!meta) return false;
  return Boolean(meta.type || meta.required || meta.description || meta.format ||
    (meta.enum && meta.enum.length > 0) || meta.deprecated || meta.nullable ||
    meta.pattern || meta.minLength !== undefined || meta.maxLength !== undefined ||
    meta.minimum !== undefined || meta.maximum !== undefined ||
    meta.exclusiveMinimum !== undefined || meta.exclusiveMaximum !== undefined ||
    meta.multipleOf !== undefined || meta.minItems !== undefined || meta.maxItems !== undefined ||
    meta.uniqueItems || (meta.oneOf && meta.oneOf.length > 0));
}

function paramVariantSummary(variant) {
  if (!variant) return '<i>empty</i>';
  const parts = [];
  if (variant.type) parts.push('<b>type:</b> ' + esc(variant.type));
  if (variant.format) parts.push('<b>format:</b> ' + esc(variant.format));
  if (variant.nullable) parts.push('<b>nullable</b>');
  if (variant.pattern) parts.push('<b>pattern:</b> <code>' + esc(variant.pattern) + '</code>');
  if (variant.minimum !== undefined) parts.push('<b>min' + (variant.exclusiveMinimum ? ' (excl)' : '') + ':</b> ' + esc(variant.minimum));
  if (variant.maximum !== undefined) parts.push('<b>max' + (variant.exclusiveMaximum ? ' (excl)' : '') + ':</b> ' + esc(variant.maximum));
  if (variant.multipleOf !== undefined) parts.push('<b>multipleOf:</b> ' + esc(variant.multipleOf));
  if (variant.minLength !== undefined) parts.push('<b>minLen:</b> ' + esc(variant.minLength));
  if (variant.maxLength !== undefined) parts.push('<b>maxLen:</b> ' + esc(variant.maxLength));
  if (variant.minItems !== undefined) parts.push('<b>minItems:</b> ' + esc(variant.minItems));
  if (variant.maxItems !== undefined) parts.push('<b>maxItems:</b> ' + esc(variant.maxItems));
  if (variant.uniqueItems) parts.push('<b>uniqueItems</b>');
  if (variant.enum && variant.enum.length > 0) parts.push('<b>enum:</b> [' + variant.enum.map(function(value) { return esc(value); }).join(', ') + ']');
  return parts.length > 0 ? parts.join(', ') : '<i>empty</i>';
}

function paramVariantsHtml(oneOf) {
  let html = '';
  (oneOf || []).forEach(function(variant, index) {
    html += '<div class="oneof-variant-item" data-index="' + index + '" title="Click to load into fields above">' +
      '<span class="oneof-variant-label">Variant ' + (index + 1) + ':</span>' +
      '<span class="oneof-variant-summary">' + paramVariantSummary(variant) + '</span>' +
      '<button class="oneof-remove-btn icon-btn" type="button" title="Remove variant">×</button>' +
      '</div>';
  });
  return html;
}

function paramEnumTag(value) {
  const tag = document.createElement('span');
  tag.className = 'enum-tag';
  tag.dataset.value = value;
  tag.appendChild(document.createTextNode(value));
  const remove = document.createElement('span');
  remove.className = 'remove-enum';
  remove.title = 'Remove';
  remove.textContent = '×';
  tag.appendChild(remove);
  return tag;
}

function paramBuildMetaDetailHtml(meta) {
  meta = meta || {};
  let typeOptions = '';
  if (meta.type && PARAM_TYPES.indexOf(meta.type) === -1) {
    typeOptions += '<option value="' + esc(meta.type) + '" selected>' + esc(meta.type) + '</option>';
  }
  PARAM_TYPES.forEach(function(type) {
    typeOptions += '<option value="' + type + '"' + (meta.type === type ? ' selected' : '') + '>' + type + '</option>';
  });
  let enumTags = '';
  (meta.enum || []).forEach(function(value) {
    enumTags += '<span class="enum-tag" data-value="' + esc(value) + '">' + esc(value) +
      '<span class="remove-enum" title="Remove">×</span></span>';
  });
  const type = meta.type || '';
  const isString = type === 'string';
  const isNumeric = type === 'integer' || type === 'number';
  const isArray = type === 'array';
  const stringStyle = isString ? '' : ' style="display:none"';
  const numericStyle = isNumeric ? '' : ' style="display:none"';
  const arrayStyle = isArray ? '' : ' style="display:none"';
  const hintStyle = type ? ' style="display:none"' : '';

  return '<div class="meta-section meta-section-parameter">' +
      '<label class="section-label">Parameter</label>' +
      '<div class="meta-field full-width"><label>Description</label>' +
        '<textarea class="meta-description" placeholder="Parameter description" rows="1">' + esc(meta.description || '') + '</textarea>' +
      '</div>' +
      '<div class="meta-toggles">' +
        '<label class="meta-toggle-label"><input type="checkbox" class="meta-required"' + (meta.required ? ' checked' : '') + '> Required</label>' +
        '<label class="meta-toggle-label"><input type="checkbox" class="meta-deprecated"' + (meta.deprecated ? ' checked' : '') + '> Deprecated</label>' +
      '</div>' +
    '</div>' +
    '<div class="meta-section meta-section-schema">' +
      '<label class="section-label">Schema</label>' +
      '<div class="schema-type-row">' +
        '<div class="meta-field"><label>Type</label><select class="meta-type"><option value="">—</option>' + typeOptions + '</select></div>' +
        '<div class="meta-field"><label>Format</label><input type="text" class="meta-format" placeholder="e.g. date-time, int32" value="' + esc(meta.format || '') + '" list="format-suggestions"></div>' +
        '<label class="meta-toggle-label nullable-toggle"><input type="checkbox" class="meta-nullable"' + (meta.nullable ? ' checked' : '') + '> Nullable</label>' +
      '</div>' +
      '<div class="enum-editor">' +
        '<label class="section-sublabel">Enum Values</label>' +
        '<div class="enum-tags">' + enumTags + '</div>' +
        '<div class="enum-input-row"><input type="text" class="enum-new-value" placeholder="Add enum value"><button class="enum-add-btn" type="button">+</button></div>' +
      '</div>' +
      '<div class="constraint-type-hint"' + hintStyle + '><span>Select a type to configure constraints</span></div>' +
      '<div class="constraint-group constraint-group-string"' + stringStyle + '>' +
        '<label class="group-label">String</label>' +
        '<div class="meta-field full-width"><label>Pattern</label><input type="text" class="meta-pattern" placeholder="e.g. ^[a-z]+$" value="' + esc(meta.pattern || '') + '"></div>' +
        '<div class="constraint-fields-grid two-col">' +
          '<div class="meta-field"><label>Min Length</label><input type="number" class="meta-min-length" placeholder="—" value="' + (meta.minLength !== undefined ? meta.minLength : '') + '" min="0"></div>' +
          '<div class="meta-field"><label>Max Length</label><input type="number" class="meta-max-length" placeholder="—" value="' + (meta.maxLength !== undefined ? meta.maxLength : '') + '" min="0"></div>' +
        '</div>' +
      '</div>' +
      '<div class="constraint-group constraint-group-numeric"' + numericStyle + '>' +
        '<label class="group-label">Numeric</label>' +
        '<div class="constraint-inline-pairs">' +
          '<div class="constraint-inline-pair">' +
            '<div class="meta-field"><label>Minimum</label><input type="number" class="meta-minimum" placeholder="—" value="' + (meta.minimum !== undefined ? meta.minimum : '') + '"></div>' +
            '<label class="meta-toggle-label inline-toggle"><input type="checkbox" class="meta-exclusive-minimum"' + (meta.exclusiveMinimum ? ' checked' : '') + '> Exclusive</label>' +
          '</div>' +
          '<div class="constraint-inline-pair">' +
            '<div class="meta-field"><label>Maximum</label><input type="number" class="meta-maximum" placeholder="—" value="' + (meta.maximum !== undefined ? meta.maximum : '') + '"></div>' +
            '<label class="meta-toggle-label inline-toggle"><input type="checkbox" class="meta-exclusive-maximum"' + (meta.exclusiveMaximum ? ' checked' : '') + '> Exclusive</label>' +
          '</div>' +
        '</div>' +
        '<div class="meta-field" style="max-width:140px"><label>Multiple Of</label><input type="number" class="meta-multiple-of" placeholder="—" value="' + (meta.multipleOf !== undefined ? meta.multipleOf : '') + '" min="0"></div>' +
      '</div>' +
      '<div class="constraint-group constraint-group-array"' + arrayStyle + '>' +
        '<label class="group-label">Array</label>' +
        '<div class="constraint-inline-pairs">' +
          '<div class="meta-field"><label>Min Items</label><input type="number" class="meta-min-items" placeholder="—" value="' + (meta.minItems !== undefined ? meta.minItems : '') + '" min="0"></div>' +
          '<div class="meta-field"><label>Max Items</label><input type="number" class="meta-max-items" placeholder="—" value="' + (meta.maxItems !== undefined ? meta.maxItems : '') + '" min="0"></div>' +
          '<label class="meta-toggle-label inline-toggle" style="align-self:flex-end;padding-bottom:3px"><input type="checkbox" class="meta-unique-items"' + (meta.uniqueItems ? ' checked' : '') + '> Unique Items</label>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="meta-section meta-section-variants">' +
      '<label class="section-label">Variants (oneOf)</label>' +
      '<div class="oneof-variants-list">' + paramVariantsHtml(meta.oneOf) + '</div>' +
      '<button class="oneof-add-btn" type="button">+ Add Current as Variant</button>' +
    '</div>';
}

function paramReadMetaFromPanel(detail, existing) {
  const meta = {};
  const typeEl = detail.querySelector('.meta-type');
  if (typeEl && typeEl.value) meta.type = typeEl.value;
  const formatEl = detail.querySelector('.meta-format');
  if (formatEl && formatEl.value.trim()) meta.format = formatEl.value.trim();
  const descriptionEl = detail.querySelector('.meta-description');
  if (descriptionEl && descriptionEl.value.trim()) meta.description = descriptionEl.value.trim();
  if (detail.querySelector('.meta-required')?.checked) meta.required = true;
  if (detail.querySelector('.meta-deprecated')?.checked) meta.deprecated = true;
  if (detail.querySelector('.meta-nullable')?.checked) meta.nullable = true;

  const enumValues = [];
  detail.querySelectorAll('.enum-tag').forEach(function(tag) {
    const value = tag.dataset.value !== undefined ? tag.dataset.value : '';
    if (value) enumValues.push(value);
  });
  if (enumValues.length > 0) meta.enum = enumValues;

  const patternEl = detail.querySelector('.meta-pattern');
  if (patternEl && patternEl.value.trim()) meta.pattern = patternEl.value.trim();
  const readNumber = function(selector) {
    const el = detail.querySelector(selector);
    if (!el || el.value === '' || el.value === null || el.value === undefined) return undefined;
    const value = Number(el.value);
    return Number.isFinite(value) ? value : undefined;
  };
  const numericFields = [
    ['minLength', '.meta-min-length'],
    ['maxLength', '.meta-max-length'],
    ['minimum', '.meta-minimum'],
    ['maximum', '.meta-maximum'],
    ['multipleOf', '.meta-multiple-of'],
    ['minItems', '.meta-min-items'],
    ['maxItems', '.meta-max-items'],
  ];
  numericFields.forEach(function(item) {
    const value = readNumber(item[1]);
    if (value !== undefined) meta[item[0]] = value;
  });
  if (detail.querySelector('.meta-exclusive-minimum')?.checked) meta.exclusiveMinimum = true;
  if (detail.querySelector('.meta-exclusive-maximum')?.checked) meta.exclusiveMaximum = true;
  if (detail.querySelector('.meta-unique-items')?.checked) meta.uniqueItems = true;
  if (existing && Array.isArray(existing.oneOf) && existing.oneOf.length > 0) meta.oneOf = existing.oneOf;
  return meta;
}

function paramComboboxOptions(dropdown, options) {
  dropdown.innerHTML = '';
  for (const value of options) {
    const option = document.createElement('div');
    option.className = 'combobox-option';
    option.dataset.value = value;
    option.textContent = value;
    dropdown.appendChild(option);
  }
}

function paramUpdateComboboxOptions(container, options) {
  const dropdown = container.querySelector('.combobox-dropdown');
  if (dropdown) paramComboboxOptions(dropdown, options);
}

function paramAttachComboboxBehavior(row, container) {
  if (!container || container.__comboboxWired) return;
  container.__comboboxWired = true;
  const input = container.querySelector('input.value');
  const dropdown = container.querySelector('.combobox-dropdown');
  if (!input || !dropdown) return;
  let highlightIndex = -1;
  const visibleOptions = function() {
    return Array.prototype.slice.call(dropdown.querySelectorAll('.combobox-option:not(.hidden-opt)'));
  };
  const updateHighlight = function() {
    visibleOptions().forEach(function(option, index) {
      option.classList.toggle('highlighted', index === highlightIndex);
    });
  };
  const filterOptions = function() {
    const value = input.value.toLowerCase();
    dropdown.querySelectorAll('.combobox-option').forEach(function(option) {
      const match = !value || String(option.dataset.value || '').toLowerCase().includes(value);
      option.classList.toggle('hidden-opt', !match);
      option.style.display = match ? '' : 'none';
    });
    highlightIndex = -1;
    updateHighlight();
  };
  const showDropdown = function() {
    filterOptions();
    dropdown.classList.remove('hidden');
  };
  const hideDropdown = function() {
    dropdown.classList.add('hidden');
    highlightIndex = -1;
  };
  const selectOption = function(value) {
    input.value = value;
    hideDropdown();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  input.addEventListener('focus', showDropdown);
  input.addEventListener('input', showDropdown);
  input.addEventListener('blur', function() { setTimeout(hideDropdown, 150); });
  input.addEventListener('keydown', function(event) {
    const options = visibleOptions();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (dropdown.classList.contains('hidden')) showDropdown();
      highlightIndex = Math.min(highlightIndex + 1, options.length - 1);
      updateHighlight();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      highlightIndex = Math.max(highlightIndex - 1, 0);
      updateHighlight();
    } else if (event.key === 'Enter' && highlightIndex >= 0 && options[highlightIndex]) {
      event.preventDefault();
      selectOption(options[highlightIndex].dataset.value);
    } else if (event.key === 'Escape') {
      hideDropdown();
    }
  });
  dropdown.addEventListener('mousedown', function(event) {
    const option = event.target.closest('.combobox-option');
    if (!option) return;
    event.preventDefault();
    selectOption(option.dataset.value);
  });
}

function paramCreateCombobox(row, value, options, meta) {
  const container = document.createElement('span');
  container.className = 'combobox-container';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'value kv-value';
  input.placeholder = 'Value or {{variable}}';
  input.value = value || '';
  input.title = meta.pattern ? 'Suggestions from enum; also accepts: ' + meta.pattern : 'Type or select a value';
  const dropdown = document.createElement('div');
  dropdown.className = 'combobox-dropdown hidden';
  paramComboboxOptions(dropdown, options);
  container.append(input, dropdown);
  paramAttachComboboxBehavior(row, container);
  if (row.__valueProvider && typeof attachCompletion === 'function') {
    attachCompletion(input, row.__valueProvider);
  }
  return container;
}

function paramSyncValueElement(row, meta) {
  const container = row.querySelector('.combobox-container');
  let valueEl = row.querySelector('input.value, select.value');
  if (!valueEl) return;
  const currentValue = valueEl.value || '';
  const enumValues = Array.isArray(meta.enum) && meta.enum.length > 0 ? meta.enum : null;
  const hasOneOf = Array.isArray(meta.oneOf) && meta.oneOf.length > 0;
  const useCombobox = !!(enumValues && hasOneOf);
  const isSelect = valueEl.tagName === 'SELECT';
  const title = meta.pattern
    ? 'Must match: ' + meta.pattern
    : (meta.format ? 'Format: ' + meta.format : '');
  const bind = function(element) {
    const eventType = element.tagName === 'SELECT' ? 'change' : 'input';
    element.addEventListener(eventType, function() {
      if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
    });
  };

  if (useCombobox) {
    if (container) {
      paramUpdateComboboxOptions(container, enumValues);
      valueEl.title = meta.pattern ? 'Suggestions from enum; also accepts: ' + meta.pattern : 'Type or select a value';
      return;
    }
    const combobox = paramCreateCombobox(row, currentValue, enumValues, meta);
    valueEl.replaceWith(combobox);
    bind(combobox.querySelector('input.value'));
    return;
  }

  // Leaving combobox mode: unwrap the input before continuing with select/text.
  if (container) {
    const input = container.querySelector('input.value');
    if (input) {
      container.replaceWith(input);
      valueEl = input;
    }
  }

  if (enumValues) {
    let effective = currentValue;
    if (!effective || enumValues.indexOf(effective) === -1) effective = enumValues[0];
    if (isSelect) {
      valueEl.innerHTML = '';
      enumValues.forEach(function(value) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        valueEl.appendChild(option);
      });
      valueEl.value = effective;
    } else {
      const select = document.createElement('select');
      select.className = 'value kv-value';
      enumValues.forEach(function(value) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        select.appendChild(option);
      });
      select.value = effective;
      valueEl.replaceWith(select);
      bind(select);
    }
  } else if (isSelect) {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'value kv-value';
    input.placeholder = 'Value or {{variable}}';
    input.value = currentValue;
    input.title = title;
    valueEl.replaceWith(input);
    bind(input);
    if (row.__valueProvider && typeof attachCompletion === 'function') {
      attachCompletion(input, row.__valueProvider);
    }
  } else {
    valueEl.title = title;
  }
}

function paramUpdateConstraintVisibility(detail, selectedType) {
  const type = selectedType || '';
  const showString = type === 'string';
  const showNumeric = type === 'integer' || type === 'number';
  const showArray = type === 'array';
  const hint = detail.querySelector('.constraint-type-hint');
  if (hint) hint.style.display = type ? 'none' : '';
  [['.constraint-group-string', showString], ['.constraint-group-numeric', showNumeric], ['.constraint-group-array', showArray]].forEach(function(pair) {
    const group = detail.querySelector(pair[0]);
    if (!group) return;
    group.style.display = pair[1] ? '' : 'none';
    if (!pair[1]) {
      group.querySelectorAll('input[type="number"], input[type="text"]').forEach(function(input) { input.value = ''; });
      group.querySelectorAll('input[type="checkbox"]').forEach(function(checkbox) { checkbox.checked = false; });
    }
  });
}

function paramPopulateFieldsFromVariant(detail, variant) {
  const setValue = function(selector, value) {
    const el = detail.querySelector(selector);
    if (el) el.value = value === undefined || value === null ? '' : value;
  };
  const setChecked = function(selector, checked) {
    const el = detail.querySelector(selector);
    if (el) el.checked = Boolean(checked);
  };
  setValue('.meta-type', variant.type || '');
  setValue('.meta-format', variant.format || '');
  setChecked('.meta-nullable', variant.nullable);
  setValue('.meta-pattern', variant.pattern || '');
  setValue('.meta-minimum', variant.minimum);
  setValue('.meta-maximum', variant.maximum);
  setChecked('.meta-exclusive-minimum', variant.exclusiveMinimum);
  setChecked('.meta-exclusive-maximum', variant.exclusiveMaximum);
  setValue('.meta-multiple-of', variant.multipleOf);
  setValue('.meta-min-length', variant.minLength);
  setValue('.meta-max-length', variant.maxLength);
  setValue('.meta-min-items', variant.minItems);
  setValue('.meta-max-items', variant.maxItems);
  setChecked('.meta-unique-items', variant.uniqueItems);
  const enumTags = detail.querySelector('.enum-tags');
  if (enumTags) {
    enumTags.innerHTML = '';
    (variant.enum || []).forEach(function(value) { enumTags.appendChild(paramEnumTag(String(value))); });
  }
  paramUpdateConstraintVisibility(detail, variant.type || '');
}

function paramRerenderVariants(detail, row) {
  const list = detail.querySelector('.oneof-variants-list');
  if (!list) return;
  list.innerHTML = paramVariantsHtml(row.__meta && row.__meta.oneOf);
}

function paramApplyRowMeta(row, detail, toggle) {
  const meta = paramReadMetaFromPanel(detail, row.__meta);
  row.__meta = meta;
  row.classList.toggle('is-required', Boolean(meta.required));
  row.classList.toggle('is-deprecated', Boolean(meta.deprecated));
  if (toggle) toggle.classList.toggle('has-meta', paramMetaHasContent(meta));
  paramSyncValueElement(row, meta);
  if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
}

function paramAttachMetaListeners(detail, row, toggle) {
  const update = function() { paramApplyRowMeta(row, detail, toggle); };
  const typeEl = detail.querySelector('.meta-type');
  typeEl?.addEventListener('change', function() {
    paramUpdateConstraintVisibility(detail, typeEl.value || '');
    update();
  });
  ['.meta-format', '.meta-description', '.meta-pattern', '.meta-min-length', '.meta-max-length',
    '.meta-minimum', '.meta-maximum', '.meta-multiple-of', '.meta-min-items', '.meta-max-items'].forEach(function(selector) {
    detail.querySelector(selector)?.addEventListener('input', update);
  });
  ['.meta-required', '.meta-deprecated', '.meta-nullable', '.meta-exclusive-minimum',
    '.meta-exclusive-maximum', '.meta-unique-items'].forEach(function(selector) {
    detail.querySelector(selector)?.addEventListener('change', update);
  });

  const enumTags = detail.querySelector('.enum-tags');
  enumTags?.addEventListener('click', function(event) {
    const remove = event.target.closest('.remove-enum');
    if (!remove) return;
    remove.closest('.enum-tag')?.remove();
    update();
  });
  const enumInput = detail.querySelector('.enum-new-value');
  const addEnumValue = function() {
    const value = enumInput ? enumInput.value.trim() : '';
    if (!value || !enumTags) return;
    enumTags.appendChild(paramEnumTag(value));
    enumInput.value = '';
    update();
  };
  detail.querySelector('.enum-add-btn')?.addEventListener('click', addEnumValue);
  enumInput?.addEventListener('keydown', function(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      addEnumValue();
    }
  });

  const oneOfList = detail.querySelector('.oneof-variants-list');
  oneOfList?.addEventListener('click', function(event) {
    const remove = event.target.closest('.oneof-remove-btn');
    if (remove) {
      const item = remove.closest('.oneof-variant-item');
      const index = Number(item && item.dataset.index);
      if (row.__meta && Array.isArray(row.__meta.oneOf) && index >= 0 && index < row.__meta.oneOf.length) {
        row.__meta.oneOf.splice(index, 1);
        if (row.__meta.oneOf.length === 0) delete row.__meta.oneOf;
      }
      paramRerenderVariants(detail, row);
      toggle?.classList.toggle('has-meta', paramMetaHasContent(row.__meta || {}));
      if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
      return;
    }
    const item = event.target.closest('.oneof-variant-item');
    if (!item) return;
    const index = Number(item.dataset.index);
    const variant = row.__meta && Array.isArray(row.__meta.oneOf) ? row.__meta.oneOf[index] : null;
    if (!variant) return;
    paramPopulateFieldsFromVariant(detail, variant);
    update();
  });
  detail.querySelector('.oneof-add-btn')?.addEventListener('click', function() {
    update();
    const variant = paramReadMetaFromPanel(detail, null);
    delete variant.required;
    delete variant.description;
    delete variant.deprecated;
    if (Object.keys(variant).length === 0) return;
    if (!row.__meta) row.__meta = {};
    if (!Array.isArray(row.__meta.oneOf)) row.__meta.oneOf = [];
    row.__meta.oneOf.push(variant);
    paramRerenderVariants(detail, row);
    toggle?.classList.toggle('has-meta', paramMetaHasContent(row.__meta));
    paramSyncValueElement(row, row.__meta);
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });
}

function paramCreateRow(container, type, entry, options) {
  const data = entry || {};
  options = options || {};
  const wrapper = document.createElement('div');
  wrapper.className = 'param-row-wrapper';
  wrapper.dataset.type = type;

  const row = document.createElement('div');
  row.className = 'param-row';
  row.dataset.type = type;

  let checkbox = null;
  if (type === 'query' || type === 'header') {
    checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'param-checkbox';
    checkbox.checked = data.enabled !== false;
    checkbox.title = type === 'query' ? 'Include this query parameter' : 'Enable/disable this header';
    checkbox.addEventListener('change', function() {
      row.classList.toggle('is-disabled', !checkbox.checked);
      if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
    });
    row.appendChild(checkbox);
  }

  const key = document.createElement('input');
  key.type = 'text';
  key.className = 'key kv-key';
  key.placeholder = type === 'header' ? 'Header name' : (type === 'path' ? 'Parameter name' : 'Key');
  key.value = data.key || '';
  if (options.keyEditable === false) key.disabled = true;
  key.addEventListener('input', function() {
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });
  if (options.keyProvider) attachCompletion(key, options.keyProvider);
  row.appendChild(key);

  const value = document.createElement('input');
  value.type = 'text';
  value.className = 'value kv-value';
  value.placeholder = 'Value or {{variable}}';
  value.value = data.value || '';
  value.addEventListener('input', function() {
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });
  if (options.valueProvider) attachCompletion(value, options.valueProvider);
  row.appendChild(value);
  row.__valueProvider = options.valueProvider || null;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'schema-toggle';
  toggle.title = 'Edit OpenAPI schema metadata';
  toggle.textContent = '{}';
  row.appendChild(toggle);

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'secondary remove-btn';
  remove.title = 'Remove';
  remove.textContent = '×';
  remove.addEventListener('click', function() {
    wrapper.remove();
    if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
  });
  row.appendChild(remove);

  const meta = {};
  Object.keys(data).forEach(function(field) {
    if (field === 'key' || field === 'value' || field === 'enabled' || data[field] === undefined) return;
    meta[field] = data[field];
  });
  row.__meta = meta;
  row.classList.toggle('is-required', Boolean(meta.required));
  row.classList.toggle('is-deprecated', Boolean(meta.deprecated));
  if (checkbox && !checkbox.checked) row.classList.add('is-disabled');
  toggle.classList.toggle('has-meta', paramMetaHasContent(meta));

  const detail = document.createElement('div');
  detail.className = 'param-meta-detail';
  detail.innerHTML = paramBuildMetaDetailHtml(meta);
  toggle.addEventListener('click', function() {
    const opened = detail.classList.toggle('open');
    toggle.classList.toggle('active', opened);
  });

  wrapper.appendChild(row);
  wrapper.appendChild(detail);
  container.appendChild(wrapper);
  paramAttachMetaListeners(detail, row, toggle);
  paramSyncValueElement(row, meta);
  return wrapper;
}

function paramEditor(container, rows, options) {
  options = options || {};
  const type = options.type || 'query';
  container.innerHTML = '';
  container.classList.add('param-editor');
  container.dataset.paramType = type;
  (rows || []).forEach(function(entry) {
    paramCreateRow(container, type, entry, options);
  });
  if (options.allowAdd !== false) {
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'secondary add-param-btn';
    add.textContent = options.addLabel || '+ Add';
    add.addEventListener('click', function() {
      paramCreateRow(container, type, { key: '', value: '' }, options);
      if (typeof markActiveRequestDirty === 'function') markActiveRequestDirty();
    });
    container.appendChild(add);
  }
}

function paramEntriesFromParams(params) {
  const out = [];
  if (!params || typeof params !== 'object' || Array.isArray(params)) return out;
  Object.keys(params).forEach(function(key) {
    const raw = params[key];
    if (raw && typeof raw === 'object' && !Array.isArray(raw) &&
        Object.prototype.hasOwnProperty.call(raw, 'value')) {
      const entry = { key: key, value: String(raw.value === undefined || raw.value === null ? '' : raw.value) };
      Object.keys(raw).forEach(function(field) {
        if (field !== 'value' && field !== 'key' && field !== 'enabled') entry[field] = raw[field];
      });
      out.push(entry);
    } else {
      out.push({ key: key, value: String(raw === undefined || raw === null ? '' : raw) });
    }
  });
  return out;
}

function paramCollectEntries(container) {
  const out = [];
  if (!container) return out;
  container.querySelectorAll('.param-row-wrapper > .param-row').forEach(function(row) {
    const keyEl = row.querySelector('.key');
    const key = keyEl ? keyEl.value.trim() : '';
    if (!key) return;
    const valueEl = row.querySelector('input.value, select.value');
    const checkbox = row.querySelector('.param-checkbox');
    const entry = {
      key: key,
      value: valueEl ? valueEl.value : '',
      enabled: checkbox ? checkbox.checked : true,
    };
    const meta = row.__meta || {};
    Object.keys(meta).forEach(function(field) {
      if (meta[field] !== undefined) entry[field] = meta[field];
    });
    out.push(entry);
  });
  return out;
}

function paramCollectRecord(container) {
  const out = {};
  if (!container) return out;
  container.querySelectorAll('.param-row-wrapper > .param-row').forEach(function(row) {
    const keyEl = row.querySelector('.key');
    const key = keyEl ? keyEl.value.trim() : '';
    if (!key) return;
    const valueEl = row.querySelector('input.value, select.value');
    const value = valueEl ? valueEl.value : '';
    const meta = row.__meta || {};
    if (paramMetaHasContent(meta)) {
      const entry = { value: value };
      Object.keys(meta).forEach(function(field) {
        if (meta[field] !== undefined) entry[field] = meta[field];
      });
      out[key] = entry;
    } else {
      out[key] = value;
    }
  });
  return out;
}

function paramCollectEnabled(container) {
  const out = {};
  if (!container) return out;
  container.querySelectorAll('.param-row-wrapper > .param-row').forEach(function(row) {
    const keyEl = row.querySelector('.key');
    const key = keyEl ? keyEl.value.trim() : '';
    if (!key) return;
    const checkbox = row.querySelector('.param-checkbox');
    if (checkbox && !checkbox.checked) return;
    const valueEl = row.querySelector('input.value, select.value');
    out[key] = valueEl ? valueEl.value : '';
  });
  return out;
}
`;
