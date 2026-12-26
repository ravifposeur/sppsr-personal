pub mod auth;
pub mod db;
pub mod media;

use std::collections::HashMap;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::extract::{
    ConnectInfo, DefaultBodyLimit, FromRequestParts, Multipart, Path as AxumPath, Query,
    Request as AxumRequest, State,
};
use axum::http::request::Parts;
use axum::http::{header, HeaderMap, HeaderName, HeaderValue, Method, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};
use tower_http::cors::{AllowOrigin, CorsLayer};

use crate::auth::{
    build_session_cookie, clear_session_cookie, extract_session_token, sign_session,
    verify_password, verify_session, LoginRateLimiter, SESSION_TTL_SECS,
};
use crate::db::{
    AlbumPayload, Database, DbError, EntryPayload, GuestbookPayload, MediaUpdatePayload,
};
use crate::media::{
    is_safe_webp_filename, process_and_store_webp, MediaError, MediaSlot, MAX_RAW_UPLOAD_BYTES,
};

pub struct AppConfig {
    pub database_path: PathBuf,
    pub uploads_dir: PathBuf,
    pub admin_password_hash: String,
    pub session_secret: Vec<u8>,
    pub cookie_secure: bool,
    pub cors_origins: Vec<String>,
}

pub struct AppState {
    pub db: Database,
    pub uploads_dir: PathBuf,
    pub admin_password_hash: String,
    pub session_secret: Vec<u8>,
    pub cookie_secure: bool,
    pub site_url: String,
    pub started_at: Instant,
    pub limiter: LoginRateLimiter,
    pub guestbook_limiter: LoginRateLimiter,
    pub visit_cooldown: Mutex<HashMap<String, Instant>>,
}

pub type SharedState = Arc<AppState>;

pub fn build_app(config: AppConfig) -> Result<(Router, SharedState), String> {
    let db = Database::open(&config.database_path)
        .map_err(|e| format!("failed to initialize SQLite DB: {e}"))?;
    std::fs::create_dir_all(&config.uploads_dir)
        .map_err(|e| format!("failed to create uploads directory: {e}"))?;

    let site_url = config
        .cors_origins
        .iter()
        .map(|s| s.trim().trim_end_matches('/'))
        .find(|s| s.starts_with("https://"))
        .unwrap_or("https://superposer.space")
        .to_string();

    let state = Arc::new(AppState {
        db,
        uploads_dir: config.uploads_dir,
        admin_password_hash: config.admin_password_hash,
        session_secret: config.session_secret,
        cookie_secure: config.cookie_secure,
        site_url,
        started_at: Instant::now(),
        limiter: LoginRateLimiter::new(5, 60),
        guestbook_limiter: LoginRateLimiter::new(3, 600),
        visit_cooldown: Mutex::new(HashMap::new()),
    });

    let cors = build_cors_layer(&config.cors_origins);

    let router = Router::new()
        .route("/api/health", get(health))
        .route("/sitemap.xml", get(sitemap_xml))
        .route("/api/entries", get(list_entries))
        .route("/api/entries/{slug}", get(get_entry_by_slug))
        .route("/api/updates", get(list_updates))
        .route("/api/optics", get(list_optics))
        .route("/api/albums", get(list_albums))
        .route("/api/visits", get(get_visits))
        .route("/api/visits/hit", post(hit_visits))
        .route("/api/guestbook", get(list_guestbook).post(post_guestbook))
        .route("/uploads/{filename}", get(serve_upload))
        .route("/api/auth/login", post(login))
        .route("/api/auth/logout", post(logout))
        .route("/api/auth/me", get(auth_me))
        .route(
            "/api/admin/entries",
            get(admin_list_entries).post(admin_create_entry),
        )
        .route(
            "/api/admin/entries/{id}",
            get(admin_get_entry)
                .put(admin_update_entry)
                .delete(admin_delete_entry),
        )
        .route(
            "/api/admin/media",
            get(admin_list_media)
                .post(admin_upload_media)
                .layer(DefaultBodyLimit::max(MAX_RAW_UPLOAD_BYTES + 1024 * 1024)),
        )
        .route(
            "/api/admin/media/{id}",
            axum::routing::put(admin_update_media).delete(admin_delete_media),
        )
        .route(
            "/api/admin/albums",
            get(admin_list_albums).post(admin_create_album),
        )
        .route(
            "/api/admin/albums/{id}",
            axum::routing::put(admin_update_album).delete(admin_delete_album),
        )
        .route("/api/admin/guestbook", get(admin_list_guestbook))
        .route(
            "/api/admin/guestbook/{id}",
            axum::routing::delete(admin_delete_guestbook),
        )
        .layer(middleware::from_fn(security_headers))
        .layer(cors)
        .with_state(Arc::clone(&state));

    Ok((router, state))
}

