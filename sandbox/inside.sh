#!/bin/sh
# Runs inside i386/ubuntu:bionic (see build.sh).
set -eu
if [ -n "$APT_PROXY" ]; then
  sed -i 's|http://|https://|' /etc/apt/sources.list
  printf 'Acquire::https::Proxy "%s"; Acquire::https::CAInfo "/ca.crt";\n' "$APT_PROXY" > /etc/apt/apt.conf.d/99proxy
fi
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq --no-install-recommends gcc libc6-dev make libreadline-dev busybox-static cpio gzip >/dev/null
cd /tmp && apt-get download -qq "$(apt-cache depends linux-image-generic | awk '/Depends: linux-image-[0-9]/{print $2; exit}')"
dpkg-deb -x linux-image-*.deb kernel && cp kernel/boot/vmlinuz-* /out/bzImage

# The shell (binary: unix-shell), static, from the repo's sources (same flags as the Makefile).
cp -r /src /tmp/ms && cd /tmp/ms && make -s -C libft >/dev/null
gcc -O2 -std=gnu11 -fcommon -Iinclude -Ilibft/include $(sed -n '/^SRC/,/^$/p' Makefile | tr -d '\\' | sed 's/SRC[^=]*=//') \
  -Llibft -lft -lreadline -ltinfo -static -o /tmp/unix-shell
strip /tmp/unix-shell

# Root file system: busybox applets, the shell as the login shell, a home.
r=/tmp/root && mkdir -p $r/bin $r/sbin $r/etc $r/proc $r/sys $r/dev $r/tmp $r/root $r/home/guest/notes
cp /bin/busybox $r/bin/ && for a in $(/bin/busybox --list); do [ -e $r/bin/$a ] || ln -s busybox $r/bin/$a; done
cp /tmp/unix-shell $r/bin/unix-shell
# terminfo, so readline knows the arrow keys and line editing of xterm.js
mkdir -p $r/lib/terminfo/x $r/lib/terminfo/v $r/lib/terminfo/l $r/lib/terminfo/d
cp /lib/terminfo/x/xterm /lib/terminfo/x/xterm-256color $r/lib/terminfo/x/; cp /lib/terminfo/v/vt100 $r/lib/terminfo/v/
cp /lib/terminfo/l/linux $r/lib/terminfo/l/; cp /lib/terminfo/d/dumb $r/lib/terminfo/d/
printf 'root:x:0:0:root:/root:/bin/unix-shell\nguest:x:1000:1000:Guest:/home/guest:/bin/unix-shell\n' > $r/etc/passwd
printf 'root:x:0:\nguest:x:1000:\n' > $r/etc/group
printf 'banana\napple\ncherry\napple\nbanana\napple\ndate\n' > $r/home/guest/fruits
printf 'write the lexer\nwrite the parser\nhandle signals\npass the evaluation\n' > $r/home/guest/notes/todo.txt
# The shell's own sources, without the school header block.
mkdir -p $r/home/guest/projects/unix-shell && cp -r /src/src /src/include /src/unix_shell.c /src/Makefile $r/home/guest/projects/unix-shell/
for f in $(find $r/home/guest/projects -type f); do
  awk 'NR==1 && /^(\/\*|#) \*+/ {skip=1; next} skip && /^(\/\*|#) \*+/ {skip=0; getline; if ($0 != "") print; next} !skip' "$f" > "$f.t" && mv "$f.t" "$f"
done
chown -R 1000:1000 $r/home/guest
cat > $r/init <<'INIT'
#!/bin/busybox sh
mount -t proc proc /proc; mount -t sysfs sys /sys; mount -t devtmpfs dev /dev 2>/dev/null
hostname sandbox
# The page passes the terminal size on the kernel command line (cols=, rows=).
for kv in $(cat /proc/cmdline); do case $kv in cols=*) c=${kv#cols=};; rows=*) w=${kv#rows=};; esac; done
[ -n "${c:-}" ] && stty -F /dev/console cols "$c" rows "${w:-24}" 2>/dev/null
echo; echo "Linux $(uname -r), emulated in your browser."
echo "This is the real C shell (unix-shell)."
echo "Programs: busybox (ls, grep, vi, top...)."
echo "Your files stay in this browser, and nothing leaves it."; echo
# Files that survive a visit: the page keeps /home/guest in IndexedDB and
# talks to us on the second serial port (ttyS1), in uuencode -m text.
#   we send HELLO; the page answers NONE or the last saved tarball, then a
#   line "END" (busybox sed reads one line ahead, so it needs a line after ====);
#   then, whenever something under /home/guest changes, we send a new tarball.
s1=/dev/ttyS1
# Keep ttyS1 open on fd 3 for good: a serial tty nobody holds open drops input.
if [ -e $s1 ] && exec 3<>$s1 && stty raw -echo <&3 2>/dev/null; then
  echo HELLO >&3
  timeout -t 15 sed -n '/^NONE$/q; p; /^====$/q' <&3 > /tmp/restore.uu 2>/dev/null
  if grep -q '^begin-base64' /tmp/restore.uu && uudecode -o /tmp/home.tgz /tmp/restore.uu && tar xzf /tmp/home.tgz -C /home 2>/dev/null; then
    echo "Your files from last time are back in /home/guest."
  fi
  rm -f /tmp/restore.uu /tmp/home.tgz
  # Change check: a checksum of the tar (mtimes have 1 s resolution, too coarse).
  last=$(tar cf - -C /home guest 2>/dev/null | md5sum)
  ( while sleep 2; do
      now=$(tar cf - -C /home guest 2>/dev/null | md5sum)
      if [ "$now" != "$last" ]; then
        last=$now
        tar czf - -C /home guest 2>/dev/null | uuencode -m home.tgz >&3
      fi
    done ) &
fi
cd /home/guest
export HOME=/home/guest USER=guest PATH=/bin:/sbin TERM=xterm-256color
while true; do setsid cttyhack /bin/unix-shell; echo "[unix-shell exited with $?]"; done
INIT
chmod +x $r/init
cd $r && find . | cpio -o -H newc 2>/dev/null | gzip -9 > /out/initrd.gz
chmod 644 /out/bzImage /out/initrd.gz
