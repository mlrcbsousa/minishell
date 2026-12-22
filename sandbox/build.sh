#!/bin/sh
# Builds a tiny i386 Linux that boots straight into the real C shell, for the
# in-browser PC emulator (v86) at /demo/linux/. Output in sandbox/out/:
#   bzImage      Ubuntu 18.04 i386 kernel (the last Ubuntu release with i386 kernels)
#   initrd.gz    busybox + a static unix-shell binary built from this repo + /init
# Runs in an i386 container, so it needs only Docker.
# Behind a TLS-intercepting proxy: APT_PROXY=http://host:port CA_BUNDLE=/path/ca.crt sh sandbox/build.sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p sandbox/out
ca=${CA_BUNDLE:-/dev/null}
docker run --rm --network host \
  -v "$PWD:/src:ro" -v "$PWD/sandbox/out:/out" -v "$ca:/ca.crt:ro" \
  -e APT_PROXY="${APT_PROXY:-}" \
  i386/ubuntu:bionic sh /src/sandbox/inside.sh
ls -la sandbox/out