async fn security_headers(req: AxumRequest, next: Next) -> Response {
    let sensitive_path = {
        let p = req.uri().path();
        p.starts_with("/api/admin/") || p.starts_with("/api/auth/")
    };
    let mut res = next.run(req).await;
    let headers = res.headers_mut();
    headers
        .entry(header::X_CONTENT_TYPE_OPTIONS)
        .or_insert(HeaderValue::from_static("nosniff"));
    headers
        .entry(HeaderName::from_static("referrer-policy"))
        .or_insert(HeaderValue::from_static("same-origin"));
    headers
        .entry(header::X_FRAME_OPTIONS)
        .or_insert(HeaderValue::from_static("DENY"));
    headers
        .entry(HeaderName::from_static("permissions-policy"))
        .or_insert(HeaderValue::from_static(
            "camera=(), microphone=(), geolocation=(), interest-cohort=()",
        ));
    headers
        .entry(HeaderName::from_static("cross-origin-resource-policy"))
        .or_insert(HeaderValue::from_static("same-origin"));
    if sensitive_path {
        headers
            .entry(header::CACHE_CONTROL)
            .or_insert(HeaderValue::from_static("no-store, private"));
    }
    res
}

fn build_cors_layer(origins: &[String]) -> CorsLayer {
    let parsed: Vec<HeaderValue> = origins
        .iter()
        .filter_map(|o| HeaderValue::from_str(o.trim()).ok())
        .collect();

    let allow_origin = if parsed.is_empty() {
        AllowOrigin::exact(HeaderValue::from_static("http://127.0.0.1:5173"))
    } else {
        AllowOrigin::list(parsed)
    };

    CorsLayer::new()
        .allow_origin(allow_origin)
        .allow_credentials(true)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::CONTENT_TYPE, header::ACCEPT])
}

#[derive(Debug)]
struct ApiError {
    status: StatusCode,
    message: String,
    retry_after: Option<&'static str>,
}

impl ApiError {
    fn new(status: StatusCode, message: impl Into<String>) -> Self {
        Self {
            status,
            message: message.into(),
            retry_after: None,
        }
    }
}

impl From<DbError> for ApiError {
    fn from(err: DbError) -> Self {
        match err {
            DbError::Validation(msg) => ApiError::new(StatusCode::BAD_REQUEST, msg),
            DbError::Conflict(msg) => ApiError::new(StatusCode::CONFLICT, msg),
            DbError::Internal(msg) => ApiError::new(StatusCode::INTERNAL_SERVER_ERROR, msg),
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let mut res = (self.status, Json(json!({ "error": self.message }))).into_response();
        if let Some(ra) = self.retry_after {
            if let Ok(val) = HeaderValue::from_str(ra) {
                res.headers_mut().insert(header::RETRY_AFTER, val);
            }
        }
        res
    }
}

struct AdminAuth;

impl FromRequestParts<SharedState> for AdminAuth {
    type Rejection = ApiError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        require_admin(&parts.headers, state)?;
        Ok(Self)
    }
}

