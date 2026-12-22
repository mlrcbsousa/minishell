#!/usr/bin/env bash
# Piped stdin must run quietly: no terminal warnings, no prompt echo.
set -u
SHELL_BIN=$(realpath "${1:-./unix-shell}")
out=$(printf 'echo ok\n' | "$SHELL_BIN" 2>&1)
if [ "$out" = "ok" ]; then
	echo "  ok    noninteractive"
else
	echo "  FAIL  noninteractive: got [$out]"
	exit 1
fi
