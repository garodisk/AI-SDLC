// Claude Code PreToolUse hook for the reviewer subagent (`.claude/agents/reviewer.md`): the
// reviewer's Bash may only run commands that read. Claude Code can't limit a subagent's Bash to
// some commands through its tool list, so this hook does it. A command runs only when every
// command in it is on the allowlist below, so anything not listed is blocked until someone adds it.
// The allowlist has what a review needs, `git diff`, `git log`, `git show`, `grep` and `git grep`
// among it. The hook also refuses redirects to a file, command substitution, options that write a
// file or run a program, and `.env`, where the secrets live. It is best effort for `.env`: a glob
// such as `.e*` is expanded by the shell after this hook has looked at the command.
// Exit code 2 blocks the call and sends the message on stderr back to the agent.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const words = (text) => text.split(' ');
const READ_COMMANDS = words('cat head tail ls wc cut tr diff file stat pwd basename dirname grep egrep fgrep find echo true');
const READ_GIT_COMMANDS = words(
  'diff log show status grep blame ls-files ls-tree rev-parse rev-list merge-base show-ref cat-file describe shortlog branch',
);
const GIT_BRANCH_LISTING = words('--show-current --list -a --all -r --remotes -v -vv');
const FIND_WRITING = words('-exec -execdir -ok -okdir -delete -fprint -fprint0 -fprintf -fls');
// Git accepts an unambiguous start of a long option, so `--outp` counts as `--output`.
const GIT_WRITING_LONG = words('--output --ext-diff --textconv --open-files-in-pager');
const OPERATORS = [';', '&&', '||', '|', '&', '(', ')', '\n'];

/** `.env` and `.env.local`, `.env.production` and so on, but not the committed `.env.example`. */
const isSecretsFile = (word) => /(^|[\\/:=])\.env(\.(?!example$)[^\\/]*)?$/.test(word);

/** Splits a shell command into words (quotes removed), redirects and operators. Null if it can't be read safely. */
function tokenize(command) {
  const tokens = [];
  let word = null;
  let quote = null;
  const endWord = () => {
    if (word !== null) tokens.push({ word });
    word = null;
  };
  for (let i = 0; i < command.length; i++) {
    const char = command[i];
    const next = command[i + 1];
    const substitutes = (char === '`' || (char === '$' && next === '(')) && quote !== "'";
    const processSubstitution = (char === '<' || char === '>') && next === '(' && !quote;
    if (substitutes || processSubstitution) return null;
    if (quote) {
      if (char === quote) quote = null;
      else word += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      word ??= '';
    } else if (char === '\\' && next !== undefined) {
      word = (word ?? '') + command[++i];
    } else if (/\s/.test(char) && char !== '\n') {
      endWord();
    } else if (char === '>' || char === '<') {
      // In `2>file` the 2 belongs to the redirect, not to a word.
      if (word !== null && /^\d+$/.test(word)) word = null;
      else endWord();
      if (next === char) i++;
      const copiesDescriptor = char === '>' ? /^&(\d+|-)/.exec(command.slice(i + 1)) : null; // `2>&1`
      if (copiesDescriptor) i += copiesDescriptor[0].length;
      else {
        if (char === '>' && command[i + 1] === '&') i++; // `>&file` writes to the file
        tokens.push({ redirect: char === '>' ? 'write' : 'read' });
      }
    } else if (OPERATORS.includes(char)) {
      endWord();
      tokens.push({ operator: char });
    } else {
      word = (word ?? '') + char;
    }
  }
  if (quote) return null;
  endWord();
  return tokens;
}

/** The simple commands of a pipeline or list, each with its words and the files it redirects output to. */
function simpleCommands(tokens) {
  const commands = [];
  let current = { words: [], writes: [] };
  let redirect = null;
  for (const token of tokens) {
    if (token.operator) {
      commands.push(current);
      current = { words: [], writes: [] };
    } else if (token.redirect) {
      redirect = token.redirect;
      continue;
    } else if (redirect === 'write') {
      current.writes.push(token.word);
    } else {
      current.words.push(token.word);
    }
    redirect = null;
  }
  commands.push(current);
  return commands.filter((simple) => simple.words.length > 0 || simple.writes.length > 0);
}

function writesToFile({ writes }) {
  return writes.find((target) => target !== '/dev/null') ?? null;
}

const startsLongOption = (arg, option) => arg.startsWith('--') && arg !== '--' && option.startsWith(arg.split('=')[0]);

function gitRefusal(args) {
  const [subcommand, ...rest] = args[0] === '--no-pager' ? args.slice(1) : args;
  if (!READ_GIT_COMMANDS.includes(subcommand)) return `"git ${subcommand ?? ''}" is not a git command that only reads`;
  const writing = (arg) => GIT_WRITING_LONG.some((option) => startsLongOption(arg, option)) || /^-[a-zA-Z]*O/.test(arg);
  if (rest.some(writing)) return `"git ${subcommand}" may not write a file or run a program`;
  if (subcommand === 'branch' && !rest.every((arg) => GIT_BRANCH_LISTING.includes(arg))) {
    return '"git branch" may only list branches';
  }
  const searchesIgnored = rest.some((arg) => ['--untracked', '--no-index'].includes(arg));
  if (subcommand === 'grep' && searchesIgnored && !rest.includes('--exclude-standard')) {
    return '"git grep" would search ignored files, .env among them, so add --exclude-standard';
  }
  return null;
}

/** Why one simple command can't run, or null. */
function refusal({ words: [command, ...args] }) {
  if ([command, ...args].some(isSecretsFile)) return '.env holds secrets, so the reviewer does not read it';
  if (command === 'git') return gitRefusal(args);
  if (!READ_COMMANDS.includes(command)) return `"${command}" is not a command that only reads`;
  if (command === 'find' && args.some((arg) => FIND_WRITING.includes(arg))) return '"find" may not run or delete anything';
  const recursive = args.some((arg) => arg === '--recursive' || /^-[a-zA-Z]*[rR]/.test(arg));
  if (/^(e|f)?grep$/.test(command) && recursive) {
    return 'a recursive grep would read .env, so use `git grep`, which searches only the files git tracks';
  }
  return null;
}

/** Why a Bash command can't run for the reviewer, or null when it only reads. */
export function reviewerRefusal({ tool_name: tool, tool_input: input = {} }) {
  if (tool !== 'Bash') return null;
  const tokens = tokenize(input.command ?? '');
  if (tokens === null) return 'command substitution and unclosed quotes are not allowed, so write each command out';
  const commands = simpleCommands(tokens);
  if (commands.length === 0) return 'there is no command to run';
  for (const simple of commands) {
    const file = writesToFile(simple);
    if (file !== null) return `redirecting output to "${file}" would write a file`;
    const reason = simple.words.length > 0 ? refusal(simple) : null;
    if (reason) return reason;
  }
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const reason = reviewerRefusal(JSON.parse(readFileSync(0, 'utf8')));
  if (reason) {
    console.error(`Blocked: the reviewer only runs commands that read, and ${reason}.`);
    process.exit(2);
  }
}