fn require_admin(headers: &HeaderMap, state: &AppState) -> Result<(), ApiError> {
    let Some(token) = extract_session_token(headers) else {
        return Err(ApiError::new(StatusCode::UNAUTHORIZED, "authentication required"));
    };
    if !verify_session(&state.session_secret, &token) {
        return Err(ApiError::new(StatusCode::UNAUTHORIZED, "invalid or expired session"));
    }
    Ok(())
}

fn extract_client_ip(headers: &HeaderMap, req_extensions: Option<&ConnectInfo<SocketAddr>>) -> String {
    if let Some(cf_ip) = headers.get("cf-connecting-ip").and_then(|v| v.to_str().ok()) {
        let trimmed = cf_ip.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    if let Some(real_ip) = headers.get("x-real-ip").and_then(|v| v.to_str().ok()) {
        let trimmed = real_ip.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    if let Some(xff) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
        if let Some(first) = xff.split(',').next().map(str::trim).filter(|s| !s.is_empty()) {
            return first.to_string();
        }
    }
    if let Some(ConnectInfo(addr)) = req_extensions {
        return addr.ip().to_string();
    }
    "local".to_string()
}

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    uptime_s: u64,
    db_ok: bool,
}

async fn health(State(state): State<SharedState>) -> (StatusCode, Json<HealthResponse>) {
    let db_ok = state.db.health_check().is_ok();
    let status = if db_ok { "ok" } else { "degraded" };
    let code = if db_ok {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };
    (
        code,
        Json(HealthResponse {
            status,
            uptime_s: state.started_at.elapsed().as_secs(),
            db_ok,
        }),
    )
}

fn xml_escape(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(ch),
        }
    }
    out
}

async fn sitemap_xml(State(state): State<SharedState>) -> Result<Response, ApiError> {
    let entries = state.db.list_published_entries(None, None)?;
    let base = state.site_url.trim_end_matches('/');

    let mut xml = String::from(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n",
    );

    for (path, changefreq, priority) in [
        ("/", "weekly", "1.0"),
        ("/projects", "weekly", "0.9"),
        ("/writing", "weekly", "0.9"),
        ("/optics", "weekly", "0.8"),
        ("/about", "monthly", "0.8"),
        ("/guestbook", "weekly", "0.8"),
    ] {
        let loc = xml_escape(&format!("{base}{path}"));
        xml.push_str(&format!(
            "  <url>\n    <loc>{loc}</loc>\n    <changefreq>{changefreq}</changefreq>\n    <priority>{priority}</priority>\n  </url>\n"
        ));
    }

    for entry in entries {
        let loc = xml_escape(&format!("{base}/entry/{}", entry.slug));
        let lastmod = xml_escape(&entry.updated_at);
        xml.push_str(&format!(
            "  <url>\n    <loc>{loc}</loc>\n    <lastmod>{lastmod}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>\n"
        ));
    }

    xml.push_str("</urlset>\n");

    let mut res = (StatusCode::OK, xml).into_response();
    res.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/xml; charset=utf-8"),
    );
    res.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=300"),
    );
    Ok(res)
}

#[derive(Deserialize)]
struct EntriesQuery {
    bucket: Option<String>,
    tag: Option<String>,
}

async fn list_entries(
    State(state): State<SharedState>,
    headers: HeaderMap,
    Query(query): Query<EntriesQuery>,
) -> Result<Response, ApiError> {
    let bucket = query.bucket.as_deref().filter(|s| !s.trim().is_empty());
    let tag = query.tag.as_deref().filter(|s| !s.trim().is_empty());

    let entries = state.db.list_published_entries(bucket, tag)?;
    let body = serde_json::to_vec(&entries)
        .map_err(|e| ApiError::new(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;

    let mut hasher = Sha256::new();
    hasher.update(&body);
    let etag = format!("\"{}\"", hex::encode(&hasher.finalize()[..16]));

    if let Some(if_none_match) = headers
        .get(header::IF_NONE_MATCH)
        .and_then(|v| v.to_str().ok())
    {
        if if_none_match.trim() == etag {
            let mut res = StatusCode::NOT_MODIFIED.into_response();
            if let Ok(val) = HeaderValue::from_str(&etag) {
                res.headers_mut().insert(header::ETAG, val);
            }
            return Ok(res);
        }
    }

    let mut res = (StatusCode::OK, body).into_response();
    res.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json"),
    );
    res.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=15, must-revalidate"),
    );
    if let Ok(val) = HeaderValue::from_str(&etag) {
        res.headers_mut().insert(header::ETAG, val);
    }
    Ok(res)
}

