use std::path::Path;

use image::imageops::FilterType;
use image::DynamicImage;
use uuid::Uuid;

pub const MAX_RAW_UPLOAD_BYTES: usize = 5 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MediaSlot {
    Portrait,
    RightWing,
    SeamThumb,
    ArticleFigure,
    OpticsGallery,
}

impl MediaSlot {
    pub fn parse(raw: &str) -> Option<Self> {
        match raw {
            "portrait" => Some(Self::Portrait),
            "right-wing" => Some(Self::RightWing),
            "seam-thumb" => Some(Self::SeamThumb),
            "article-figure" => Some(Self::ArticleFigure),
            "optics-gallery" => Some(Self::OpticsGallery),
            _ => None,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Portrait => "portrait",
            Self::RightWing => "right-wing",
            Self::SeamThumb => "seam-thumb",
            Self::ArticleFigure => "article-figure",
            Self::OpticsGallery => "optics-gallery",
        }
    }

    fn max_bytes(&self) -> usize {
        match self {
            Self::Portrait | Self::RightWing => 90 * 1024,
            Self::SeamThumb => 22 * 1024,
            Self::ArticleFigure | Self::OpticsGallery => 45 * 1024,
        }
    }

    fn start_quality(&self) -> f32 {
        match self {
            Self::Portrait => 78.0,
            Self::RightWing => 76.0,
            Self::SeamThumb => 74.0,
            Self::ArticleFigure | Self::OpticsGallery => 78.0,
        }
    }
}

#[derive(Debug)]
pub struct StoredMedia {
    pub filename: String,
    pub width: u32,
    pub height: u32,
    pub size_bytes: usize,
}

#[derive(Debug)]
pub enum MediaError {
    TooLarge,
    InvalidFormat(String),
    Io(String),
}

pub fn validate_magic_bytes(bytes: &[u8]) -> Result<(), &'static str> {
    if bytes.len() >= 3 && bytes[0..3] == [0xFF, 0xD8, 0xFF] {
        return Ok(());
    }
    if bytes.len() >= 8 && bytes[0..8] == [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] {
        return Ok(());
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Ok(());
    }
    Err("unsupported or spoofed image magic bytes; only JPEG, PNG, or WebP allowed")
}

pub fn is_safe_webp_filename(name: &str) -> bool {
    if name.len() < 6 || name.len() > 128 || !name.ends_with(".webp") {
        return false;
    }
    let stem = &name[..name.len() - 5];
    !stem.is_empty()
        && stem
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn resize_for_slot(img: DynamicImage, slot: MediaSlot) -> DynamicImage {
    match slot {
        MediaSlot::Portrait => {
            if img.width() > 720 || img.height() > 900 {
                img.resize(720, 900, FilterType::Lanczos3)
            } else {
                img
            }
        }
        MediaSlot::RightWing => {
            if img.width() > 420 || img.height() > 960 {
                img.resize(420, 960, FilterType::Lanczos3)
            } else {
                img
            }
        }
        MediaSlot::SeamThumb => img.resize_to_fill(216, 124, FilterType::Lanczos3),
        MediaSlot::ArticleFigure | MediaSlot::OpticsGallery => {
            if img.width() > 640 || img.height() > 640 {
                img.resize(640, 640, FilterType::Lanczos3)
            } else {
                img
            }
        }
    }
}

pub fn process_and_store_webp(
    bytes: &[u8],
    slot: MediaSlot,
    uploads_dir: &Path,
) -> Result<StoredMedia, MediaError> {
    if bytes.len() > MAX_RAW_UPLOAD_BYTES {
        return Err(MediaError::TooLarge);
    }

    validate_magic_bytes(bytes).map_err(|msg| MediaError::InvalidFormat(msg.to_string()))?;

    let decoded = image::load_from_memory(bytes)
        .map_err(|e| MediaError::InvalidFormat(format!("invalid image payload: {e}")))?;

    let mut working = resize_for_slot(decoded, slot);
    let max_bytes = slot.max_bytes();
    let qualities = [slot.start_quality(), 68.0, 58.0, 48.0, 38.0, 28.0];

    let mut encoded_bytes: Vec<u8> = Vec::new();
    let mut final_w = working.width();
    let mut final_h = working.height();

    'outer: for scale_step in 0..3 {
        let rgb = working.to_rgb8();
        final_w = rgb.width();
        final_h = rgb.height();

        for q in qualities {
            let mem = webp::Encoder::from_rgb(rgb.as_raw(), final_w, final_h).encode(q);
            encoded_bytes = mem.to_vec();
            if encoded_bytes.len() <= max_bytes {
                break 'outer;
            }
        }

        if scale_step < 2 {
            let next_w = ((working.width() as f32) * 0.82).round().max(64.0) as u32;
            let next_h = ((working.height() as f32) * 0.82).round().max(64.0) as u32;
            working = working.resize(next_w, next_h, FilterType::Lanczos3);
        }
    }

    std::fs::create_dir_all(uploads_dir).map_err(|e| MediaError::Io(e.to_string()))?;

    let id = Uuid::new_v4();
    let filename = format!("{id}.webp");
    let tmp_path = uploads_dir.join(format!(".tmp-{id}.webp"));
    let final_path = uploads_dir.join(&filename);

    std::fs::write(&tmp_path, &encoded_bytes).map_err(|e| MediaError::Io(e.to_string()))?;
    std::fs::rename(&tmp_path, &final_path).map_err(|e| MediaError::Io(e.to_string()))?;

    Ok(StoredMedia {
        filename,
        width: final_w,
        height: final_h,
        size_bytes: encoded_bytes.len(),
    })
}
