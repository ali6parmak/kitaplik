use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, UNIX_EPOCH};

use fs2::FileExt;
use include_dir::{include_dir, Dir};
use percent_encoding::percent_decode_str;
use serde::Deserialize;
use serde_json::json;
use tiny_http::{Header, Request, Response, Server};

mod updater;

static DIST: Dir<'static> = include_dir!("$CARGO_MANIFEST_DIR/../dist");

const APP_IDENTIFIER: &str = "com.kitaplik.reader";
const COOKIE_NAME: &str = "kitaplik_local_session";
const DEFAULT_PORT: u16 = 47321;

#[derive(Deserialize)]
struct PathBody {
  path: String,
}

#[derive(Deserialize)]
struct PairBody {
  from: String,
  to: String,
}

#[derive(Deserialize)]
struct UrlBody {
  url: String,
}

struct AppState {
  base: PathBuf,
  token: String,
  update: Arc<Mutex<updater::UpdateStatus>>,
}

fn main() {
  if let Err(error) = run() {
    eprintln!("Kitaplık başlatılamadı: {error}");
    std::process::exit(1);
  }
}

fn run() -> Result<(), String> {
  let base = dirs::data_dir()
    .ok_or_else(|| "Uygulama veri klasörü bulunamadı.".to_string())?
    .join(APP_IDENTIFIER);
  fs::create_dir_all(&base)
    .map_err(|error| format!("Veri klasörü oluşturulamadı: {error}"))?;

  let lock_path = base.join("linux-launcher.lock");
  let lock_file = OpenOptions::new()
    .create(true)
    .read(true)
    .write(true)
    .open(&lock_path)
    .map_err(|error| format!("Kilit dosyası açılamadı: {error}"))?;
  if lock_file.try_lock_exclusive().is_err() {
    println!("Kitaplık zaten çalışıyor.");
    return Ok(());
  }

  let token = uuid::Uuid::new_v4().simple().to_string();
  let requested_port = std::env::var("KITAPLIK_LOCAL_PORT")
    .ok()
    .and_then(|value| value.parse::<u16>().ok())
    .unwrap_or(DEFAULT_PORT);
  let address = format!("127.0.0.1:{requested_port}");
  let server = Server::http(&address)
    .map_err(|error| format!("Yerel köprü {address} adresinde başlatılamadı: {error}"))?;
  let port = server
    .server_addr()
    .to_ip()
    .map(|address| address.port())
    .unwrap_or(requested_port);
  let url = format!("http://127.0.0.1:{port}/");

  let update = Arc::new(Mutex::new(updater::UpdateStatus::new()));
  let state = Arc::new(AppState {
    base: base.clone(),
    token: token.clone(),
    update: update.clone(),
  });
  thread::spawn(move || {
    for request in server.incoming_requests() {
      if let Err(error) = handle_request(request, &state) {
        eprintln!("[kitaplik] İstek işlenemedi: {error}");
      }
    }
  });

  updater::start(update);

  let profile_dir = base.join("chromium-profile");
  fs::create_dir_all(&profile_dir)
    .map_err(|error| format!("Chromium profili oluşturulamadı: {error}"))?;

  if let Some(chromium) = find_chromium() {
    let mut child = Command::new(&chromium)
      .arg(format!("--app={url}"))
      .arg(format!("--user-data-dir={}", profile_dir.display()))
      .arg("--no-first-run")
      .arg("--no-default-browser-check")
      .arg("--password-store=basic")
      .arg("--class=Kitaplik")
      .arg("--window-size=1280,860")
      .arg("--disable-features=Translate,TranslateUI,MediaRouter")
      .arg("--disable-translate")
      .arg("--disable-session-crashed-bubble")
      .stdin(Stdio::null())
      .stdout(Stdio::null())
      .stderr(Stdio::null())
      .spawn()
      .map_err(|error| format!("Chromium başlatılamadı: {error}"))?;
    let _ = child.wait();
    return Ok(());
  }

  // Fall back to the default browser. The server must stay alive while the
  // browser tab is open, so this process remains running until it is closed.
  eprintln!("Chromium/Chrome bulunamadı; varsayılan tarayıcı açılıyor.");
  Command::new("xdg-open")
    .arg(&url)
    .stdin(Stdio::null())
    .stdout(Stdio::null())
    .stderr(Stdio::null())
    .spawn()
    .map_err(|error| format!("Tarayıcı açılamadı: {error}"))?;
  loop {
    thread::sleep(Duration::from_secs(3600));
  }
}

