use std::net::SocketAddr;
use std::path::PathBuf;

use cms_api::auth::hash_password;
use cms_api::{build_app, AppConfig};
use tokio::net::TcpListener;

#[tokio::main]
async fn main() {
    let mut args = std::env::args().skip(1);
    if let Some(flag) = args.next() {
        if flag == "--hash-password" {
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
    }

    let admin_password_hash = std::env::var("ADMIN_PASSWORD_HASH").unwrap_or_else(|_| {
        eprintln!("ADMIN_PASSWORD_HASH env var is required (generate with --hash-password)");
        std::process::exit(1);
    });

    let session_secret = std::env::var("SESSION_SECRET")
        .unwrap_or_else(|_| {
            eprintln!("SESSION_SECRET env var is required");
            std::process::exit(1);
        })
        .into_bytes();

    if session_secret.len() < 16 {
        eprintln!("SESSION_SECRET must be at least 16 bytes");
        std::process::exit(1);
    }

    let cookie_secure = matches!(
        std::env::var("COOKIE_SECURE").as_deref(),
        Ok("1") | Ok("true") | Ok("TRUE")
    );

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

    let (app, _state) = build_app(AppConfig {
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
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
}
