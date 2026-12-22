# unix-shell

A small Unix shell in C: a hand-written lexer, a recursive-descent parser that builds a syntax tree, and an executor with pipes, redirections, heredocs, quoting, environment variables and builtins. The binary it builds is `./unix-shell`.

> Personal learning project, written with [josantos](https://github.com/J0Santos), about how a shell turns a line of text into running processes.

**[Try it in the browser](https://mlrcbsousa.github.io/unix-shell/demo/)** · **[Documentation](https://mlrcbsousa.github.io/unix-shell/)** · **[Real Linux in the browser](https://mlrcbsousa.github.io/unix-shell/demo/linux/)**

[![Tests](https://github.com/mlrcbsousa/unix-shell/actions/workflows/test.yml/badge.svg)](https://github.com/mlrcbsousa/unix-shell/actions/workflows/test.yml)
[![Docs](https://github.com/mlrcbsousa/unix-shell/actions/workflows/pages.yml/badge.svg)](https://github.com/mlrcbsousa/unix-shell/actions/workflows/pages.yml)

![The browser version: a terminal and the syntax tree of each line](docs/assets/web-demo.png)

## Quick start

```bash
sudo apt-get install -y gcc make libreadline-dev pkg-config   # macOS: brew install readline pkg-config
make run
```

Or with only Docker: `make docker`. Run `make help` for every target.

```bash
~$ cat Makefile | grep -c '\.c'
~$ echo "$USER is in $PWD" > who.txt
~$ cat << EOF
> hello $USER
> EOF
```

## Features

- Pipes `|`, redirections `<` `>` `>>` and heredocs `<<`
- Single and double quotes, `$VAR` and `$?` expansion
- Builtins: `echo -n`, `cd`, `pwd`, `export`, `unset`, `env`, `exit`
- Programs found through `$PATH`, run with `fork` and `execve`
- readline editing and history; <kbd>Ctrl</kbd>+<kbd>C</kbd>, <kbd>Ctrl</kbd>+<kbd>D</kbd>, <kbd>Ctrl</kbd>+<kbd>\\</kbd> behave like bash

## How it works

```text
readline -> lexer (words, operators) -> expansion ($VAR, quotes) -> parser (syntax tree) -> executor (pipe, fork, execve)
```

The grammar, the parser and the executor are explained in the [architecture docs](https://mlrcbsousa.github.io/unix-shell/architecture/).

## Layout

```
unix_shell.c         read-eval loop
src/lexer*.c        state-machine lexer and expansion
src/parser*.c       recursive-descent parser, src/astree.c syntax tree
src/execute*.c      pipelines and redirections, src/run*.c fork + execve
src/builtins*.c     the seven builtins, src/env*.c environment
libft/              shared C library (mlrcbsousa/c-stdlib), pinned in libft.lock
tests/              bash-comparison tests (make test)
web/                browser version (TypeScript) and Playwright tests
website/, docs/     docs site
```

## Tests

`make test` runs each script in `tests/cases/` with bash and with this shell, three ways (typed at the prompt in a pseudo-terminal, piped to stdin, and as a script file), and compares the output and exit code.

## Resources

- [Abstract syntax tree](https://en.wikipedia.org/wiki/Abstract_syntax_tree)
- [Backus–Naur form](https://en.wikipedia.org/wiki/Backus%E2%80%93Naur_form)
- [Lexical analysis](https://en.wikipedia.org/wiki/Lexical_analysis)
- [Bash reference manual](https://www.gnu.org/software/bash/manual/bash.html)

## AI usage

An AI assistant helped with the documentation, the tests, the browser version and explanations of the code.
