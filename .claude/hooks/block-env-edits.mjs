// Claude Code PreToolUse hook: the agent never edits .env, where the secrets live.
// It blocks the file-editing tools, and shell commands that write to such a file
// (redirects, tee, sed -i, cp, mv, rm and similar). Reading is left alone.
// Exit code 2 blocks the call and sends the message on stderr back to the agent.
// It is best effort for the shell: a script that opens the file itself gets past it.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE_TOOLS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];
const WRITING_COMMANDS = ['tee', 'mv', 'cp', 'rm', 'truncate', 'shred', 'install', 'ln', 'unlink', 'dd'];
const EDITS_IN_PLACE_WITH_FLAG = ['sed', 'perl'];
const WRAPPERS = ['sudo', 'command', 'env', 'nohup', 'time'];
const OPERATORS = [';', '&&', '||', '|', '&', '(', ')', '\n'];

/** `.env` and `.env.local`, `.env.production` and so on, but not the committed `.env.example`. */
export function isSecretsFile(path) {
  const name = path.split(/[\\/]/).pop();
  return name === '.env' || (name.startsWith('.env.') && name !== '.env.example');
}

/** A heredoc's text is data, not commands, so it is dropped. Its first line stays, for `> .env`. */
function withoutHeredocBodies(command) {
  const heredoc = /<<-?\s*(["']?)(\w+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2[ \t]*(?=\n|$)/g;
  return command.replace(heredoc, '<<$2$3');
}

/** Splits a shell command into words (quotes removed), redirect marks and operators. */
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
    if (quote) {
      if (char === quote) quote = null;
      else word += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      word ??= '';
    } else if (char === '\\' && i + 1 < command.length) {
      word = (word ?? '') + command[++i];
    } else if (/\s/.test(char) && char !== '\n') {
      endWord();
    } else if (char === '>' || char === '<') {
      endWord();
      const doubled = command[i + 1] === char;
      tokens.push({ redirect: char === '>' }); // only `>` and `>>` write
      if (doubled) i++;
    } else if (OPERATORS.includes(char)) {
      endWord();
      tokens.push({ operator: char });
    } else {
      word = (word ?? '') + char;
    }
  }
  endWord();
  return tokens;
}

/** The simple commands of a pipeline or list, each with its words and its redirect targets. */
function simpleCommands(command) {
  const commands = [];
  let current = { words: [], targets: [] };
  let writesNext = false;
  for (const token of tokenize(withoutHeredocBodies(command))) {
    if (token.operator) {
      commands.push(current);
      current = { words: [], targets: [] };
      writesNext = false;
    } else if ('redirect' in token) {
      writesNext = token.redirect;
    } else if (writesNext) {
      current.targets.push(token.word);
      writesNext = false;
    } else {
      current.words.push(token.word);
    }
  }
  commands.push(current);
  return commands;
}

/** Without the `FOO=1` assignments a command can start with. */
function withoutAssignments(words) {
  const first = words.findIndex((word) => !/^\w+=/.test(word));
  return first < 0 ? [] : words.slice(first);
}

/** The words a command writes to: its arguments, when it is one that changes files. */
function writtenArguments({ words }) {
  let [command, ...args] = withoutAssignments(words);
  if (WRAPPERS.includes(command)) [command, ...args] = withoutAssignments(args);
  if (WRITING_COMMANDS.includes(command)) return args;
  const editsInPlace = args.some((arg) => /^-[a-zA-Z]*i/.test(arg) || arg === '--in-place');
  return EDITS_IN_PLACE_WITH_FLAG.includes(command) && editsInPlace ? args : [];
}

function shellWritesSecretsFile(command) {
  return simpleCommands(command).some((simple) => {
    const written = [...simple.targets, ...writtenArguments(simple).map((arg) => arg.replace(/^of=/, ''))];
    return written.some(isSecretsFile);
  });
}

export function touchesSecretsFile({ tool_name: tool, tool_input: input = {} }) {
  if (FILE_TOOLS.includes(tool)) return isSecretsFile(input.file_path ?? input.notebook_path ?? '');
  if (tool === 'Bash') return shellWritesSecretsFile(input.command ?? '');
  return false;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (touchesSecretsFile(JSON.parse(readFileSync(0, 'utf8')))) {
    console.error(
      "Blocked: .env holds secrets, so it isn't edited from here. Ask the user to make the change themselves.",
    );
    process.exit(2);
  }
}
