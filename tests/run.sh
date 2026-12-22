#!/usr/bin/env bash
# Compares the shell (./unix-shell) with bash on every script in tests/cases/.
# For each case: same stdout and same exit code, run in a fresh temp directory.
# The shell runs at its interactive prompt in a pseudo-terminal (tests/pty_run.py), the way
# people use it. A terminal merges stderr into the output, so its error lines
# ("unix-shell: ...") and the "exit" line are dropped before comparing; bash's stderr is ignored.
# MODE=pty (default), stdin (script piped to stdin) or file (script path as argv[1]).
# Usage: [MODE=...] tests/run.sh [./unix-shell] [case-name ...]
set -u
ROOT=$(cd "$(dirname "$0")/.." && pwd)
SHELL_BIN=$(cd "$ROOT" && realpath "${1:-./unix-shell}")
shift || true
CASES=("$@")
[ ${#CASES[@]} -eq 0 ] && CASES=($(cd "$ROOT/tests/cases" && ls *.sh | sed 's/\.sh$//'))

pass=0; fail=0; failed=()
for name in "${CASES[@]}"; do
	script="$ROOT/tests/cases/$name.sh"
	a=$(mktemp -d); b=$(mktemp -d)
	(cd "$a" && env -i PATH="$PATH" HOME=/home/test bash "$script" >stdout 2>/dev/null </dev/null; echo $? >code)
	(cd "$b" && case "${MODE:-pty}" in
		stdin) env -i PATH="$PATH" HOME=/home/test timeout 20 "$SHELL_BIN" <"$script" >raw 2>/dev/null ;;
		file) env -i PATH="$PATH" HOME=/home/test timeout 20 "$SHELL_BIN" "$script" >raw 2>/dev/null </dev/null ;;
		*) env -i PATH="$PATH" HOME=/home/test timeout 20 python3 "$ROOT/tests/pty_run.py" "$SHELL_BIN" "$script" >raw </dev/null ;;
		esac; echo $? >code
		grep -v -e '^unix-shell: ' -e '^exit$' raw >stdout || true)
	if cmp -s "$a/stdout" "$b/stdout" && cmp -s "$a/code" "$b/code"; then
		pass=$((pass + 1)); printf '  ok    %s\n' "$name"
	else
		fail=$((fail + 1)); failed+=("$name"); printf '  FAIL  %s\n' "$name"
		diff -u --label "bash (exit $(cat "$a/code"))" --label "unix-shell (exit $(cat "$b/code"))" \
			"$a/stdout" "$b/stdout" | sed 's/^/        /' | head -20
	fi
	rm -rf "$a" "$b"
done
printf '\n%d passed, %d failed%s\n' "$pass" "$fail" "${failed[*]:+ (${failed[*]})}"
[ "$fail" -eq 0 ]
