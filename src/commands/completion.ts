/** completion command — print a minimal shell completion script. */

const COMMANDS = [
  'run', 'list', 'env', 'generate', 'check', 'import', 'discover', 'inventory',
  'capture', 'docs', 'architect', 'mock', 'view', 'launch', 'schedule', 'mcp',
  'skills', 'init', 'diagnose', 'review', 'qa', 'drift', 'maintain',
  'validate-response', 'release-notes', 'copy-as', 'help', 'completion', 'proposals',
];

const COMMON_FLAGS = [
  '--help', '--json', '--format', '--out', '--workspace', '--agent', '--detail',
  '--offset', '--limit',
];

function bashCompletion(): string {
  return `# bash completion for http-forge
_http_forge_complete() {
  local cur="\${COMP_WORDS[COMP_CWORD]}"
  if [[ \${COMP_CWORD} -eq 1 ]]; then
    COMPREPLY=( $(compgen -W "${COMMANDS.join(' ')}" -- "$cur") )
    return 0
  fi
  COMPREPLY=( $(compgen -W "${COMMON_FLAGS.join(' ')}" -- "$cur") )
}
complete -F _http_forge_complete http-forge
`;
}

function zshCompletion(): string {
  return `#compdef http-forge
_http_forge() {
  local -a commands flags
  commands=(${COMMANDS.map((c) => `'${c}'`).join(' ')})
  flags=(${COMMON_FLAGS.map((f) => `'${f}'`).join(' ')})
  if (( CURRENT == 2 )); then
    _describe 'command' commands
  else
    _describe 'option' flags
  fi
}
_http_forge "$@"
`;
}

function fishCompletion(): string {
  return [
    '# fish completion for http-forge',
    ...COMMANDS.map((c) => `complete -c http-forge -n '__fish_use_subcommand' -a '${c}'`),
    ...COMMON_FLAGS.map((f) => `complete -c http-forge -l '${f.slice(2)}'`),
  ].join('\n') + '\n';
}

export async function handleCompletion(args: string[]): Promise<void> {
  const shell = args[0];
  if (!shell || shell === '--help' || shell === '-h') {
    process.stdout.write(`
Usage: http-forge completion <bash|zsh|fish>

Arguments:
  <shell>                  Target shell: bash, zsh, or fish

Print a shell completion script. Install it with your shell's completion setup, e.g.:
  http-forge completion bash > ~/.bash_completion.d/http-forge
  http-forge completion zsh > "\${fpath[1]}/_http-forge"
  http-forge completion fish > ~/.config/fish/completions/http-forge.fish
`);
    return;
  }
  if (shell === 'bash') {
    process.stdout.write(bashCompletion());
    return;
  }
  if (shell === 'zsh') {
    process.stdout.write(zshCompletion());
    return;
  }
  if (shell === 'fish') {
    process.stdout.write(fishCompletion());
    return;
  }
  console.error(`Unknown shell "${shell}". Valid: bash, zsh, fish`);
  process.exit(2);
}