async fn get_entry_by_slug(
    State(state): State<SharedState>,
    AxumPath(slug): AxumPath<String>,
) -> Result<Response, ApiError> {
    match state.db.get_published_entry_by_slug(&slug)? {
        Some(detail) => Ok((StatusCode::OK, Json(detail)).into_response()),
        None => Err(ApiError::new(StatusCode::NOT_FOUND, "entry not found")),
    }
}

#[derive(Deserialize)]
struct UpdatesQuery {
    limit: Option<i64>,
}

async fn list_updates(
    State(state): State<SharedState>,
    Query(query): Query<UpdatesQuery>,
) -> Result<Response, ApiError> {
    let limit = query.limit.unwrap_or(15).clamp(1, 50);
    let updates = state.db.list_updates(limit)?;
    Ok((StatusCode::OK, Json(updates)).into_response())
}

async fn list_optics(State(state): State<SharedState>) -> Result<Response, ApiError> {
    let items = state.db.list_media(true)?;
    Ok((StatusCode::OK, Json(items)).into_response())
}

async fn list_albums(State(state): State<SharedState>) -> Result<Response, ApiError> {
    let items = state.db.list_albums(true)?;
    Ok((StatusCode::OK, Json(items)).into_response())
}

async fn get_visits(State(state): State<SharedState>) -> Result<Response, ApiError> {
    let visits = state.db.get_visits()?;
    Ok((StatusCode::OK, Json(json!({ "visits": visits }))).into_response())
}

async fn hit_visits(
    State(state): State<SharedState>,
    headers: HeaderMap,
    connect_info: Option<axum::Extension<ConnectInfo<SocketAddr>>>,
) -> Result<Response, ApiError> {
    let client_ip = extract_client_ip(&headers, connect_info.as_ref().map(|c| &c.0));
    let cooldown = Duration::from_secs(600);
    let should_increment = {
        let now = Instant::now();
        let mut map = state
            .visit_cooldown
            .lock()
            .map_err(|_| ApiError::new(StatusCode::INTERNAL_SERVER_ERROR, "cooldown lock error"))?;
        if map.len() > 4096 {
            map.retain(|_, ts| now.duration_since(*ts) <= cooldown);
        }
        match map.get(&client_ip) {
            Some(prev) if now.duration_since(*prev) <= cooldown => false,
            _ => {
                map.insert(client_ip, now);
                true
            }
        }
    };

    let visits = if should_increment {
        state.db.increment_visits()?
    } else {
        state.db.get_visits()?
    };

    Ok((StatusCode::OK, Json(json!({ "visits": visits }))).into_response())
}

async fn list_guestbook(
    State(state): State<SharedState>,
    Query(query): Query<UpdatesQuery>,
) -> Result<Response, ApiError> {
    let limit = query.limit.unwrap_or(50).clamp(1, 100);
    let items = state.db.list_guestbook(true, limit)?;
    Ok((StatusCode::OK, Json(items)).into_response())
}

async fn post_guestbook(
    State(state): State<SharedState>,
    headers: HeaderMap,
    connect_info: Option<axum::Extension<ConnectInfo<SocketAddr>>>,
    Json(payload): Json<GuestbookPayload>,
) -> Result<Response, ApiError> {
    let client_ip = extract_client_ip(&headers, connect_info.as_ref().map(|c| &c.0));
    if !state.guestbook_limiter.check_allowed(&client_ip) {
        return Err(ApiError {
            status: StatusCode::TOO_MANY_REQUESTS,
            message: "rate limit reached; try again in 10 minutes".to_string(),
            retry_after: Some("600"),
        });
    }

    let mut hasher = Sha256::new();
    hasher.update(&state.session_secret);
    hasher.update(client_ip.as_bytes());
    let ip_hash = hex::encode(&hasher.finalize()[..12]);

    let created = state.db.create_guestbook_entry(&payload, &ip_hash)?;
    state.guestbook_limiter.record_failure(&client_ip);

    Ok((StatusCode::CREATED, Json(created)).into_response())
}

