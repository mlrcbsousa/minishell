// Parser: recursive descent with backtracking over the grammar in the README
// (src/parser*.c). Each rule saves the token position, tries its first
// alternative and rewinds when it fails, exactly like the C functions.
//
//   <command line>   ::= <command> '|' <command line> | <command>
//   <command>        ::= <simple command> <redirect> <filename> <redirections> | <simple command>
//   <redirections>   ::= <redirect> <filename> <redirections> | (EMPTY)
//   <simple command> ::= <cmd path> <token list>
//   <token list>     ::= <token> <token list> | (EMPTY)
import type { Token, TokenType } from "./lexer";

export type Redirect = "<" | ">" | "<<" | ">>";
export type Node =
  | { type: "pipe"; left: Node; right: Node }
  | { type: "redirect"; op: Redirect; target: string; next: Node | null; command: Node }
  | { type: "command"; path: string; args: string[] };

export class ParseError extends Error {
  constructor(public token: string) { super(`syntax error near unexpected token \`${token}'`); }
}

const REDIRECTS: Redirect[] = ["<", ">", "<<", ">>"];

export function parse(tokens: Token[]): Node | null {
  if (!tokens.length) return null;
  let pos = 0;
  const peek = () => tokens[pos];
  const match = (type: TokenType): string | null => {
    const t = tokens[pos++];
    return t && t.type === type ? t.data : null;
  };

  function simpleCommand(): Node | null {
    const path = match("word");
    if (path === null) return null;
    const args: string[] = [];
    while (peek()?.type === "word") args.push(tokens[pos++].data);
    return { type: "command", path, args };
  }

  // <simple command> <op> <filename> <redirections>, one function per op in C (command_a..d)
  function commandWith(op: Redirect): Node | null {
    const command = simpleCommand();
    if (!command || match(op) === null) return null;
    const target = match("word");
    if (target === null) return null;
    return { type: "redirect", op, target, next: redirections(), command };
  }

  function redirections(): Node | null {
    for (const op of REDIRECTS) {
      const save = pos;
      if (match(op) !== null) {
        const target = match("word");
        if (target !== null) return { type: "redirect", op, target, next: redirections(), command: null as unknown as Node };
      }
      pos = save;
    }
    return null;
  }

  function command(): Node | null {
    const save = pos;
    for (const op of REDIRECTS) {
      const node = commandWith(op);
      if (node) return node;
      pos = save;
    }
    return simpleCommand();
  }

  function commandLine(): Node | null {
    const save = pos;
    const left = command();
    if (left && match("|") !== null) {
      const right = commandLine();
      if (right) return { type: "pipe", left, right };
    }
    pos = save;
    return command();
  }

  const tree = commandLine();
  if (!tree) throw new ParseError(tokens[0].data);
  if (pos < tokens.length) throw new ParseError(tokens[pos].data);
  return tree;
}

/** The tree as box-drawing text, for the "parse" panel. Node names match src/astree.c. */
export function render(node: Node | null): string {
  if (!node) return "(empty)";
  const out: string[] = [];
  const label = (n: Node): string =>
    n.type === "pipe" ? "PIPE"
    : n.type === "command" ? `CMDPATH ${n.path}`
    : `${{ "<": "REDIRECT_IN", ">": "REDIRECT_OUT", "<<": "HEREDOC", ">>": "APPEND" }[n.op]} ${n.target}`;
  const children = (n: Node): (Node | string)[] => {
    if (n.type === "pipe") return [n.left, n.right];
    if (n.type === "command") return n.args.map((a) => `ARGUMENT ${a}`);
    const list: (Node | string)[] = [];
    if (n.command) list.push(n.command);
    if (n.next) list.push(n.next);
    return list;
  };
  const walk = (n: Node | string, prefix: string, last: boolean, root: boolean) => {
    out.push(root ? (typeof n === "string" ? n : label(n)) : `${prefix}${last ? "└─ " : "├─ "}${typeof n === "string" ? n : label(n)}`);
    if (typeof n === "string") return;
    const kids = children(n);
    const next = root ? "" : prefix + (last ? "   " : "│  ");
    kids.forEach((k, i) => walk(k, next, i === kids.length - 1, false));
  };
  walk(node, "", true, true);
  return out.join("\n");
}
