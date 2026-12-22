# Linux sandbox

A tiny i386 Linux that boots straight into the real C shell inside
[v86](https://github.com/copy/v86), a PC emulator compiled to WebAssembly.
The page is `/demo/linux/`; nothing runs on a server.

- `build.sh` builds `out/bzImage` (Ubuntu 18.04 i386 kernel) and `out/initrd.gz`
  (busybox, a static `unix-shell` binary from this repo, `/init`) in an `i386/ubuntu:bionic` container.
- `bios/` holds SeaBIOS and the VGA BIOS from the v86 repository (LGPL v3),
  committed so builds do not depend on a moving branch.
- `web/build.mjs` copies `out/`, `bios/` and v86's WebAssembly into `web/dist/linux/`
  when `out/` exists. CI runs `build.sh` first (see `.github/workflows/pages.yml`).

Boot to prompt takes about 4 s on a laptop.

Files: `/init` keeps `/home/guest` in sync with the page over `ttyS1` (uuencode -m text).
It sends `HELLO` at boot and restores what the page answers (or `NONE`), then sends a new
tarball whenever the tar's checksum changes (checked every 2 s). The page stores it in
IndexedDB (`unix-shell-linux`). Busybox `sed` reads one line ahead, so the page ends its
answer with an extra `END` line.