async fn admin_list_guestbook(
    _auth: AdminAuth,
    State(state): State<SharedState>,
) -> Result<Response, ApiError> {
    let items = state.db.list_guestbook(false, 200)?;
    Ok((StatusCode::OK, Json(items)).into_response())
}

async fn admin_delete_guestbook(
    _auth: AdminAuth,
    State(state): State<SharedState>,
    AxumPath(id): AxumPath<String>,
) -> Result<Response, ApiError> {
    if state.db.delete_guestbook_entry(&id)? {
        Ok((StatusCode::OK, Json(json!({ "deleted": true }))).into_response())
    } else {
        Err(ApiError::new(StatusCode::NOT_FOUND, "guestbook entry not found"))
    }
}

async fn serve_upload(
    State(state): State<SharedState>,
    AxumPath(filename): AxumPath<String>,
) -> Result<Response, ApiError> {
    if !is_safe_webp_filename(&filename) {
        return Err(ApiError::new(StatusCode::BAD_REQUEST, "invalid asset filename"));
    }

    let path = state.uploads_dir.join(&filename);
    let bytes = tokio::fs::read(&path)
        .await
        .map_err(|_| ApiError::new(StatusCode::NOT_FOUND, "asset not found"))?;

    let mut res = (StatusCode::OK, bytes).into_response();
    res.headers_mut()
        .insert(header::CONTENT_TYPE, HeaderValue::from_static("image/webp"));
    res.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=31536000, immutable"),
    );
    res.headers_mut().insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    Ok(res)
}

#[derive(Deserialize)]
struct LoginRequest {
    password: String,
}

async fn login(
    State(state): State<SharedState>,
    headers: HeaderMap,
    connect_info: Option<axum::Extension<ConnectInfo<SocketAddr>>>,
    Json(payload): Json<LoginRequest>,
) -> Result<Response, ApiError> {
    let client_ip = extract_client_ip(&headers, connect_info.as_ref().map(|c| &c.0));

    if !state.limiter.check_allowed(&client_ip) {
        return Err(ApiError {
            status: StatusCode::TOO_MANY_REQUESTS,
            message: "too many failed login attempts; retry later".to_string(),
            retry_after: Some("60"),
        });
    }

    if !verify_password(&payload.password, &state.admin_password_hash) {
        state.limiter.record_failure(&client_ip);
        return Err(ApiError::new(StatusCode::UNAUTHORIZED, "invalid credentials"));
    }

    state.limiter.clear(&client_ip);
    let token = sign_session(&state.session_secret, SESSION_TTL_SECS)
        .map_err(|e| ApiError::new(StatusCode::INTERNAL_SERVER_ERROR, e))?;
    let cookie = build_session_cookie(&token, state.cookie_secure);

    let mut res = (StatusCode::OK, Json(json!({ "authenticated": true }))).into_response();
    if let Ok(val) = HeaderValue::from_str(&cookie) {
        res.headers_mut().insert(header::SET_COOKIE, val);
    }
    Ok(res)
}

async fn logout(State(state): State<SharedState>) -> Response {
    let cookie = clear_session_cookie(state.cookie_secure);
    let mut res = (StatusCode::OK, Json(json!({ "authenticated": false }))).into_response();
    if let Ok(val) = HeaderValue::from_str(&cookie) {
        res.headers_mut().insert(header::SET_COOKIE, val);
    }
    res
}

