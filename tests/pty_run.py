#!/usr/bin/env python3
"""Run a script through the shell's interactive prompt in a pseudo-terminal.

Sends one line at a time, waits for the next prompt, and prints what the
commands wrote. Usage: pty_run.py ./unix-shell case.sh   (exit code = shell's)
"""
import os, pty, re, select, sys, time

PROMPTS = (b"~$ ", b"> ")
ANSI = re.compile(rb"\x1b\[[0-9;?]*[A-Za-z]|\x1b[()][A-Z0-9]|\r")


def read_until_prompt(fd, timeout=5.0):
    buf, end = b"", time.time() + timeout
    while time.time() < end:
        r, _, _ = select.select([fd], [], [], 0.05)
        if r:
            try:
                chunk = os.read(fd, 4096)
            except OSError:
                return buf, True
            if not chunk:
                return buf, True
            buf += chunk
            if ANSI.sub(b"", buf).endswith(PROMPTS):
                # settle: make sure nothing else follows the prompt
                r, _, _ = select.select([fd], [], [], 0.15)
                if not r:
                    return buf, False
    return buf, False


def main():
    shell, script = sys.argv[1], sys.argv[2]
    pid, fd = pty.fork()
    if pid == 0:
        os.execv(shell, [shell])
    lines = open(script, "rb").read().splitlines()
    out, dead = read_until_prompt(fd)
    for line in lines:
        if dead:
            break
        os.write(fd, line + b"\n")
        chunk, dead = read_until_prompt(fd)
        text = ANSI.sub(b"", chunk)
        # drop the echoed input line, and the trailing prompt
        text = text.split(b"\n", 1)[1] if b"\n" in text else b""
        for p in PROMPTS:
            if text.endswith(p):
                text = text[: -len(p)]
                break
        sys.stdout.buffer.write(text)
    if not dead:
        os.write(fd, b"exit\n")
        read_until_prompt(fd, 2)
    _, status = os.waitpid(pid, 0)
    sys.stdout.flush()
    sys.exit(os.WEXITSTATUS(status) if os.WIFEXITED(status) else 128 + os.WTERMSIG(status))


main()
