// Syntax colouring for the command line and for files in the viewer.
// Each highlighter returns [class, text] pieces; the classes map to CSS
// variables per theme (index.template.html), so every theme colours the same way.

export type Piece = [cls: string, text: string];

/**
 * A command line, scanned like the lexer (same quote states), plus roles:
 * the first word of each command is the command (green if it exists, red if
 * not, like fish), -flags, $VARS, 'strings', operators and redirect targets.
 */
export function shellLine(line: string, isCommand: (w: string) => boolean): Piece[] {
  const out: Piece[] = [];
  const push = (cls: string, text: string) => {
    const last = out[out.length - 1];
    if (last && last[0] === cls) last[1] += text; else out.push([cls, text]);
  };
  let i = 0, expectCmd = true, expectTarget = false;
  while (i < line.length) {
    const c = line[i];
    if (c === " " || c === "\t") { push("", c); i++; continue; }
    if (c === "|") { push("sy-op", c); i++; expectCmd = true; expectTarget = false; continue; }
    if (c === "<" || c === ">") {
      const op = line[i + 1] === c ? c + c : c;
      push("sy-redir", op); i += op.length; expectTarget = true; continue;
    }
    // A word: collect its pieces, then decide its role.
    const pieces: Piece[] = [];
    let word = "";
    while (i < line.length && !" \t|<>".includes(line[i])) {
      const q = line[i];
      if (q === "'" || q === '"') {
        let j = i + 1;
        while (j < line.length && line[j] !== q) j++;
        const s = line.slice(i, Math.min(j + 1, line.length));
        if (q === '"') {
          // $VAR stays visible inside double quotes.
          for (const part of s.split(/(\$(?:\?|[A-Za-z_][A-Za-z0-9_]*))/)) if (part) pieces.push([part.startsWith("$") && part.length > 1 ? "sy-var" : "sy-str", part]);
        } else pieces.push(["sy-str", s]);
        word += s.replace(/['"]/g, ""); i = j + 1; continue;
      }
      const m = /^\$(\?|[A-Za-z_][A-Za-z0-9_]*)/.exec(line.slice(i));
      if (m) { pieces.push(["sy-var", m[0]]); word += m[0]; i += m[0].length; continue; }
      pieces.push(["", q]); word += q; i++;
    }
    let role = "";
    if (expectTarget) { role = "sy-path"; expectTarget = false; }
    else if (expectCmd) { role = word.includes("$") || isCommand(word) ? "sy-cmd" : "sy-bad"; expectCmd = false; }
    else if (word.startsWith("-") && word.length > 1) role = "sy-flag";
    for (const [cls, text] of pieces) push(cls || role, text);
  }
  return out;
}

const C_KEYWORDS = /^(?:if|else|while|for|do|return|break|continue|switch|case|default|static|const|struct|typedef|enum|union|sizeof|extern|goto|void|int|char|long|short|unsigned|signed|float|double|size_t|bool|t_[a-z_]+|NULL|TRUE|FALSE)$/;

/** C and headers: comments, preprocessor lines, strings, chars, numbers, keywords and types. */
function c(text: string): Piece[] {
  const out: Piece[] = [];
  const re = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|(^[ \t]*#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b\d+(?:\.\d+)?[uUlLfF]*\b|\b0x[0-9a-fA-F]+\b)|([A-Za-z_][A-Za-z0-9_]*)(\s*\()?/gm;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(["", text.slice(last, m.index)]);
    if (m[1]) out.push(["sy-com", m[1]]);
    else if (m[2]) out.push(["sy-pre", m[2]]);
    else if (m[3]) out.push(["sy-str", m[3]]);
    else if (m[4]) out.push(["sy-num", m[4]]);
    else if (m[5]) {
      out.push([C_KEYWORDS.test(m[5]) ? "sy-kw" : m[6] ? "sy-fn" : "", m[5]]);
      if (m[6]) out.push(["", m[6]]);
    }
    last = re.lastIndex;
  }
  if (last < text.length) out.push(["", text.slice(last)]);
  return out;
}

/** Scripts and Makefiles: comments per line, then the shell colouring or variables/targets. */
function lines(text: string, each: (line: string) => Piece[]): Piece[] {
  const out: Piece[] = [];
  text.split("\n").forEach((l, i) => {
    if (i) out.push(["", "\n"]);
    const hash = l.trimStart().startsWith("#");
    out.push(...(hash ? [["sy-com", l] as Piece] : each(l)));
  });
  return out;
}

function make(l: string): Piece[] {
  const t = /^([A-Za-z0-9_.%/$() -]+?)(\s*:)(?!=)/.exec(l);
  if (t && !l.startsWith("\t")) return [["sy-fn", t[1]], ["sy-op", t[2]], ...vars(l.slice(t[0].length))];
  const v = /^([A-Z_a-z][A-Za-z0-9_]*)(\s*[:+?]?=)/.exec(l);
  if (v) return [["sy-var", v[1]], ["sy-op", v[2]], ...vars(l.slice(v[0].length))];
  return vars(l);
}
const vars = (s: string): Piece[] => s.split(/(\$\([A-Za-z_@<^]+\)|\$[@<^])/).filter(Boolean).map((p) => [p.startsWith("$") ? "sy-var" : "", p]);

function markdown(l: string): Piece[] {
  if (/^#{1,6} /.test(l)) return [["sy-kw", l]];
  if (/^( {4}|\t)/.test(l)) return [["sy-str", l]];
  return l.split(/(`[^`]+`)/).filter(Boolean).map((p) => [p.startsWith("`") ? "sy-str" : "", p]);
}

/** Pick a highlighter by file name, or by a #! line. */
export function highlightFile(name: string, text: string, isCommand: (w: string) => boolean): Piece[] {
  const base = name.split("/").pop() ?? "";
  if (/\.[ch]$/.test(base)) return c(text);
  if (/^(Makefile|makefile|GNUmakefile)$|\.mk$/.test(base)) return lines(text, make);
  if (/\.md$|^README/.test(base)) return lines(text, markdown);
  if (/\.sh$|^\.profile$|^\.bashrc$/.test(base) || text.startsWith("#!")) return lines(text, (l) => shellLine(l, isCommand));
  return [["", text]];
}

/** Pieces to DOM nodes. textContent only: file content never becomes markup. */
export function toNodes(pieces: Piece[]): Node[] {
  return pieces.map(([cls, text]) => {
    if (!cls) return document.createTextNode(text);
    const s = document.createElement("span");
    s.className = cls;
    s.textContent = text;
    return s;
  });
}
