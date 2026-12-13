# Multi-stage Dockerfile for cms-api (single-binary Rust + SQLite WAL + WebP)
FROM rust:1-bookworm AS api-builder

WORKDIR /build
COPY cms-api/Cargo.toml cms-api/Cargo.lock ./
RUN mkdir -p src migrations \
  && printf 'fn main() {}\n' > src/main.rs \
  && touch src/lib.rs \
  && cargo build --release --locked \
  && rm -rf src migrations target/release/cms-api target/release/deps/cms_api* target/release/deps/libcms_api* target/release/.fingerprint/cms-api-*

COPY cms-api/migrations ./migrations
COPY cms-api/src ./src

RUN cargo clean -p cms-api --release \
  && cargo build --release --locked \
  && strip /build/target/release/cms-api

FROM debian:bookworm-slim AS runtime

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates sqlite3 \
  && rm -rf /var/lib/apt/lists/* \
  && groupadd --system --gid 10001 cms \
  && useradd --system --uid 10001 --gid 10001 --home /data --shell /usr/sbin/nologin cms

WORKDIR /data
COPY --from=api-builder /build/target/release/cms-api /usr/local/bin/cms-api

RUN chmod 755 /usr/local/bin/cms-api \
  && mkdir -p /data/uploads \
  && chown -R 10001:10001 /data

USER 10001:10001

ENV BIND_ADDR=0.0.0.0:8080 \
    DATABASE_PATH=/data/cms.db \
    UPLOADS_DIR=/data/uploads \
    COOKIE_SECURE=true

EXPOSE 8080
VOLUME ["/data"]

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD ["/usr/local/bin/cms-api", "--healthcheck", "127.0.0.1:8080"]

CMD ["/usr/local/bin/cms-api"]