async fn auth_me(_auth: AdminAuth) -> Response {
    (
        StatusCode::OK,
        Json(json!({ "authenticated": true, "role": "admin" })),
    )
        .into_response()
}

async fn admin_list_entries(
    _auth: AdminAuth,
    State(state): State<SharedState>,
) -> Result<Response, ApiError> {
    let entries = state.db.list_all_entries_admin()?;
    Ok((StatusCode::OK, Json(entries)).into_response())
}

async fn admin_get_entry(
    _auth: AdminAuth,
    State(state): State<SharedState>,
    AxumPath(id): AxumPath<String>,
) -> Result<Response, ApiError> {
    match state.db.get_entry_by_id_admin(&id)? {
        Some(detail) => Ok((StatusCode::OK, Json(detail)).into_response()),
        None => Err(ApiError::new(StatusCode::NOT_FOUND, "entry not found")),
    }
}

async fn admin_create_entry(
    _auth: AdminAuth,
    State(state): State<SharedState>,
    Json(payload): Json<EntryPayload>,
) -> Result<Response, ApiError> {
    let created = state.db.create_entry(&payload)?;
    Ok((StatusCode::CREATED, Json(created)).into_response())
}

async fn admin_update_entry(
    _auth: AdminAuth,
    State(state): State<SharedState>,
    AxumPath(id): AxumPath<String>,
    Json(payload): Json<EntryPayload>,
) -> Result<Response, ApiError> {
    match state.db.update_entry(&id, &payload)? {
        Some(updated) => Ok((StatusCode::OK, Json(updated)).into_response()),
        None => Err(ApiError::new(StatusCode::NOT_FOUND, "entry not found")),
    }
}

async fn admin_delete_entry(
    _auth: AdminAuth,
    State(state): State<SharedState>,
    AxumPath(id): AxumPath<String>,
) -> Result<Response, ApiError> {
    if state.db.delete_entry(&id)? {
        Ok((StatusCode::OK, Json(json!({ "deleted": true }))).into_response())
    } else {
        Err(ApiError::new(StatusCode::NOT_FOUND, "entry not found"))
    }
}

async fn admin_list_media(
    _auth: AdminAuth,
    State(state): State<SharedState>,
) -> Result<Response, ApiError> {
    let items = state.db.list_media(false)?;
    Ok((StatusCode::OK, Json(items)).into_response())
}

async fn admin_upload_media(
    _auth: AdminAuth,
    State(state): State<SharedState>,
    mut multipart: Multipart,
) -> Result<Response, ApiError> {

    let mut slot_raw: Option<String> = None;
    let mut caption = String::new();
    let mut hover_text = String::new();
    let mut album_id: Option<String> = None;
    let mut entry_id: Option<String> = None;
    let mut file_bytes: Option<Vec<u8>> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| ApiError::new(StatusCode::BAD_REQUEST, format!("multipart error: {e}")))?
    {
        let name = field.name().unwrap_or("").to_string();
        match name.as_str() {
            "slot" => {
                slot_raw = Some(
                    field
                        .text()
                        .await
                        .map_err(|e| ApiError::new(StatusCode::BAD_REQUEST, e.to_string()))?,
                );
            }
            "caption" => {
                caption = field
                    .text()
                    .await
                    .map_err(|e| ApiError::new(StatusCode::BAD_REQUEST, e.to_string()))?;
            }
            "hover_text" => {
                hover_text = field
                    .text()
                    .await
                    .map_err(|e| ApiError::new(StatusCode::BAD_REQUEST, e.to_string()))?;
            }
            "album_id" => {
                album_id = Some(
                    field
                        .text()
                        .await
                        .map_err(|e| ApiError::new(StatusCode::BAD_REQUEST, e.to_string()))?,
                );
            }
            "entry_id" => {
                entry_id = Some(
                    field
                        .text()
                        .await
                        .map_err(|e| ApiError::new(StatusCode::BAD_REQUEST, e.to_string()))?,
                );
            }
            "file" => {
                let bytes = field.bytes().await.map_err(|e| {
                    ApiError::new(StatusCode::PAYLOAD_TOO_LARGE, format!("upload error: {e}"))
                })?;
                file_bytes = Some(bytes.to_vec());
            }
            _ => {}
        }
    }

    let slot = match slot_raw.as_deref() {
        None | Some("") => MediaSlot::ArticleFigure,
        Some(raw) => MediaSlot::parse(raw)
            .ok_or_else(|| ApiError::new(StatusCode::BAD_REQUEST, "invalid media slot"))?,
    };

    let raw = file_bytes
        .ok_or_else(|| ApiError::new(StatusCode::BAD_REQUEST, "missing 'file' multipart field"))?;

    let stored = process_and_store_webp(&raw, slot, &state.uploads_dir).map_err(|err| match err {
        MediaError::TooLarge => {
            ApiError::new(StatusCode::PAYLOAD_TOO_LARGE, "raw upload exceeds 5MB limit")
        }
        MediaError::InvalidFormat(msg) => ApiError::new(StatusCode::BAD_REQUEST, msg),
        MediaError::Io(msg) => ApiError::new(StatusCode::INTERNAL_SERVER_ERROR, msg),
    })?;

    let saved = state.db.insert_media(
        &stored.filename,
        slot.as_str(),
        stored.width,
        stored.height,
        stored.size_bytes,
        &caption,
        &hover_text,
        album_id.as_deref(),
        entry_id.as_deref(),
    )?;

    Ok((StatusCode::CREATED, Json(saved)).into_response())
}

