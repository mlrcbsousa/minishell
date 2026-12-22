# Build and try the shell with only Docker installed: `make docker`.
FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends gcc make libc6-dev libreadline-dev pkg-config python3 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY . .
RUN make fclean >/dev/null && make -j"$(nproc)"
# Run the bash-comparison tests, then hand over an interactive shell.
CMD ["sh", "-c", "make test; exec ./unix-shell"]
