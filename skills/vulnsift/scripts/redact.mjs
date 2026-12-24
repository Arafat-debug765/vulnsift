/**
 * Masks secret values, so they are not copied into prompts, logs or comments.
 *
 * The input is untrusted and can be megabytes on one line. Every repeat below
 * has an upper bound, which keeps the work proportional to the input size.
 *
 * ponytail: patterns, not proof. A short secret with an ordinary name passes.
 */

const KEY = '(?:secret|passw(?:or)?d|passphrase|pwd|token|credentials?|(?:api|access|private|account|signing|encryption|auth)[_-]?key)';
const NAME_END = '[\\w-]{0,40}["\'\\]]{0,2}';

/** @type {Array<[RegExp, string]>} */
const PATTERNS = [
  [/-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,30}PRIVATE KEY-----|$)/g, '-----BEGIN PRIVATE KEY-----[redacted]'],
  // Formats that are secret whatever the variable is called.
  [/(?<![A-Za-z0-9])(sk-ant-|sk-proj-|sk-|github_pat_|gh[pousr]_|glpat-|npm_|[sr]k_live_|whsec_|xox[abeoprs]-|A[KS]IA|AIza|GOCSPX-|ya29\.|SG\.|hf_|dop_v1_|shp(?:at|ss|ca)_)[A-Za-z0-9_.-]{12,500}/g, '$1[redacted]'],
  [/\beyJ[\w-]{8,4000}\.[\w-]{8,8000}(?:\.[\w-]{0,2000})?/g, '[redacted JWT]'],
  [/(hooks\.slack\.com\/services\/|discord(?:app)?\.com\/api\/webhooks\/)[\w/-]{10,300}/g, '$1[redacted]'],
  [/\b(Bearer|Basic)(\s{1,5})[A-Za-z0-9_.~+/=-]{16,4000}/g, '$1$2[redacted]'],
  [/(:\/\/[^:\s"'`@/]{0,100}:)[^@\s"'`:]{1,300}@/g, '$1[redacted]@'],
  [new RegExp(`([?&][\\w-]{0,30}(?:${KEY}|sig|signature)=)[^&\\s"'\`$]{8,500}`, 'gi'), '$1[redacted]'],
  // const password: string = "value", { "api_key": "value" }. Text with ${} is code, so it stays.
  [new RegExp(`(${KEY}${NAME_END}\\s{0,10}(?::\\s{0,5}\\w{1,20}\\s{0,5})?[:=]\\s{0,10}(["'\`]))(?!\\[redacted)(?:(?!\\2|\\$\\{)[^\\n]){8,500}(?=\\2)`, 'gi'), '$1[redacted]'],
  // SECRET=value and AccountKey=value, without spaces or quotes.
  [new RegExp(`((?:[A-Z0-9_]{0,40}(?:SECRET|PASSWORD|PASSWD|PWD|TOKEN|KEY|CREDENTIALS?)[A-Z0-9_]{0,40}|AccountKey|SharedAccessKey)=)[^\\s"'\`$;,(){}\\[\\]]{8,500}`, 'g'), '$1[redacted]'],
  // Any quoted text that looks random: upper case, lower case and digits, no spaces or slashes.
  [/(["'`])(?=[\w+=.-]{0,60}\d)(?=[\w+=.-]{0,60}[a-z])(?=[\w+=.-]{0,60}[A-Z])[\w+=-]{20,500}\1/g, '$1[redacted]$1'],
];

/** `password: value`, only for files that hold settings: in code this is a variable. */
const SETTING = new RegExp(`(${KEY}${NAME_END}\\s{0,5}[:=]\\s{0,5})(?!\\[redacted)[^\\s"'\`#$\\[\\]{}]{8,500}`, 'gi');
const CODE_FILE = /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/i;

/**
 * @param {string} text
 * @param {string} [file]  Its name, to tell settings files from code.
 */
export function redactSecrets(text, file = '.js') {
  const masked = PATTERNS.reduce((t, [re, to]) => t.replace(re, to), text);
  return CODE_FILE.test(file) ? masked : masked.replace(SETTING, '$1[redacted]');
}