async fn admin_update_media(
    _auth: AdminAuth,
    State(state): State<SharedState>,
    AxumPath(id): AxumPath<String>,
    Json(payload): Json<MediaUpdatePayload>,
) -> Result<Response, ApiError> {
    match state.db.update_media(&id, &payload)? {
        Some(updated) => Ok((StatusCode::OK, Json(updated)).into_response()),
        None => Err(ApiError::new(StatusCode::NOT_FOUND, "media item not found")),
    }
}

async fn admin_delete_media(
    _auth: AdminAuth,
    State(state): State<SharedState>,
    AxumPath(id): AxumPath<String>,
) -> Result<Response, ApiError> {
    match state.db.delete_media(&id)? {
        Some(filename) => {
            let path = state.uploads_dir.join(&filename);
            let _ = tokio::fs::remove_file(path).await;
            Ok((StatusCode::OK, Json(json!({ "deleted": true }))).into_response())
        }
        None => Err(ApiError::new(StatusCode::NOT_FOUND, "media item not found")),
    }
}

async fn admin_list_albums(
    _auth: AdminAuth,
    State(state): State<SharedState>,
) -> Result<Response, ApiError> {
    let items = state.db.list_albums(false)?;
    Ok((StatusCode::OK, Json(items)).into_response())
}

async fn admin_create_album(
    _auth: AdminAuth,
    State(state): State<SharedState>,
    Json(payload): Json<AlbumPayload>,
) -> Result<Response, ApiError> {
    let created = state.db.create_album(&payload)?;
    Ok((StatusCode::CREATED, Json(created)).into_response())
}

async fn admin_update_album(
    _auth: AdminAuth,
    State(state): State<SharedState>,
    AxumPath(id): AxumPath<String>,
    Json(payload): Json<AlbumPayload>,
) -> Result<Response, ApiError> {
    match state.db.update_album(&id, &payload)? {
        Some(updated) => Ok((StatusCode::OK, Json(updated)).into_response()),
        None => Err(ApiError::new(StatusCode::NOT_FOUND, "album not found")),
    }
}

async fn admin_delete_album(
    _auth: AdminAuth,
    State(state): State<SharedState>,
    AxumPath(id): AxumPath<String>,
) -> Result<Response, ApiError> {
    if state.db.delete_album(&id)? {
        Ok((StatusCode::OK, Json(json!({ "deleted": true }))).into_response())
    } else {
        Err(ApiError::new(StatusCode::NOT_FOUND, "album not found"))
    }
}
