#!/bin/sh
# Vendor c-stdlib into a project, pinned to a release, and check it hasn't drifted.
#
#   sh libft/sync.sh 2.0.0        fetch release v2.0.0 into ./libft and write ./libft.lock
#   sh libft/sync.sh 2.0.0 <sha>  fetch that commit (must hold VERSION 2.0.0) instead of the tag
#   sh libft/sync.sh --check      exit 1 if ./libft differs from what libft.lock pins
#   LIBFT_SRC=../c-stdlib sh libft/sync.sh 2.0.0   copy from a local checkout instead
#
# The copy keeps every project building offline with a plain `make`, and the
# lock file says which release it is, so the pipeline can map who uses what.
set -eu
DIR=${LIBFT_DIR:-libft}
LOCK=${LIBFT_LOCK:-libft.lock}
REPO=${LIBFT_REPO:-manuel-software/c-stdlib}

tree_hash() { # stable hash of the vendored files (names and contents)
	(cd "$DIR" && find . -type f ! -name '*.o' ! -name '*.a' ! -path './obj/*' | LC_ALL=C sort | while read -r f; do
		printf '%s\n' "$f"; cat "$f"; done) | { sha256sum 2>/dev/null || shasum -a 256; } | cut -d' ' -f1
}

if [ "${1:-}" = "--check" ]; then
	[ -f "$LOCK" ] || { echo "no $LOCK: run sync.sh <version> first" >&2; exit 1; }
	want=$(sed -n 's/^sha256=//p' "$LOCK"); version=$(sed -n 's/^version=//p' "$LOCK")
	got=$(tree_hash)
	if [ "$got" != "$want" ]; then
		echo "$DIR/ differs from c-stdlib $version pinned in $LOCK." >&2
		echo "Change c-stdlib upstream ($REPO), release it, then run: sh $DIR/sync.sh <new version>" >&2
		exit 1
	fi
	echo "$DIR/ matches c-stdlib $version"
	exit 0
fi

version=${1:?usage: sync.sh <version> [commit] | --check}
version=${version#v}
ref=${2:-v$version}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
if [ -n "${LIBFT_SRC:-}" ]; then
	src=$LIBFT_SRC
else
	curl -fsSL "https://codeload.github.com/$REPO/tar.gz/$ref" | tar xz -C "$tmp"
	src=$(find "$tmp" -mindepth 1 -maxdepth 1 -type d | head -1)
fi
[ "$(cat "$src/VERSION")" = "$version" ] || { echo "$src is c-stdlib $(cat "$src/VERSION"), not $version" >&2; exit 1; }
rm -rf "$DIR.new" && mkdir -p "$DIR.new"
cp -R "$src/src" "$src/include" "$src/Makefile.lib" "$src/VERSION" "$src/sync.sh" "$DIR.new/"
mv "$DIR.new/Makefile.lib" "$DIR.new/Makefile"
rm -rf "$DIR" && mv "$DIR.new" "$DIR"
printf 'version=%s\nrepo=%s\nref=%s\nsha256=%s\n' "$version" "$REPO" "${LIBFT_SRC:+local}${LIBFT_SRC:-$ref}" "$(tree_hash)" > "$LOCK"
echo "c-stdlib $version -> $DIR/ ($(find "$DIR/src" -name '*.c' | wc -l | tr -d ' ') functions), $LOCK written"
