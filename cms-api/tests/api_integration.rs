use std::time::Instant;

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use cms_api::auth::hash_password;
use cms_api::{build_app, AppConfig};
use http_body_util::BodyExt;
use image::{ImageBuffer, Rgb};
use serde_json::{json, Value};
use tempfile::TempDir;
use tower::ServiceExt;

const TEST_PASS: &str = "archival-console-2002!";

fn make_test_app() -> (axum::Router, TempDir) {
    let dir = tempfile::tempdir().expect("tempdir");
    let db_path = dir.path().join("cms.db");
    let uploads_dir = dir.path().join("uploads");
    let hash = hash_password(TEST_PASS).expect("hash password");

    let (app, _state) = build_app(AppConfig {
        database_path: db_path,
        uploads_dir,
        admin_password_hash: hash,
        session_secret: b"super-secret-test-session-key-32bytes".to_vec(),
        cookie_secure: false,
        cors_origins: vec!["http://127.0.0.1:5173".to_string()],
    })
    .expect("build app");

    (app, dir)
}

async fn body_bytes(res: axum::response::Response) -> Vec<u8> {
    res.into_body()
        .collect()
        .await
        .expect("collect body")
        .to_bytes()
        .to_vec()
}

async fn body_json(res: axum::response::Response) -> Value {
    let bytes = body_bytes(res).await;
    serde_json::from_slice(&bytes).expect("valid json")
}

async fn login_cookie(app: &axum::Router) -> String {
    let req = Request::builder()
        .method("POST")
        .uri("/api/auth/login")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(json!({ "password": TEST_PASS }).to_string()))
        .unwrap();

    let res = app.clone().oneshot(req).await.unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let set_cookie = res
        .headers()
        .get(header::SET_COOKIE)
        .expect("set-cookie header")
        .to_str()
        .unwrap()
        .to_string();

    assert!(set_cookie.contains("HttpOnly"));
    assert!(set_cookie.contains("SameSite=Strict"));
    set_cookie
        .split(';')
        .next()
        .expect("cookie kv")
        .trim()
        .to_string()
}

fn synthetic_png(w: u32, h: u32) -> Vec<u8> {
    let img: ImageBuffer<Rgb<u8>, Vec<u8>> = ImageBuffer::from_fn(w, h, |x, y| {
        let r = ((x * 5 + y * 2) % 255) as u8;
        let g = ((x * 3 + y * 7) % 255) as u8;
        let b = ((x * 11 + y * 4) % 255) as u8;
        Rgb([r, g, b])
    });
    let mut out = std::io::Cursor::new(Vec::new());
    image::DynamicImage::ImageRgb8(img)
        .write_to(&mut out, image::ImageFormat::Png)
        .expect("encode png");
    out.into_inner()
}

fn build_multipart_body(
    boundary: &str,
    slot: &str,
    caption: &str,
    filename: &str,
    file_bytes: &[u8],
) -> Vec<u8> {
    let mut body = Vec::new();
    body.extend_from_slice(
        format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"slot\"\r\n\r\n{slot}\r\n"
        )
        .as_bytes(),
    );
    body.extend_from_slice(
        format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"caption\"\r\n\r\n{caption}\r\n"
        )
        .as_bytes(),
    );
    body.extend_from_slice(
        format!(
            "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\nContent-Type: application/octet-stream\r\n\r\n"
        )
        .as_bytes(),
    );
    body.extend_from_slice(file_bytes);
    body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
    body
}