fn is_allowed_external_url(url: &str) -> bool {
  if url.is_empty()
    || url
      .chars()
      .any(|character| character.is_control() || character.is_whitespace())
  {
    return false;
  }
  let lower = url.to_ascii_lowercase();
  ["http://", "https://", "mailto:", "tel:"]
    .iter()
    .any(|prefix| lower.starts_with(prefix))
}

fn find_chromium() -> Option<PathBuf> {
  if let Some(path) = std::env::var_os("KITAPLIK_CHROMIUM_PATH") {
    let path = PathBuf::from(path);
    if path.is_file() {
      return Some(path);
    }
  }
  let candidates = [
    "chromium",
    "chromium-browser",
    "google-chrome",
    "google-chrome-stable",
    "microsoft-edge-stable",
    "brave-browser",
  ];
  let path_dirs = std::env::var_os("PATH")?;
  for directory in std::env::split_paths(&path_dirs) {
    for candidate in candidates {
      let candidate_path = directory.join(candidate);
      if candidate_path.is_file() {
        return Some(candidate_path);
      }
    }
  }
  None
}

fn handle_request(mut request: Request, state: &AppState) -> Result<(), String> {
  let method = request.method().as_str().to_uppercase();
  let raw_url = request.url().to_string();
  let (path, query) = split_url(&raw_url);
  let cookie_ok = has_valid_cookie(&request, &state.token);

  if path == "/" || path == "/index.html" {
    return serve_index(request, state);
  }

  if path == "/update/status" {
    if !cookie_ok {
      return respond_text(request, 403, "forbidden");
    }
    let body = {
      let status = state
        .update
        .lock()
        .map_err(|_| "Güncelleme durumu kilitlenemedi.".to_string())?;
      serde_json::to_string(&*status)
        .map_err(|error| format!("Güncelleme durumu yazılamadı: {error}"))?
    };
    let response = Response::from_string(body)
      .with_status_code(200)
      .with_header(header("Content-Type", "application/json"))
      .with_header(header("Cache-Control", "no-store"));
    return request
      .respond(response)
      .map_err(|error| format!("Yanıt gönderilemedi: {error}"));
  }

  if path == "/open-external" {
    if !cookie_ok {
      return respond_text(request, 403, "forbidden");
    }
    if method != "POST" {
      return respond_text(request, 405, "method not allowed");
    }
    let mut body = Vec::new();
    request
      .as_reader()
      .read_to_end(&mut body)
      .map_err(|error| format!("İstek gövdesi okunamadı: {error}"))?;
    let input: UrlBody = match parse_json(&body) {
      Ok(input) => input,
      Err(message) => return respond_text(request, 400, &message),
    };
    let url = input.url.trim();
    if !is_allowed_external_url(url) {
      return respond_text(request, 400, "invalid url");
    }
    Command::new("xdg-open")
      .arg(url)
      .stdin(Stdio::null())
      .stdout(Stdio::null())
      .stderr(Stdio::null())
      .spawn()
      .map_err(|error| format!("Bağlantı açılamadı: {error}"))?;
    return respond_text(request, 200, "ok");
  }

  if path.starts_with("/storage/") {
    if !cookie_ok {
      return respond_text(request, 403, "forbidden");
    }
    let mut body = Vec::new();
    if method == "PUT" || method == "POST" {
      request
        .as_reader()
        .read_to_end(&mut body)
        .map_err(|error| format!("İstek gövdesi okunamadı: {error}"))?;
    }
    let operation = path.trim_start_matches("/storage/");
    return handle_storage(request, operation, &method, &query, &body, state);
  }

  if path.starts_with("/files/") {
    if !cookie_ok {
      return respond_text(request, 403, "forbidden");
    }
    let encoded = &path["/files/".len()..];
    let relative = percent_decode_str(encoded)
      .decode_utf8_lossy()
      .into_owned();
    return serve_file(request, &relative, state);
  }

  if method == "GET" {
    let relative = if path == "/" {
      "index.html".to_string()
    } else {
      path.trim_start_matches('/').to_string()
    };
    if let Some(file) = DIST.get_file(&relative) {
      return serve_static(request, file.contents(), &relative);
    }
    // A history-style URL without an extension can safely fall back to the SPA.
    if !relative.contains('.') {
      return serve_index(request, state);
    }
    return respond_text(request, 404, "not found");
  }

  respond_text(request, 405, "method not allowed")
}

