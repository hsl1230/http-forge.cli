/**
 * Shared authorization editor UI logic.
 *
 * Single Responsibility: Render and collect authorization configuration UI
 * matching the extension's request tester panel. Used by both the editor
 * shell (collection/folder/suite pages) and the runner page (request editor).
 */

export const AUTH_TYPES = ['inherit', 'apikey', 'basic', 'bearer', 'oauth2', 'none'] as const;

export const AUTH_TYPE_LABELS: Record<string, string> = {
  inherit: 'Inherit from Environment',
  apikey: 'API Key',
  basic: 'Basic Auth',
  bearer: 'Bearer Token',
  oauth2: 'OAuth 2.0',
  none: 'No Auth',
};

export const OAUTH2_GRANT_TYPES: [string, string][] = [
  ['authorization_code', 'Authorization Code (PKCE)'],
  ['client_credentials', 'Client Credentials'],
  ['password', 'Password'],
  ['implicit', 'Implicit (Legacy)'],
];

/**
 * JavaScript source for the auth editor UI. Embedded verbatim into page
 * scripts so both the editor shell and runner share identical behavior.
 */
export const AUTH_EDITOR_SCRIPT = `
function buildAuthBearerSection(prefix, current) {
  const section = document.createElement('div');
  section.id = prefix + '-auth-bearer-section';
  section.className = 'auth-section';
  const row = document.createElement('label');
  row.className = 'setting-row';
  const label = document.createElement('span');
  label.textContent = 'Token:';
  const input = document.createElement('input');
  input.id = prefix + '-auth-bearer';
  input.type = 'text';
  input.placeholder = 'Enter token or use {{variable}}';
  input.value = current.bearerToken || '';
  row.append(label, input);
  section.appendChild(row);
  return section;
}

function buildAuthBasicSection(prefix, current) {
  const section = document.createElement('div');
  section.id = prefix + '-auth-basic-section';
  section.className = 'auth-section';

  // Username - label above input, matching extension layout
  const userLabel = document.createElement('label');
  userLabel.textContent = 'Username:';
  const userInput = document.createElement('input');
  userInput.id = prefix + '-auth-basic-user';
  userInput.type = 'text';
  userInput.placeholder = 'Enter username or use {{variable}}';
  userInput.value = current.basicAuth?.username || '';
  section.appendChild(userLabel);
  section.appendChild(userInput);

  // Password - label above input, matching extension layout
  const passLabel = document.createElement('label');
  passLabel.textContent = 'Password:';
  const passInput = document.createElement('input');
  passInput.id = prefix + '-auth-basic-pass';
  passInput.type = 'password';
  passInput.placeholder = 'Enter password or use {{variable}}';
  passInput.value = current.basicAuth?.password || '';
  section.appendChild(passLabel);
  section.appendChild(passInput);

  return section;
}

function buildAuthApiKeySection(prefix, current) {
  const section = document.createElement('div');
  section.id = prefix + '-auth-apikey-section';
  section.className = 'auth-section';
  const keyRow = document.createElement('label');
  keyRow.className = 'setting-row';
  const keyLabel = document.createElement('span');
  keyLabel.textContent = 'Key Name:';
  const keyInput = document.createElement('input');
  keyInput.id = prefix + '-auth-apikey-key';
  keyInput.type = 'text';
  keyInput.placeholder = 'Header or query key name, e.g. X-API-Key';
  keyInput.value = current.apikey?.key || '';
  keyRow.append(keyLabel, keyInput);
  section.appendChild(keyRow);
  const valueRow = document.createElement('label');
  valueRow.className = 'setting-row';
  const valueLabel = document.createElement('span');
  valueLabel.textContent = 'Key Value:';
  const valueInput = document.createElement('input');
  valueInput.id = prefix + '-auth-apikey-value';
  valueInput.type = 'text';
  valueInput.placeholder = 'Enter API key or use {{variable}}';
  valueInput.value = current.apikey?.value || '';
  valueRow.append(valueLabel, valueInput);
  section.appendChild(valueRow);
  const inRow = document.createElement('label');
  inRow.className = 'setting-row';
  const inLabel = document.createElement('span');
  inLabel.textContent = 'Add to:';
  const inSelect = document.createElement('select');
  inSelect.id = prefix + '-auth-apikey-in';
  inSelect.appendChild(new Option('Header', 'header'));
  inSelect.appendChild(new Option('Query Param', 'query'));
  inSelect.value = current.apikey?.in || 'header';
  inRow.append(inLabel, inSelect);
  section.appendChild(inRow);
  return section;
}

function buildAuthOAuth2Section(prefix, current) {
  const section = document.createElement('div');
  section.id = prefix + '-auth-oauth2-section';
  section.className = 'auth-section';
  const oauth2Form = document.createElement('div');
  oauth2Form.className = 'oauth2-form';

  const grantTypeRow = document.createElement('label');
  grantTypeRow.className = 'setting-row';
  const grantTypeLabel = document.createElement('span');
  grantTypeLabel.textContent = 'Grant Type:';
  const grantTypeSelect = document.createElement('select');
  grantTypeSelect.id = prefix + '-auth-oauth2-grant-type';
  for (const [value, label] of [
    ['authorization_code', 'Authorization Code (PKCE)'],
    ['client_credentials', 'Client Credentials'],
    ['password', 'Password'],
    ['implicit', 'Implicit (Legacy)'],
  ]) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    grantTypeSelect.appendChild(option);
  }
  grantTypeSelect.value = (current.oauth2 && current.oauth2.grantType) || 'authorization_code';
  grantTypeRow.append(grantTypeLabel, grantTypeSelect);
  oauth2Form.appendChild(grantTypeRow);

  const authcodeFields = document.createElement('div');
  authcodeFields.id = prefix + '-auth-oauth2-authcode-fields';
  authcodeFields.className = 'oauth2-basic-fields';
  const authUrlRow = document.createElement('div');
  authUrlRow.className = 'field-pair';
  const authUrlLabel = document.createElement('span');
  authUrlLabel.textContent = 'Auth URL:';
  const authUrlInput = document.createElement('input');
  authUrlInput.id = prefix + '-auth-oauth2-auth-url';
  authUrlInput.type = 'text';
  authUrlInput.placeholder = 'https://auth.example.com/authorize';
  authUrlInput.value = (current.oauth2 && current.oauth2.authUrl) || '';
  authUrlRow.append(authUrlLabel, authUrlInput);
  authcodeFields.appendChild(authUrlRow);
  const callbackRow = document.createElement('div');
  callbackRow.className = 'field-pair';
  const callbackLabel = document.createElement('span');
  callbackLabel.textContent = 'Callback URL:';
  const callbackInput = document.createElement('input');
  callbackInput.id = prefix + '-auth-oauth2-callback-url';
  callbackInput.type = 'text';
  callbackInput.placeholder = 'Auto (handled automatically)';
  callbackInput.value = (current.oauth2 && current.oauth2.callbackUrl) || '';
  callbackInput.disabled = true;
  callbackRow.append(callbackLabel, callbackInput);
  authcodeFields.appendChild(callbackRow);
  const pkceRow = document.createElement('div');
  pkceRow.className = 'oauth2-toggle';
  const pkceCheckbox = document.createElement('input');
  pkceCheckbox.id = prefix + '-auth-oauth2-pkce';
  pkceCheckbox.type = 'checkbox';
  pkceCheckbox.checked = (current.oauth2 && current.oauth2.usePkce) !== false;
  const pkceLabel = document.createElement('label');
  pkceLabel.htmlFor = pkceCheckbox.id;
  pkceLabel.textContent = 'Use PKCE (recommended)';
  pkceRow.append(pkceCheckbox, pkceLabel);
  authcodeFields.appendChild(pkceRow);
  oauth2Form.appendChild(authcodeFields);

  const commonFields = document.createElement('div');
  commonFields.className = 'oauth2-basic-fields';
  const tokenUrlRow = document.createElement('div');
  tokenUrlRow.className = 'field-pair';
  const tokenUrlLabel = document.createElement('span');
  tokenUrlLabel.textContent = 'Token URL:';
  const tokenUrlInput = document.createElement('input');
  tokenUrlInput.id = prefix + '-auth-oauth2-token-url';
  tokenUrlInput.type = 'text';
  tokenUrlInput.placeholder = 'https://auth.example.com/token';
  tokenUrlInput.value = (current.oauth2 && current.oauth2.tokenUrl) || '';
  tokenUrlRow.append(tokenUrlLabel, tokenUrlInput);
  commonFields.appendChild(tokenUrlRow);
  const clientIdRow = document.createElement('div');
  clientIdRow.className = 'field-pair';
  const clientIdLabel = document.createElement('span');
  clientIdLabel.textContent = 'Client ID:';
  const clientIdInput = document.createElement('input');
  clientIdInput.id = prefix + '-auth-oauth2-client-id';
  clientIdInput.type = 'text';
  clientIdInput.placeholder = '{{clientId}}';
  clientIdInput.value = (current.oauth2 && current.oauth2.clientId) || '';
  clientIdRow.append(clientIdLabel, clientIdInput);
  commonFields.appendChild(clientIdRow);
  const clientSecretRow = document.createElement('div');
  clientSecretRow.className = 'field-pair';
  const clientSecretLabel = document.createElement('span');
  clientSecretLabel.textContent = 'Client Secret:';
  const clientSecretInput = document.createElement('input');
  clientSecretInput.id = prefix + '-auth-oauth2-client-secret';
  clientSecretInput.type = 'password';
  clientSecretInput.placeholder = '{{clientSecret}}';
  clientSecretInput.value = (current.oauth2 && current.oauth2.clientSecret) || '';
  clientSecretRow.append(clientSecretLabel, clientSecretInput);
  commonFields.appendChild(clientSecretRow);
  const scopeRow = document.createElement('div');
  scopeRow.className = 'field-pair';
  const scopeLabel = document.createElement('span');
  scopeLabel.textContent = 'Scope:';
  const scopeInput = document.createElement('input');
  scopeInput.id = prefix + '-auth-oauth2-scope';
  scopeInput.type = 'text';
  scopeInput.placeholder = 'openid profile email';
  scopeInput.value = (current.oauth2 && current.oauth2.scope) || '';
  scopeRow.append(scopeLabel, scopeInput);
  commonFields.appendChild(scopeRow);
  oauth2Form.appendChild(commonFields);

  const passwordFields = document.createElement('div');
  passwordFields.id = prefix + '-auth-oauth2-password-fields';
  passwordFields.className = 'oauth2-basic-fields';
  const usernameRow = document.createElement('div');
  usernameRow.className = 'field-pair';
  const usernameLabel = document.createElement('span');
  usernameLabel.textContent = 'Username:';
  const usernameInput = document.createElement('input');
  usernameInput.id = prefix + '-auth-oauth2-username';
  usernameInput.type = 'text';
  usernameInput.placeholder = '{{username}}';
  usernameInput.value = (current.oauth2 && current.oauth2.username) || '';
  usernameRow.append(usernameLabel, usernameInput);
  passwordFields.appendChild(usernameRow);
  const passRow = document.createElement('div');
  passRow.className = 'field-pair';
  const passLabel = document.createElement('span');
  passLabel.textContent = 'Password:';
  const passInput = document.createElement('input');
  passInput.id = prefix + '-auth-oauth2-password';
  passInput.type = 'password';
  passInput.placeholder = '{{password}}';
  passInput.value = (current.oauth2 && current.oauth2.password) || '';
  passRow.append(passLabel, passInput);
  passwordFields.appendChild(passRow);
  oauth2Form.appendChild(passwordFields);

  const advancedDetails = document.createElement('details');
  advancedDetails.className = 'oauth2-advanced';
  const advancedSummary = document.createElement('summary');
  advancedSummary.textContent = 'Advanced Options';
  advancedDetails.appendChild(advancedSummary);
  const advancedFields = document.createElement('div');
  advancedFields.className = 'oauth2-advanced-fields';
  const audienceRow = document.createElement('div');
  audienceRow.className = 'field-pair';
  const audienceLabel = document.createElement('span');
  audienceLabel.textContent = 'Audience:';
  const audienceInput = document.createElement('input');
  audienceInput.id = prefix + '-auth-oauth2-audience';
  audienceInput.type = 'text';
  audienceInput.placeholder = 'https://api.example.com';
  audienceInput.value = (current.oauth2 && current.oauth2.audience) || '';
  audienceRow.append(audienceLabel, audienceInput);
  advancedFields.appendChild(audienceRow);
  const tokenPrefixRow = document.createElement('div');
  tokenPrefixRow.className = 'field-pair';
  const tokenPrefixLabel = document.createElement('span');
  tokenPrefixLabel.textContent = 'Token Prefix:';
  const tokenPrefixInput = document.createElement('input');
  tokenPrefixInput.id = prefix + '-auth-oauth2-token-prefix';
  tokenPrefixInput.type = 'text';
  tokenPrefixInput.placeholder = 'Bearer';
  tokenPrefixInput.value = (current.oauth2 && current.oauth2.tokenPrefix) || '';
  tokenPrefixRow.append(tokenPrefixLabel, tokenPrefixInput);
  advancedFields.appendChild(tokenPrefixRow);
  const tokenFieldRow = document.createElement('div');
  tokenFieldRow.className = 'field-pair';
  const tokenFieldLabel = document.createElement('span');
  tokenFieldLabel.textContent = 'Token Field:';
  const tokenFieldInput = document.createElement('input');
  tokenFieldInput.id = prefix + '-auth-oauth2-token-field';
  tokenFieldInput.type = 'text';
  tokenFieldInput.placeholder = 'access_token';
  tokenFieldInput.value = (current.oauth2 && current.oauth2.tokenField) || '';
  tokenFieldRow.append(tokenFieldLabel, tokenFieldInput);
  advancedFields.appendChild(tokenFieldRow);
  const clientAuthRow = document.createElement('div');
  clientAuthRow.className = 'field-pair';
  const clientAuthLabel = document.createElement('span');
  clientAuthLabel.textContent = 'Client Auth:';
  const clientAuthSelect = document.createElement('select');
  clientAuthSelect.id = prefix + '-auth-oauth2-client-auth';
  clientAuthSelect.appendChild(new Option('Send in body', 'body'));
  clientAuthSelect.appendChild(new Option('Send as Basic Auth header', 'header'));
  clientAuthSelect.value = (current.oauth2 && current.oauth2.clientAuthentication) || 'body';
  clientAuthRow.append(clientAuthLabel, clientAuthSelect);
  advancedFields.appendChild(clientAuthRow);
  advancedDetails.appendChild(advancedFields);
  oauth2Form.appendChild(advancedDetails);

  const tokenStatus = document.createElement('div');
  tokenStatus.className = 'oauth2-token-status';
  const getTokenBtn = document.createElement('button');
  getTokenBtn.id = prefix + '-auth-oauth2-get-token';
  getTokenBtn.className = 'oauth2-btn oauth2-btn-primary';
  getTokenBtn.textContent = 'Get New Token';
  const refreshTokenBtn = document.createElement('button');
  refreshTokenBtn.id = prefix + '-auth-oauth2-refresh-token';
  refreshTokenBtn.className = 'oauth2-btn oauth2-btn-secondary hidden';
  refreshTokenBtn.textContent = 'Refresh';
  const clearTokenBtn = document.createElement('button');
  clearTokenBtn.id = prefix + '-auth-oauth2-clear-token';
  clearTokenBtn.className = 'oauth2-btn oauth2-btn-secondary hidden';
  clearTokenBtn.textContent = 'Clear';
  const tokenInfo = document.createElement('div');
  tokenInfo.id = prefix + '-auth-oauth2-token-info';
  tokenInfo.className = 'hidden';
  const tokenLabel = document.createElement('span');
  tokenLabel.className = 'oauth2-token-label';
  tokenLabel.textContent = 'Token:';
  const tokenPreview = document.createElement('code');
  tokenPreview.id = prefix + '-auth-oauth2-token-preview';
  tokenPreview.className = 'oauth2-token-preview';
  const tokenExpires = document.createElement('span');
  tokenExpires.id = prefix + '-auth-oauth2-token-expires';
  tokenExpires.className = 'oauth2-token-expires';
  tokenInfo.append(tokenLabel, tokenPreview, tokenExpires);
  const tokenError = document.createElement('div');
  tokenError.id = prefix + '-auth-oauth2-token-error';
  tokenError.className = 'oauth2-token-error hidden';
  tokenStatus.append(getTokenBtn, refreshTokenBtn, clearTokenBtn, tokenInfo, tokenError);
  oauth2Form.appendChild(tokenStatus);
  section.appendChild(oauth2Form);

  function switchGrantType() {
    const grantType = grantTypeSelect.value;
    const showAuthCode = grantType === 'authorization_code' || grantType === 'implicit';
    const showPassword = grantType === 'password';
    const showTokenUrl = grantType !== 'implicit';
    authcodeFields.classList.toggle('hidden', !showAuthCode);
    const pkceWrap = pkceCheckbox.closest('.oauth2-toggle');
    if (pkceWrap) pkceWrap.classList.toggle('hidden', grantType !== 'authorization_code');
    passwordFields.classList.toggle('hidden', !showPassword);
    tokenUrlInput.classList.toggle('hidden', !showTokenUrl);
    const tokenUrlWrapped = tokenUrlInput.closest('.field-pair');
    if (tokenUrlWrapped) tokenUrlWrapped.classList.toggle('hidden', !showTokenUrl);
  }
  grantTypeSelect.addEventListener('change', switchGrantType);
  switchGrantType();

  return section;
}

/**
 * Render the authorization editor UI for a request/collection/folder/suite.
 * Only the fields for the currently selected auth type are present in the DOM.
 */
function authEditor(box, auth, prefix) {
  const current = auth || { type: 'inherit' };
  const typeRow = document.createElement('label');
  typeRow.className = 'setting-row';
  const typeLabel = document.createElement('span');
  typeLabel.textContent = 'Type:';
  const typeSelect = document.createElement('select');
  typeSelect.id = prefix + '-auth-type';
  for (const value of ['inherit', 'apikey', 'basic', 'bearer', 'oauth2', 'none']) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = {
      inherit: 'Inherit from Environment',
      apikey: 'API Key',
      basic: 'Basic Auth',
      bearer: 'Bearer Token',
      oauth2: 'OAuth 2.0',
      none: 'No Auth',
    }[value];
    typeSelect.appendChild(option);
  }
  typeSelect.value = current.type || 'inherit';
  typeRow.append(typeLabel, typeSelect); box.appendChild(typeRow);

  const fields = document.createElement('div'); fields.id = prefix + '-auth-fields'; box.appendChild(fields);

  function renderFields() {
    fields.innerHTML = '';
    const type = typeSelect.value;
    if (type === 'bearer') fields.appendChild(buildAuthBearerSection(prefix, current));
    else if (type === 'basic') fields.appendChild(buildAuthBasicSection(prefix, current));
    else if (type === 'apikey') fields.appendChild(buildAuthApiKeySection(prefix, current));
    else if (type === 'oauth2') fields.appendChild(buildAuthOAuth2Section(prefix, current));
  }
  typeSelect.addEventListener('change', renderFields);
  renderFields();
}

/**
 * Collect authorization configuration from the auth editor UI fields.
 * Returns undefined if no type is selected.
 */
function collectAuth(prefix, existing) {
  const type = $(prefix + '-auth-type')?.value;
  if (!type) return undefined;
  const auth = { type };
  if (type === 'bearer') {
    auth.bearerToken = $(prefix + '-auth-bearer')?.value || '';
  } else if (type === 'basic') {
    auth.basicAuth = {
      username: $(prefix + '-auth-basic-user')?.value || '',
      password: $(prefix + '-auth-basic-pass')?.value || '',
    };
  } else if (type === 'apikey') {
    auth.apikey = {
      key: $(prefix + '-auth-apikey-key')?.value || '',
      value: $(prefix + '-auth-apikey-value')?.value || '',
      in: $(prefix + '-auth-apikey-in')?.value === 'query' ? 'query' : 'header',
    };
  } else if (type === 'oauth2') {
    const grantType = $(prefix + '-auth-oauth2-grant-type')?.value || 'authorization_code';
    const oauth2 = {};
    if (grantType === 'authorization_code' || grantType === 'implicit') {
      oauth2.authUrl = $(prefix + '-auth-oauth2-auth-url')?.value || '';
      oauth2.usePkce = $(prefix + '-auth-oauth2-pkce')?.checked !== false;
    }
    oauth2.tokenUrl = $(prefix + '-auth-oauth2-token-url')?.value || '';
    oauth2.clientId = $(prefix + '-auth-oauth2-client-id')?.value || '';
    oauth2.clientSecret = $(prefix + '-auth-oauth2-client-secret')?.value || '';
    oauth2.scope = $(prefix + '-auth-oauth2-scope')?.value || '';
    oauth2.clientAuthentication = $(prefix + '-auth-oauth2-client-auth')?.value || 'body';
    if (grantType === 'password') {
      oauth2.username = $(prefix + '-auth-oauth2-username')?.value || '';
      oauth2.password = $(prefix + '-auth-oauth2-password')?.value || '';
    }
    const audience = $(prefix + '-auth-oauth2-audience')?.value;
    if (audience) oauth2.audience = audience;
    const tokenPrefix = $(prefix + '-auth-oauth2-token-prefix')?.value;
    if (tokenPrefix) oauth2.tokenPrefix = tokenPrefix;
    const tokenField = $(prefix + '-auth-oauth2-token-field')?.value;
    if (tokenField) oauth2.tokenField = tokenField;
    oauth2.grantType = grantType;
    auth.oauth2 = oauth2;
  }
  return auth;
}
`;
