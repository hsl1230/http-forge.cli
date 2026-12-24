/**
 * Display rule for values a command found or wrote (detected variables,
 * suggestions). Secret-looking values are reported by size only, so they never
 * reach a terminal transcript, CI log or agent context. Other values (base
 * URLs, ids) stay readable so the output can still be reviewed.
 */

const SECRET_NAME = /(password|passwd|pwd|token|cookie|secret|credential|api[_-]?key|apikey|auth|bearer|session[_-]?id|jwt|private[_-]?key)/i;
const SECRET_VALUE = /^eyJ[A-Za-z0-9_-]{10,}\.|^bearer\s+\S{12,}|-----BEGIN/i;

export function isSecretLike(name: string, value: string): boolean {
  return SECRET_NAME.test(name) || SECRET_VALUE.test(value.trim());
}

export function displayValue(name: string, value: string, maxLength = 60): string {
  if (isSecretLike(name, value)) return `(hidden, ${value.length} chars)`;
  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value;
}