fn serve_index(request: Request, state: &AppState) -> Result<(), String> {
  let index = DIST
    .get_file("index.html")
    .ok_or_else(|| "Arayüz derlemesi bulunamadı (dist/index.html).".to_string())?;
  let html = String::from_utf8_lossy(index.contents());
  let injected = html.replacen(
    "</head>",
    "<script>window.__KITAPLIK_LOCAL__={mode:\"http\"};</script></head>",
    1,
  );
  let cookie = format!(
    "{COOKIE_NAME}={}; HttpOnly; SameSite=Strict; Path=/",
    state.token
  );
  let response = Response::from_data(injected.into_bytes())
    .with_status_code(200)
    .with_header(header("Content-Type", "text/html; charset=utf-8"))
    .with_header(header("Cache-Control", "no-store"))
    .with_header(header("Set-Cookie", &cookie));
  request
    .respond(response)
    .map_err(|error| format!("Yanıt gönderilemedi: {error}"))
}

fn serve_static(request: Request, contents: &[u8], relative: &str) -> Result<(), String> {
  let mime = mime_guess::from_path(relative)
    .first_or_octet_stream()
    .essence_str()
    .to_string();
  let response = Response::from_data(contents.to_vec())
    .with_status_code(200)
    .with_header(header("Content-Type", &mime))
    .with_header(header("Cache-Control", "public, max-age=3600"));
  request
    .respond(response)
    .map_err(|error| format!("Yanıt gönderilemedi: {error}"))
}

