use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

const RELEASE_API_URL: &str =
  "https://api.github.com/repos/ali6parmak/kitaplik/releases/latest";
const USER_AGENT: &str = "Kitaplik";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
  pub current_version: String,
  pub latest_version: Option<String>,
  pub available: bool,
  pub downloading: bool,
  pub ready: bool,
  pub error: Option<String>,
  pub release_url: Option<String>,
}

impl UpdateStatus {
  pub fn new() -> Self {
    Self {
      current_version: env!("CARGO_PKG_VERSION").to_string(),
      latest_version: None,
      available: false,
      downloading: false,
      ready: false,
      error: None,
      release_url: None,
    }
  }
}

#[derive(Deserialize)]
struct GitHubRelease {
  tag_name: String,
  draft: Option<bool>,
  prerelease: Option<bool>,
  html_url: Option<String>,
  assets: Vec<GitHubAsset>,
}

#[derive(Clone, Deserialize)]
struct GitHubAsset {
  name: String,
  browser_download_url: String,
  #[allow(dead_code)]
  size: Option<u64>,
  digest: Option<String>,
}

enum UpdateTarget {
  AppImage(PathBuf),
  Binary(PathBuf),
}

impl UpdateTarget {
  fn detect() -> Result<Self, String> {
    if let Some(appimage) = std::env::var_os("APPIMAGE") {
      let path = PathBuf::from(appimage);
      if path.is_file() {
        return Ok(Self::AppImage(path));
      }
    }
    let current_exe =
      std::env::current_exe().map_err(|error| format!("Uygulama yolu bulunamadı: {error}"))?;
    Ok(Self::Binary(current_exe))
  }

  fn path(&self) -> &Path {
    match self {
      Self::AppImage(path) | Self::Binary(path) => path,
    }
  }

  fn asset_matches(&self, asset_name: &str, arch: &str) -> bool {
    match self {
      Self::AppImage(_) => asset_name.ends_with(&format!("-{arch}.AppImage")),
      Self::Binary(_) => asset_name == format!("kitaplik-linux-{arch}"),
    }
  }

  fn asset_description(&self) -> &'static str {
    match self {
      Self::AppImage(_) => "AppImage",
      Self::Binary(_) => "uygulama dosyası",
    }
  }
}

/// Check GitHub Releases shortly after startup and then every six hours.
/// A downloaded update is staged next to the running AppImage/binary and swapped
/// into place; the new version starts on the next launch.
pub fn start(status: Arc<Mutex<UpdateStatus>>) {
  if !auto_update_enabled() {
    return;
  }
  thread::spawn(move || {
    thread::sleep(Duration::from_secs(3));
    loop {
      let staged = match check_and_stage(&status) {
        Ok(staged) => {
          if !staged {
            if let Ok(mut state) = status.lock() {
              state.error = None;
            }
          }
          staged
        }
        Err(error) => {
          eprintln!("[kitaplik] Güncelleme denetlenemedi: {error}");
          if let Ok(mut state) = status.lock() {
            state.error = Some(error);
            state.downloading = false;
          }
          false
        }
      };
      if staged {
        break;
      }
      thread::sleep(Duration::from_secs(6 * 60 * 60));
    }
  });
}

fn auto_update_enabled() -> bool {
  std::env::var("KITAPLIK_AUTO_UPDATE")
    .map(|value| value != "0")
    .unwrap_or(true)
}

fn check_and_stage(status: &Arc<Mutex<UpdateStatus>>) -> Result<bool, String> {
  let release = fetch_latest_release()?;
  if release.draft == Some(true) || release.prerelease == Some(true) {
    return Ok(false);
  }
  let Some(remote_version) = parse_version(&release.tag_name) else {
    return Ok(false);
  };
  let Some(current_version) = parse_version(env!("CARGO_PKG_VERSION")) else {
    return Ok(false);
  };
  if remote_version <= current_version {
    return Ok(false);
  }

  let target = UpdateTarget::detect()?;
  let arch = std::env::consts::ARCH;
  let asset = release
    .assets
    .iter()
    .find(|asset| target.asset_matches(&asset.name, arch))
    .cloned()
    .ok_or_else(|| {
      format!(
        "Bu sürümde {} için uygun bir {} bulunamadı.",
        std::env::consts::OS,
        target.asset_description()
      )
    })?;
  let display_version = release.tag_name.trim_start_matches('v').to_string();

  {
    let mut state = status
      .lock()
      .map_err(|_| "Güncelleme durumu kilitlenemedi.".to_string())?;
    state.latest_version = Some(display_version.clone());
    state.available = true;
    state.downloading = true;
    state.error = None;
    state.release_url = release.html_url.clone();
  }

  if let Err(error) = download_and_replace(&asset, &target, &display_version) {
    if let Ok(mut state) = status.lock() {
      state.downloading = false;
      state.error = Some(error.clone());
    }
    return Err(error);
  }

  let mut state = status
    .lock()
    .map_err(|_| "Güncelleme durumu kilitlenemedi.".to_string())?;
  state.downloading = false;
  state.ready = true;
  state.error = None;
  Ok(true)
}

