# Multi-stage Dockerfile for cms-api (single-binary Rust + SQLite WAL + WebP)
FROM rust:1.86-bookworm AS api-builder

WORKDIR /build
COPY cms-api/Cargo.toml cms-api/Cargo.lock ./
COPY cms-api/migrations ./migrations
COPY cms-api/src ./src

RUN cargo build --release --locked

FROM debian:bookworm-slim AS runtime

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates sqlite3 \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --system --home /data --shell /usr/sbin/nologin cms

WORKDIR /data
COPY --from=api-builder /build/target/release/cms-api /usr/local/bin/cms-api

RUN mkdir -p /data/uploads && chown -R cms:cms /data
USER cms

ENV BIND_ADDR=0.0.0.0:8080 \
    DATABASE_PATH=/data/cms.db \
    UPLOADS_DIR=/data/uploads \
    COOKIE_SECURE=true

EXPOSE 8080
VOLUME ["/data"]

CMD ["cms-api"]