fn handle_storage(
  request: Request,
  operation: &str,
  method: &str,
  query: &str,
  body: &[u8],
  state: &AppState,
) -> Result<(), String> {
  let query_path = query_value(query, "path").unwrap_or_default();

  if operation == "readBytes" && method == "GET" {
    let path = match storage_path(&state.base, &query_path) {
      Ok(path) => path,
      Err(message) => return respond_text(request, 400, &message),
    };
    return match fs::read(&path) {
      Ok(bytes) => {
        let response = Response::from_data(bytes)
          .with_status_code(200)
          .with_header(header("Content-Type", "application/octet-stream"));
        request
          .respond(response)
          .map_err(|error| format!("Yanıt gönderilemedi: {error}"))
      }
      Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
        respond_text(request, 404, "not found")
      }
      Err(error) => respond_text(request, 500, &format!("Dosya okunamadı: {error}")),
    };
  }

  if operation == "readText" && method == "GET" {
    let path = match storage_path(&state.base, &query_path) {
      Ok(path) => path,
      Err(message) => return respond_text(request, 400, &message),
    };
    return match fs::read(&path) {
      Ok(bytes) => {
        let text = String::from_utf8_lossy(&bytes).into_owned();
        let response = Response::from_string(text)
          .with_status_code(200)
          .with_header(header("Content-Type", "text/plain; charset=utf-8"))
          .with_header(header("Cache-Control", "no-store"));
        request
          .respond(response)
          .map_err(|error| format!("Yanıt gönderilemedi: {error}"))
      }
      Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
        respond_text(request, 404, "not found")
      }
      Err(error) => respond_text(request, 500, &format!("Dosya okunamadı: {error}")),
    };
  }

  if operation == "stat" && method == "GET" {
    let path = match storage_path(&state.base, &query_path) {
      Ok(path) => path,
      Err(message) => return respond_text(request, 400, &message),
    };
    return match fs::metadata(&path) {
      Ok(metadata) => {
        let mtime = metadata
          .modified()
          .ok()
          .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
          .map(|duration| duration.as_millis() as u64);
        let body = json!({
          "isFile": metadata.is_file(),
          "isDirectory": metadata.is_dir(),
          "size": metadata.len(),
          "mtime": mtime,
        })
        .to_string();
        let response = Response::from_string(body)
          .with_status_code(200)
          .with_header(header("Content-Type", "application/json"))
          .with_header(header("Cache-Control", "no-store"));
        request
          .respond(response)
          .map_err(|error| format!("Yanıt gönderilemedi: {error}"))
      }
      Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
        respond_text(request, 404, "not found")
      }
      Err(error) => respond_text(
        request,
        500,
        &format!("Dosya bilgisi alınamadı: {error}"),
      ),
    };
  }

  let result = match (operation, method) {
    ("exists", "GET") => storage_path(&state.base, &query_path)
      .map(|path| json!({ "exists": path.exists() }).to_string()),
    ("writeText", "PUT") => storage_path(&state.base, &query_path).and_then(|path| {
      write_bytes(&path, body)?;
      Ok(String::new())
    }),
    ("writeBytes", "PUT") => storage_path(&state.base, &query_path).and_then(|path| {
      write_bytes(&path, body)?;
      Ok(String::new())
    }),
    ("mkdir", "POST") => parse_json::<PathBody>(body).and_then(|input| {
      storage_path(&state.base, &input.path).and_then(|path| {
        fs::create_dir_all(&path).map_err(|error| format!("Klasör oluşturulamadı: {error}"))?;
        Ok(String::new())
      })
    }),
    ("remove", "POST") => parse_json::<PathBody>(body).and_then(|input| {
      storage_path(&state.base, &input.path).and_then(|path| {
        remove_path(&path).map_err(|error| format!("Silinemedi: {error}"))?;
        Ok(String::new())
      })
    }),
    ("readDir", "GET") => storage_path(&state.base, &query_path).and_then(|path| {
      let mut entries = Vec::new();
      match fs::read_dir(&path) {
        Ok(read_dir) => {
          for entry in read_dir.flatten() {
            let Ok(file_type) = entry.file_type() else { continue };
            let name = entry.file_name().to_string_lossy().into_owned();
            entries.push(json!({
              "name": name,
              "isFile": file_type.is_file(),
              "isDirectory": file_type.is_dir(),
            }));
          }
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => return Err(format!("Klasör okunamadı: {error}")),
      }
      Ok(serde_json::Value::Array(entries).to_string())
    }),
    ("rename", "POST") => parse_json::<PairBody>(body).and_then(|input| {
      storage_path(&state.base, &input.from).and_then(|from| {
        storage_path(&state.base, &input.to).and_then(|to| {
          ensure_parent(&to)?;
          fs::rename(&from, &to).map_err(|error| format!("Taşınamadı: {error}"))?;
          Ok(String::new())
        })
      })
    }),
    ("copy", "POST") => parse_json::<PairBody>(body).and_then(|input| {
      storage_path(&state.base, &input.from).and_then(|from| {
        storage_path(&state.base, &input.to).and_then(|to| {
          ensure_parent(&to)?;
          fs::copy(&from, &to).map_err(|error| format!("Kopyalanamadı: {error}"))?;
          Ok(String::new())
        })
      })
    }),
    _ => return respond_text(request, 404, "not found"),
  };

  match result {
    Ok(text) => {
      let content_type = if operation == "exists" || operation == "readDir" {
        "application/json"
      } else {
        "text/plain; charset=utf-8"
      };
      let response = Response::from_data(text.into_bytes())
        .with_status_code(200)
        .with_header(header("Content-Type", content_type))
        .with_header(header("Cache-Control", "no-store"));
      request
        .respond(response)
        .map_err(|error| format!("Yanıt gönderilemedi: {error}"))
    }
    Err(message) => respond_text(request, 500, &message),
  }
}

fn serve_file(request: Request, relative: &str, state: &AppState) -> Result<(), String> {
  let path = match storage_path(&state.base, relative) {
    Ok(path) => path,
    Err(message) => {
      return respond_text(request, 400, &message);
    }
  };
  let metadata = match fs::metadata(&path) {
    Ok(metadata) if metadata.is_file() => metadata,
    _ => return respond_text(request, 404, "not found"),
  };
  let total = metadata.len();
  let range = request
    .headers()
    .iter()
    .find(|header| header.field.equiv("Range"))
    .and_then(|header| parse_range(header.value.as_str(), total));
  let mime = mime_guess::from_path(&path)
    .first_or_octet_stream()
    .essence_str()
    .to_string();
  let mut file = File::open(&path).map_err(|error| format!("Dosya açılamadı: {error}"))?;

  if let Some((start, end)) = range {
    let length = end.saturating_sub(start) + 1;
    file.seek(SeekFrom::Start(start))
      .map_err(|error| format!("Dosya konumlanamadı: {error}"))?;
    let mut buffer = Vec::with_capacity(length as usize);
    file.take(length)
      .read_to_end(&mut buffer)
      .map_err(|error| format!("Dosya okunamadı: {error}"))?;
    let content_range = format!("bytes {start}-{end}/{total}");
    let response = Response::from_data(buffer)
      .with_status_code(206)
      .with_header(header("Content-Type", &mime))
      .with_header(header("Accept-Ranges", "bytes"))
      .with_header(header("Content-Range", &content_range))
      .with_header(header("Cache-Control", "private, max-age=3600"));
    return request
      .respond(response)
      .map_err(|error| format!("Yanıt gönderilemedi: {error}"));
  }

  file.seek(SeekFrom::Start(0))
    .map_err(|error| format!("Dosya konumlanamadı: {error}"))?;
  let mut buffer = Vec::with_capacity(total as usize);
  file.read_to_end(&mut buffer)
    .map_err(|error| format!("Dosya okunamadı: {error}"))?;
  let response = Response::from_data(buffer)
    .with_status_code(200)
    .with_header(header("Content-Type", &mime))
    .with_header(header("Accept-Ranges", "bytes"))
    .with_header(header("Cache-Control", "private, max-age=3600"));
  request
    .respond(response)
    .map_err(|error| format!("Yanıt gönderilemedi: {error}"))
}

