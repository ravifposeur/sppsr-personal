use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
use std::path::PathBuf;
use std::time::Duration;

use cms_api::auth::hash_password;
use cms_api::{build_app, AppConfig};
use tokio::net::TcpListener;

#[tokio::main]
async fn main() {
    let mut args = std::env::args().skip(1);
    if let Some(flag) = args.next() {
        match flag.as_str() {
            "--hash-password" => {
                let Some(password) = args.next() else {
                    eprintln!("usage: cms-api --hash-password <password>");
                    std::process::exit(2);
                };
                match hash_password(&password) {
                    Ok(hash) => {
                        println!("{hash}");
                        return;
                    }
                    Err(err) => {
                        eprintln!("{err}");
                        std::process::exit(1);
                    }
                }
            }
            "--healthcheck" => {
                let target = args.next().unwrap_or_else(|| "127.0.0.1:8080".to_string());
                match run_healthcheck(&target) {
                    Ok(()) => return,
                    Err(err) => {
                        eprintln!("healthcheck failed ({target}): {err}");
                        std::process::exit(1);
                    }
                }
            }
            other => {
                eprintln!("unknown argument: {other}");
                std::process::exit(2);
            }
        }
    }

    let admin_password_hash = std::env::var("ADMIN_PASSWORD_HASH").unwrap_or_else(|_| {
        eprintln!("ADMIN_PASSWORD_HASH env var is required (generate with --hash-password)");
        std::process::exit(1);
    });
    if admin_password_hash.contains("CHANGE_ME") || !admin_password_hash.starts_with("$argon2") {
        eprintln!("ADMIN_PASSWORD_HASH must be a valid Argon2 PHC hash (not placeholder text)");
        std::process::exit(1);
    }

    let cookie_secure = matches!(
        std::env::var("COOKIE_SECURE").as_deref(),
        Ok("1") | Ok("true") | Ok("TRUE")
    );

    let session_secret_raw = std::env::var("SESSION_SECRET").unwrap_or_else(|_| {
        eprintln!("SESSION_SECRET env var is required");
        std::process::exit(1);
    });
    if session_secret_raw.contains("change-this") || session_secret_raw.contains("CHANGE_ME") {
        eprintln!("SESSION_SECRET must not use placeholder text");
        std::process::exit(1);
    }

    let min_secret_len = if cookie_secure { 32 } else { 16 };
    let session_secret = session_secret_raw.into_bytes();
    if session_secret.len() < min_secret_len {
        eprintln!("SESSION_SECRET must be at least {min_secret_len} bytes");
        std::process::exit(1);
    }

    let database_path = PathBuf::from(
        std::env::var("DATABASE_PATH").unwrap_or_else(|_| "cms.db".to_string()),
    );
    let uploads_dir = PathBuf::from(
        std::env::var("UPLOADS_DIR").unwrap_or_else(|_| "uploads".to_string()),
    );
    let bind_addr =
        std::env::var("BIND_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".to_string());
    let cors_origins = std::env::var("CORS_ORIGIN")
        .unwrap_or_else(|_| "http://127.0.0.1:5173,http://localhost:5173".to_string())
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();

    let (app, state) = build_app(AppConfig {
        database_path,
        uploads_dir,
        admin_password_hash,
        session_secret,
        cookie_secure,
        cors_origins,
    })
    .unwrap_or_else(|err| {
        eprintln!("{err}");
        std::process::exit(1);
    });

    let addr: SocketAddr = bind_addr.parse().unwrap_or_else(|err| {
        eprintln!("invalid BIND_ADDR '{bind_addr}': {err}");
        std::process::exit(1);
    });

    let listener = TcpListener::bind(addr).await.unwrap_or_else(|err| {
        eprintln!("failed to bind {addr}: {err}");
        std::process::exit(1);
    });

    println!("cms-api listening on http://{addr}");
    if let Err(err) = axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await
    {
        eprintln!("server error: {err}");
        std::process::exit(1);
    }

    if let Err(err) = state.db.checkpoint() {
        eprintln!("wal checkpoint warning during shutdown: {err:?}");
    }
    println!("cms-api stopped cleanly");
}

fn run_healthcheck(target: &str) -> Result<(), String> {
    let addr = target
        .to_socket_addrs()
        .map_err(|e| format!("resolve error: {e}"))?
        .next()
        .ok_or_else(|| "no socket address resolved".to_string())?;

    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(2))
        .map_err(|e| format!("connect error: {e}"))?;
    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(2)));

    stream
        .write_all(b"GET /api/health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
        .map_err(|e| format!("write error: {e}"))?;

    let mut response = String::new();
    stream
        .read_to_string(&mut response)
        .map_err(|e| format!("read error: {e}"))?;

    let status_ok = response.starts_with("HTTP/1.1 200") || response.starts_with("HTTP/1.0 200");
    let db_ok = response.contains("\"db_ok\":true") || response.contains("\"db_ok\": true");
    if status_ok && db_ok {
        Ok(())
    } else {
        Err("unhealthy status or database probe failure".to_string())
    }
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };

    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut stream) => {
                stream.recv().await;
            }
            Err(err) => {
                eprintln!("failed to install SIGTERM handler: {err}");
                std::future::pending::<()>().await;
            }
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {}
        _ = terminate => {}
    }
}
