// Lexer: the same state machine as src/lexer*.c.
// It walks the line one character at a time in one of three states (default,
// inside '...', inside "..."), cutting words at unquoted spaces and emitting
// the operators | < > << >>. Quotes stay in the word until expansion.

export type TokenType = "word" | "|" | "<" | ">" | "<<" | ">>";
export interface Token { type: TokenType; data: string; }

export class SyntaxError extends Error {}

export function lex(line: string): Token[] {
  const tokens: Token[] = [];
  let state: "default" | "quote" | "dquote" = "default";
  let word = "";
  const end = () => { if (word) { tokens.push({ type: "word", data: word }); word = ""; } };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (state === "quote") { word += c; if (c === "'") state = "default"; continue; }
    if (state === "dquote") { word += c; if (c === '"') state = "default"; continue; }
    if (c === "'") { state = "quote"; word += c; }
    else if (c === '"') { state = "dquote"; word += c; }
    else if (c === " " || c === "\t") end();
    else if (c === "|") { end(); tokens.push({ type: "|", data: "|" }); }
    else if (c === "<" || c === ">") {
      end();
      if (line[i + 1] === c) { tokens.push({ type: (c + c) as TokenType, data: c + c }); i++; }
      else tokens.push({ type: c, data: c });
    } else word += c;
  }
  if (state !== "default") throw new SyntaxError(`unexpected end of line: unclosed ${state === "quote" ? "'" : '"'}`);
  end();
  return tokens;
}

// Expansion and quote removal (src/lexer_2.c lexer_expand, get_expanded, get_stripped):
// $NAME and $? expand outside quotes and inside "...", never inside '...'.
// Returns null when an unquoted word expands to nothing, so it is dropped, as in bash.
export function expand(word: string, env: Map<string, string>, status: number): string | null {
  let out = "";
  let quoted = false;
  let state: "default" | "quote" | "dquote" = "default";
  for (let i = 0; i < word.length; i++) {
    const c = word[i];
    if (state === "quote") { if (c === "'") state = "default"; else out += c; continue; }
    if (c === "'" && state === "default") { state = "quote"; quoted = true; continue; }
    if (c === '"') { state = state === "dquote" ? "default" : "dquote"; quoted = true; continue; }
    if (c === "$") {
      const rest = word.slice(i + 1);
      if (rest[0] === "?") { out += String(status); i++; continue; }
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
      if (m) { out += env.get(m[0]) ?? ""; i += m[0].length; continue; }
    }
    out += c;
  }
  return out === "" && !quoted ? null : out;
}