fn parse_range(value: &str, total: u64) -> Option<(u64, u64)> {
  if total == 0 {
    return None;
  }
  let value = value.trim().strip_prefix("bytes=")?;
  if value.contains(',') {
    return None;
  }
  let (start_text, end_text) = value.split_once('-')?;
  let start = start_text.trim().parse::<u64>().ok()?;
  let end = if end_text.trim().is_empty() {
    total - 1
  } else {
    end_text.trim().parse::<u64>().ok()?
  };
  if start > end || start >= total {
    return None;
  }
  Some((start, end.min(total - 1)))
}

fn write_bytes(path: &Path, bytes: &[u8]) -> Result<(), String> {
  ensure_parent(path)?;
  fs::write(path, bytes).map_err(|error| format!("Dosya yazılamadı: {error}"))
}

fn ensure_parent(path: &Path) -> Result<(), String> {
  if let Some(parent) = path.parent() {
    fs::create_dir_all(parent).map_err(|error| format!("Klasör oluşturulamadı: {error}"))?;
  }
  Ok(())
}

fn remove_path(path: &Path) -> std::io::Result<()> {
  match fs::metadata(path) {
    Ok(metadata) if metadata.is_dir() => fs::remove_dir_all(path),
    Ok(_) => fs::remove_file(path),
    Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
    Err(error) => Err(error),
  }
}

fn storage_path(base: &Path, relative: &str) -> Result<PathBuf, String> {
  let relative_path = Path::new(relative);
  if relative_path.is_absolute() {
    return Err("Mutlak yollar kabul edilmez.".to_string());
  }
  for component in relative_path.components() {
    if !matches!(component, Component::Normal(_)) {
      return Err("Geçersiz dosya yolu.".to_string());
    }
  }
  Ok(base.join(relative_path))
}

fn parse_json<T: for<'de> Deserialize<'de>>(body: &[u8]) -> Result<T, String> {
  serde_json::from_slice(body).map_err(|error| format!("Geçersiz istek: {error}"))
}

fn split_url(url: &str) -> (&str, &str) {
  match url.split_once('?') {
    Some((path, query)) => (path, query),
    None => (url, ""),
  }
}

fn query_value<'a>(query: &'a str, key: &str) -> Option<String> {
  for pair in query.split('&') {
    let (name, value) = pair.split_once('=').unwrap_or((pair, ""));
    if name == key {
      return Some(
        percent_decode_str(value)
          .decode_utf8_lossy()
          .into_owned(),
      );
    }
  }
  None
}

fn has_valid_cookie(request: &Request, token: &str) -> bool {
  request.headers().iter().any(|header| {
    header.field.equiv("Cookie")
      && header.value.as_str().split(';').any(|part| {
        part.trim()
          .strip_prefix(&format!("{COOKIE_NAME}="))
          .is_some_and(|value| value == token)
      })
  })
}

fn header(name: &str, value: &str) -> Header {
  Header::from_bytes(name.as_bytes(), value.as_bytes()).expect("valid response header")
}

fn respond_text(request: Request, status: u16, body: &str) -> Result<(), String> {
  let response = Response::from_string(body.to_string())
    .with_status_code(status)
    .with_header(header("Content-Type", "text/plain; charset=utf-8"));
  request
    .respond(response)
    .map_err(|error| format!("Yanıt gönderilemedi: {error}"))
}
