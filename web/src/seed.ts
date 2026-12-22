// The starting tree: a home directory that looks lived in. The project's own
// C sources are copied in at build time (sources.gen.ts), so `cat`, `grep`
// and the viewer work on the real code of the shell you are typing into.
import { Fs } from "./fs";
import { SOURCES } from "./sources.gen";

const day = (s: string) => Date.parse(s);
const L = (...l: string[]) => l.join("\n") + "\n";

export function seed(programs: string[]): Fs {
  const fs = new Fs();
  const t0 = day("2022-03-12T16:56:37Z");
  for (const d of ["/bin", "/etc", "/tmp", "/var/log", "/home/guest/notes", "/home/guest/scripts", "/home/guest/projects/unix-shell/src", "/home/guest/projects/unix-shell/include"]) fs.mkdir(d, true);
  for (const p of programs) { fs.write(`/bin/${p}`, p, false, t0); (fs.get(`/bin/${p}`) as { exec?: boolean }).exec = true; }

  const files: [string, string, string, boolean?][] = [
    ["/etc/motd", "2022-03-12T09:00:00Z", L("Welcome to unix-shell, running in your browser.", "Your files are saved in this browser. Reset wipes them.")],
    ["/etc/hostname", "2022-02-01T10:00:00Z", L("unix-shell")],
    ["/etc/os-release", "2022-02-01T10:00:00Z", L('NAME="unix-shell"', 'PRETTY_NAME="unix-shell (browser edition)"', "ID=unix-shell", 'VERSION="1.0"', 'HOME_URL="https://mlrcbsousa.github.io/unix-shell/"')],
    ["/etc/passwd", "2022-02-01T10:00:00Z", L("root:x:0:0:root:/root:/bin/unix-shell", "guest:x:1000:1000:Guest:/home/guest:/bin/unix-shell")],
    ["/etc/shells", "2022-02-01T10:00:00Z", L("/bin/unix-shell")],
    ["/var/log/unix-shell.log", "2022-03-12T16:58:02Z", L("[2022-03-12 16:57:10] build ok: cc -Wall -Wextra -Werror", "[2022-03-12 16:57:41] style check: OK", "[2022-03-12 16:58:02] tests: 214 passed, 0 failed")],
    ["/home/guest/README.md", "2022-03-12T17:02:11Z", L(
      "# Welcome",
      "",
      "This is unix-shell, a small Unix shell written in C, ported to TypeScript so it runs in your browser.",
      "The lexer, parser and executor follow the C code. Programs in /bin are small TypeScript functions.",
      "",
      "Everything you create is saved in this browser, so it is still here after a reload.",
      "",
      "## Try",
      "",
      "    cat fruits | sort | uniq -c | sort -rn",
      "    less projects/unix-shell/src/lexer.c",
      "    edit notes/todo.txt",
      "    ./scripts/hello.sh",
      "    theme list",
      "",
    )],
    ["/home/guest/.profile", "2022-02-03T11:20:00Z", L("# Read by a login shell. This shell has no startup file, so this is for show.", "export EDITOR=edit", "export PAGER=less", 'export PS1="~$ "')],
    ["/home/guest/fruits", "2022-02-19T18:40:00Z", L("banana", "apple", "cherry", "apple", "banana", "apple", "date")],
    ["/home/guest/notes/todo.txt", "2022-03-01T21:14:00Z", L("write the lexer", "write the parser", "handle signals", "pass the evaluation")],
    ["/home/guest/notes/grammar.txt", "2022-02-21T15:30:00Z", L(
      "<command line>   ::= <command> '|' <command line> | <command>",
      "<command>        ::= <simple command> <redirections> | <simple command>",
      "<simple command> ::= <cmd path> <token list>",
    )],
    ["/home/guest/scripts/hello.sh", "2022-03-05T19:00:00Z", L(
      "#!/bin/unix-shell",
      "# A script: each line runs in a child shell that shares the files.",
      'echo "hello, $USER"',
      "echo \"you are in $PWD\"",
      "ls $HOME/notes | wc -l",
    ), true],
    ["/home/guest/scripts/wordcount.sh", "2022-03-06T10:12:00Z", L(
      "#!/bin/unix-shell",
      "# Count the words in the C sources, most common first.",
      "cat $HOME/projects/unix-shell/src/lexer.c | tr ' ' '\\n' | grep -v '^$' | sort | uniq -c | sort -rn | head -n 8",
    ), true],
  ];
  for (const [path, date, data, exec] of files) {
    fs.write(path, data, false, day(date));
    if (exec) (fs.get(path) as { exec?: boolean }).exec = true;
  }
  for (const [rel, data, date] of SOURCES) {
    const path = `/home/guest/projects/unix-shell/${rel}`;
    fs.mkdir(path.slice(0, path.lastIndexOf("/")), true);
    fs.write(path, data, false, day(date));
  }
  // Directory times: newest child, so ls -l looks consistent.
  const settle = (e = fs.root): number => {
    if (e.kind === "file") return e.mtime;
    const t = Math.max(t0, ...[...e.children.values()].map(settle));
    e.mtime = t;
    return t;
  };
  settle();
  return fs;
}