#[tokio::test]
async fn health_endpoint_ok_and_fast() {
    let (app, _dir) = make_test_app();

    // Warm up once, then measure local response latency
    let warm = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(warm.status(), StatusCode::OK);

    let t0 = Instant::now();
    let res = app
        .oneshot(
            Request::builder()
                .uri("/api/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let elapsed = t0.elapsed();

    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(
        res.headers().get(header::X_CONTENT_TYPE_OPTIONS).unwrap(),
        "nosniff"
    );
    assert_eq!(res.headers().get(header::X_FRAME_OPTIONS).unwrap(), "DENY");
    let json = body_json(res).await;
    assert_eq!(json["status"], "ok");
    assert_eq!(json["db_ok"], true);
    assert!(
        elapsed.as_millis() < 5,
        "expected /api/health < 5ms locally, got {:?}",
        elapsed
    );
}

#[tokio::test]
async fn auth_rejection_and_login_rate_limit() {
    let (app, _dir) = make_test_app();

    // Unauthenticated admin routes must reject with 401
    for (method, path) in [
        ("GET", "/api/auth/me"),
        ("GET", "/api/admin/entries"),
        ("POST", "/api/admin/entries"),
        ("POST", "/api/admin/media"),
    ] {
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(method)
                    .uri(path)
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::UNAUTHORIZED, "{method} {path}");
    }

    // 5 bad passwords -> 401; 6th attempt -> 429 Too Many Requests
    for attempt in 1..=6 {
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/auth/login")
                    .header(header::CONTENT_TYPE, "application/json")
                    .header("x-forwarded-for", "198.51.100.77")
                    .body(Body::from(json!({ "password": "wrong-password" }).to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();

        if attempt <= 5 {
            assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
        } else {
            assert_eq!(res.status(), StatusCode::TOO_MANY_REQUESTS);
            assert!(res.headers().contains_key(header::RETRY_AFTER));
        }
    }

    // Valid login from a clean IP succeeds and passes /api/auth/me
    let cookie = login_cookie(&app).await;
    let me_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/auth/me")
                .header(header::COOKIE, &cookie)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(me_res.status(), StatusCode::OK);
    let me_json = body_json(me_res).await;
    assert_eq!(me_json["authenticated"], true);
}

#[tokio::test]
async fn entry_crud_revisions_etag_and_draft_isolation() {
    let (app, _dir) = make_test_app();
    let cookie = login_cookie(&app).await;

    // 1. Create a draft entry
    let create_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/admin/entries")
                .header(header::COOKIE, &cookie)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "slug": "wal-compaction-notes",
                        "title": "WAL Compaction Notes",
                        "bucket": "writing",
                        "tag": "TECH",
                        "summary": "Notes on deterministic SQLite WAL checkpointing.",
                        "body_md": "## Draft v1\n\nInitial notes.",
                        "overhang_feature": 0,
                        "draft": 1
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(create_res.status(), StatusCode::CREATED);
    let created = body_json(create_res).await;
    let entry_id = created["id"].as_str().unwrap().to_string();
    assert_eq!(created["draft"], 1);
    assert_eq!(created["revisions"].as_array().unwrap().len(), 1);

    // 2. Draft MUST be hidden on public endpoints
    let pub_list = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/entries")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(body_json(pub_list).await.as_array().unwrap().len(), 0);

    let pub_slug = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/entries/wal-compaction-notes")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(pub_slug.status(), StatusCode::NOT_FOUND);

    let pub_updates = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/updates?limit=15")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(body_json(pub_updates).await.as_array().unwrap().len(), 0);

    // 3. Draft MUST appear on admin list & admin single-entry endpoint
    let admin_list = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/admin/entries")
                .header(header::COOKIE, &cookie)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(body_json(admin_list).await.as_array().unwrap().len(), 1);

    let admin_single = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/api/admin/entries/{entry_id}"))
                .header(header::COOKIE, &cookie)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(admin_single.status(), StatusCode::OK);
    let admin_single_json = body_json(admin_single).await;
    assert_eq!(admin_single_json["body_md"], "## Draft v1\n\nInitial notes.");

    // 4. Update & publish entry -> creates 2nd revision
    let update_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri(format!("/api/admin/entries/{entry_id}"))
                .header(header::COOKIE, &cookie)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "slug": "wal-compaction-notes",
                        "title": "WAL Compaction Notes (Published)",
                        "bucket": "writing",
                        "tag": "TECH",
                        "summary": "Published guide on deterministic SQLite WAL checkpointing.",
                        "body_md": "## Published\n\nFull article body.",
                        "overhang_feature": 1,
                        "draft": 0
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(update_res.status(), StatusCode::OK);
    let updated = body_json(update_res).await;
    assert_eq!(updated["draft"], 0);
    assert_eq!(updated["revisions"].as_array().unwrap().len(), 2);

    // 5. Public endpoints now expose published entry + ETag / 304 Not Modified
    let pub_list_2 = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/entries?bucket=writing&tag=TECH")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(pub_list_2.status(), StatusCode::OK);
    let etag = pub_list_2
        .headers()
        .get(header::ETAG)
        .expect("etag present")
        .to_str()
        .unwrap()
        .to_string();
    assert_eq!(body_json(pub_list_2).await.as_array().unwrap().len(), 1);

    let not_mod = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/entries?bucket=writing&tag=TECH")
                .header(header::IF_NONE_MATCH, &etag)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(not_mod.status(), StatusCode::NOT_MODIFIED);

    // 6. Delete entry -> removed everywhere
    let del_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/admin/entries/{entry_id}"))
                .header(header::COOKIE, &cookie)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(del_res.status(), StatusCode::OK);

    let gone_res = app
        .oneshot(
            Request::builder()
                .uri("/api/entries/wal-compaction-notes")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(gone_res.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn media_upload_validation_and_webp_slot_caps() {
    let (app, _dir) = make_test_app();
    let cookie = login_cookie(&app).await;
    let boundary = "----CmsTestBoundary2002";

    // 1. Reject spoofed magic bytes disguised as .jpg
    let spoofed = build_multipart_body(
        boundary,
        "seam-thumb",
        "spoofed",
        "evil.jpg",
        b"#!/bin/sh\necho not-an-image\n",
    );
    let spoof_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/admin/media")
                .header(header::COOKIE, &cookie)
                .header(
                    header::CONTENT_TYPE,
                    format!("multipart/form-data; boundary={boundary}"),
                )
                .body(Body::from(spoofed))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(spoof_res.status(), StatusCode::BAD_REQUEST);

    // 2. Reject payload exceeding 5MB limit
    let oversized_payload = vec![0x89u8; 5 * 1024 * 1024 + 128];
    let over_body = build_multipart_body(
        boundary,
        "right-wing",
        "too-big",
        "huge.png",
        &oversized_payload,
    );
    let over_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/admin/media")
                .header(header::COOKIE, &cookie)
                .header(
                    header::CONTENT_TYPE,
                    format!("multipart/form-data; boundary={boundary}"),
                )
                .body(Body::from(over_body))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(over_res.status(), StatusCode::PAYLOAD_TOO_LARGE);

    // 3. Accept valid PNG for seam-thumb -> outputs exact 216x124 WebP <= 22KB with UUID name
    let png_seam = synthetic_png(640, 480);
    let seam_body = build_multipart_body(
        boundary,
        "seam-thumb",
        "TWILIGHT TEST",
        "../../ignored-user-name.png",
        &png_seam,
    );
    let seam_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/admin/media")
                .header(header::COOKIE, &cookie)
                .header(
                    header::CONTENT_TYPE,
                    format!("multipart/form-data; boundary={boundary}"),
                )
                .body(Body::from(seam_body))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(seam_res.status(), StatusCode::CREATED);
    let seam_json = body_json(seam_res).await;
    let filename = seam_json["filename"].as_str().unwrap();
    assert!(filename.ends_with(".webp"));
    assert!(!filename.contains("ignored"));
    assert_eq!(seam_json["width"], 216);
    assert_eq!(seam_json["height"], 124);
    assert!(seam_json["size_bytes"].as_u64().unwrap() <= 22 * 1024);

    // 4. Verify /api/optics lists it and /uploads/{filename} serves immutable WebP
    let optics_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/optics")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(optics_res.status(), StatusCode::OK);
    assert_eq!(body_json(optics_res).await.as_array().unwrap().len(), 1);

    let asset_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri(format!("/uploads/{filename}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(asset_res.status(), StatusCode::OK);
    assert_eq!(
        asset_res.headers().get(header::CONTENT_TYPE).unwrap(),
        "image/webp"
    );
    assert_eq!(
        asset_res.headers().get(header::CACHE_CONTROL).unwrap(),
        "public, max-age=31536000, immutable"
    );
    let webp_bytes = body_bytes(asset_res).await;
    assert_eq!(&webp_bytes[0..4], b"RIFF");
    assert_eq!(&webp_bytes[8..12], b"WEBP");

    // 5. Accept valid PNG for right-wing -> <= 90KB and max width 420
    let png_wing = synthetic_png(800, 1400);
    let wing_body = build_multipart_body(
        boundary,
        "right-wing",
        "WING TEST",
        "wing.png",
        &png_wing,
    );
    let wing_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/admin/media")
                .header(header::COOKIE, &cookie)
                .header(
                    header::CONTENT_TYPE,
                    format!("multipart/form-data; boundary={boundary}"),
                )
                .body(Body::from(wing_body))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(wing_res.status(), StatusCode::CREATED);
    let wing_json = body_json(wing_res).await;
    assert!(wing_json["width"].as_u64().unwrap() <= 420);
    assert!(wing_json["size_bytes"].as_u64().unwrap() <= 90 * 1024);

    // 6. Update media caption, hover_text, and slot via PUT /api/admin/media/{id}
    let wing_id = wing_json["id"].as_str().unwrap();
    let patch_res = app
        .oneshot(
            Request::builder()
                .method("PUT")
                .uri(format!("/api/admin/media/{wing_id}"))
                .header(header::COOKIE, &cookie)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "slot": "optics-gallery",
                        "caption": "SKYLINE STUDY",
                        "hover_text": "SUDIRMAN ▪ 18:10 WIB"
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(patch_res.status(), StatusCode::OK);
    let patched = body_json(patch_res).await;
    assert_eq!(patched["slot"], "optics-gallery");
    assert_eq!(patched["caption"], "SKYLINE STUDY");
    assert_eq!(patched["hover_text"], "SUDIRMAN ▪ 18:10 WIB");
}

#[tokio::test]
async fn cf_connecting_ip_rate_limit_and_hardened_headers() {
    let (app, _dir) = make_test_app();

    // Forged X-Forwarded-For rotation must not bypass Cloudflare CF-Connecting-IP rate limit
    for attempt in 1..=6 {
        let forged_xff = format!("192.0.2.{attempt}");
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/auth/login")
                    .header(header::CONTENT_TYPE, "application/json")
                    .header("cf-connecting-ip", "203.0.113.42")
                    .header("x-forwarded-for", forged_xff)
                    .body(Body::from(json!({ "password": "wrong-password" }).to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();

        if attempt <= 5 {
            assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
        } else {
            assert_eq!(res.status(), StatusCode::TOO_MANY_REQUESTS);
            assert!(res.headers().contains_key(header::RETRY_AFTER));
        }
    }

    // Verify hardened global security headers on /api/health
    let health_res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(health_res.status(), StatusCode::OK);
    assert!(health_res.headers().contains_key("permissions-policy"));
    assert_eq!(
        health_res
            .headers()
            .get("cross-origin-resource-policy")
            .unwrap(),
        "same-origin"
    );

    // Verify auth routes disable downstream/tunnel caching
    let cookie = login_cookie(&app).await;
    let me_res = app
        .oneshot(
            Request::builder()
                .uri("/api/auth/me")
                .header(header::COOKIE, &cookie)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(me_res.status(), StatusCode::OK);
    assert_eq!(
        me_res.headers().get(header::CACHE_CONTROL).unwrap(),
        "no-store, private"
    );
}

#[tokio::test]
async fn sitemap_xml_lists_static_and_published_entries_only() {
    let (app, _dir) = make_test_app();
    let cookie = login_cookie(&app).await;

    let pub_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/admin/entries")
                .header(header::COOKIE, &cookie)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "slug": "public-seo-entry",
                        "title": "Public SEO Entry",
                        "bucket": "projects",
                        "tag": "SYSTEMS",
                        "summary": "Visible in sitemap.xml",
                        "body_md": "Hello search engines",
                        "draft": 0
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(pub_res.status(), StatusCode::CREATED);

    let draft_res = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/admin/entries")
                .header(header::COOKIE, &cookie)
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from(
                    json!({
                        "slug": "hidden-draft-entry",
                        "title": "Hidden Draft Entry",
                        "bucket": "writing",
                        "tag": "ESSAY",
                        "summary": "Should not leak in sitemap.xml",
                        "body_md": "Secret draft",
                        "draft": 1
                    })
                    .to_string(),
                ))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(draft_res.status(), StatusCode::CREATED);

    let map_res = app
        .oneshot(
            Request::builder()
                .uri("/sitemap.xml")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(map_res.status(), StatusCode::OK);
    let ct = map_res
        .headers()
        .get(header::CONTENT_TYPE)
        .unwrap()
        .to_str()
        .unwrap();
    assert!(ct.contains("application/xml"), "unexpected content-type: {ct}");

    let bytes = body_bytes(map_res).await;
    let xml = String::from_utf8(bytes).expect("utf8 xml");
    assert!(xml.contains("<loc>https://superposer.space/</loc>"));
    assert!(xml.contains("<loc>https://superposer.space/projects</loc>"));
    assert!(xml.contains("<loc>https://superposer.space/writing</loc>"));
    assert!(xml.contains("<loc>https://superposer.space/optics</loc>"));
    assert!(xml.contains("<loc>https://superposer.space/about</loc>"));
    assert!(xml.contains("<loc>https://superposer.space/entry/public-seo-entry</loc>"));
    assert!(!xml.contains("hidden-draft-entry"));
}
