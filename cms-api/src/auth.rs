use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use argon2::password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString};
use argon2::Argon2;
use axum::http::{header, HeaderMap};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use chrono::Utc;
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use uuid::Uuid;

type HmacSha256 = Hmac<Sha256>;

pub const SESSION_COOKIE_NAME: &str = "cms_session";
pub const SESSION_TTL_SECS: i64 = 12 * 60 * 60;

#[derive(Debug, Serialize, Deserialize)]
struct SessionClaims {
    sub: String,
    exp: i64,
}

pub fn hash_password(plain: &str) -> Result<String, String> {
    let salt = SaltString::encode_b64(Uuid::new_v4().as_bytes())
        .map_err(|e| format!("failed to build salt: {e}"))?;
    Argon2::default()
        .hash_password(plain.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| format!("failed to hash password: {e}"))
}

pub fn verify_password(plain: &str, phc_hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(phc_hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(plain.as_bytes(), &parsed)
        .is_ok()
}

pub fn sign_session(secret: &[u8], ttl_secs: i64) -> Result<String, String> {
    let exp = Utc::now().timestamp() + ttl_secs;
    let claims = SessionClaims {
        sub: "admin".to_string(),
        exp,
    };
    let json = serde_json::to_vec(&claims).map_err(|e| e.to_string())?;
    let payload = URL_SAFE_NO_PAD.encode(json);

    let mut mac = HmacSha256::new_from_slice(secret).map_err(|e| e.to_string())?;
    mac.update(payload.as_bytes());
    let sig = hex::encode(mac.finalize().into_bytes());
    Ok(format!("{payload}.{sig}"))
}

pub fn verify_session(secret: &[u8], token: &str) -> bool {
    let Some((payload, sig_hex)) = token.split_once('.') else {
        return false;
    };
    let Ok(sig_bytes) = hex::decode(sig_hex) else {
        return false;
    };

    let Ok(mut mac) = HmacSha256::new_from_slice(secret) else {
        return false;
    };
    mac.update(payload.as_bytes());
    if mac.verify_slice(&sig_bytes).is_err() {
        return false;
    }

    let Ok(raw_json) = URL_SAFE_NO_PAD.decode(payload) else {
        return false;
    };
    let Ok(claims) = serde_json::from_slice::<SessionClaims>(&raw_json) else {
        return false;
    };

    claims.sub == "admin" && claims.exp > Utc::now().timestamp()
}

pub fn extract_session_token(headers: &HeaderMap) -> Option<String> {
    for val in headers.get_all(header::COOKIE) {
        let Ok(cookie_str) = val.to_str() else {
            continue;
        };
        for pair in cookie_str.split(';') {
            let trimmed = pair.trim();
            if let Some((name, value)) = trimmed.split_once('=') {
                if name.trim() == SESSION_COOKIE_NAME {
                    return Some(value.trim().to_string());
                }
            }
        }
    }
    None
}

pub fn build_session_cookie(token: &str, secure: bool) -> String {
    let secure_attr = if secure { "; Secure" } else { "" };
    format!(
        "{SESSION_COOKIE_NAME}={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={SESSION_TTL_SECS}{secure_attr}"
    )
}

pub fn clear_session_cookie(secure: bool) -> String {
    let secure_attr = if secure { "; Secure" } else { "" };
    format!("{SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0{secure_attr}")
}

pub struct LoginRateLimiter {
    window: Duration,
    max_attempts: usize,
    attempts: Mutex<HashMap<String, Vec<Instant>>>,
}

impl LoginRateLimiter {
    pub fn new(max_attempts: usize, window_secs: u64) -> Self {
        Self {
            window: Duration::from_secs(window_secs),
            max_attempts,
            attempts: Mutex::new(HashMap::new()),
        }
    }

    pub fn check_allowed(&self, key: &str) -> bool {
        let now = Instant::now();
        let Ok(mut guard) = self.attempts.lock() else {
            return false;
        };
        let list = guard.entry(key.to_string()).or_default();
        list.retain(|ts| now.duration_since(*ts) <= self.window);
        list.len() < self.max_attempts
    }

    pub fn record_failure(&self, key: &str) {
        let now = Instant::now();
        let Ok(mut guard) = self.attempts.lock() else {
            return;
        };
        let list = guard.entry(key.to_string()).or_default();
        list.retain(|ts| now.duration_since(*ts) <= self.window);
        list.push(now);
    }

    pub fn clear(&self, key: &str) {
        if let Ok(mut guard) = self.attempts.lock() {
            guard.remove(key);
        }
    }
}