fn fetch_latest_release() -> Result<GitHubRelease, String> {
  let api_url =
    std::env::var("KITAPLIK_UPDATE_API_URL").unwrap_or_else(|_| RELEASE_API_URL.to_string());
  let response = ureq::get(&api_url)
    .header("User-Agent", USER_AGENT)
    .header("Accept", "application/vnd.github+json")
    .call()
    .map_err(|error| format!("GitHub sürüm isteği başarısız: {error}"))?;
  response
    .into_body()
    .read_json::<GitHubRelease>()
    .map_err(|error| format!("GitHub sürüm yanıtı okunamadı: {error}"))
}

fn download_and_replace(
  asset: &GitHubAsset,
  target: &UpdateTarget,
  version: &str,
) -> Result<(), String> {
  let response = ureq::get(&asset.browser_download_url)
    .header("User-Agent", USER_AGENT)
    .call()
    .map_err(|error| format!("Güncelleme indirilemedi: {error}"))?;
  let bytes = response
    .into_body()
    .read_to_vec()
    .map_err(|error| format!("Güncelleme verisi okunamadı: {error}"))?;

  let digest = asset
    .digest
    .as_deref()
    .and_then(|digest| digest.strip_prefix("sha256:"))
    .ok_or_else(|| "Güncelleme dosyasının SHA-256 özeti bulunamadı.".to_string())?;
  let actual = format!("{:x}", Sha256::digest(&bytes));
  if !actual.eq_ignore_ascii_case(digest) {
    return Err("Güncelleme dosyası doğrulanamadı (SHA-256 uyuşmuyor).".to_string());
  }

  let target_path = target.path();
  let parent = target_path
    .parent()
    .ok_or_else(|| "Güncelleme hedef klasörü bulunamadı.".to_string())?;
  let temp_path = parent.join(format!(
    ".kitaplik-update-{}-{}.tmp",
    std::process::id(),
    version
  ));
  fs::write(&temp_path, &bytes).map_err(|error| {
    format!(
      "Güncelleme yazılamadı ({}): {error}",
      parent.display()
    )
  })?;
  #[cfg(unix)]
  {
    use std::os::unix::fs::PermissionsExt;
    if let Err(error) = fs::set_permissions(&temp_path, fs::Permissions::from_mode(0o755)) {
      let _ = fs::remove_file(&temp_path);
      return Err(format!("Güncelleme izinleri ayarlanamadı: {error}"));
    }
  }
  if let Err(error) = replace_file(&temp_path, target_path) {
    let _ = fs::remove_file(&temp_path);
    return Err(format!("Güncelleme uygulanamadı: {error}"));
  }
  Ok(())
}

#[cfg(unix)]
fn replace_file(from: &Path, to: &Path) -> io::Result<()> {
  fs::rename(from, to)
}

#[cfg(not(unix))]
fn replace_file(from: &Path, to: &Path) -> io::Result<()> {
  fs::copy(from, to).map(|_| ())
}

fn parse_version(raw: &str) -> Option<(u64, u64, u64)> {
  let trimmed = raw.trim().trim_start_matches('v');
  let core = trimmed
    .split(['-', '+'])
    .next()
    .unwrap_or(trimmed);
  let mut parts = core.split('.');
  let major = parts.next()?.parse::<u64>().ok()?;
  let minor = parts.next()?.parse::<u64>().ok()?;
  let patch = parts.next()?.parse::<u64>().ok()?;
  Some((major, minor, patch))
}

#[cfg(test)]
mod tests {
  use super::parse_version;

  #[test]
  fn parses_release_versions() {
    assert_eq!(parse_version("v0.2.0"), Some((0, 2, 0)));
    assert_eq!(parse_version("0.10.3-beta.1"), Some((0, 10, 3)));
    assert_eq!(parse_version("nope"), None);
  }
}
