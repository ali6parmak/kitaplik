use base64::{engine::general_purpose::STANDARD, Engine as _};

/// WebKitGTK's DMA-BUF renderer and NVIDIA's explicit-sync path can stall
/// scrolling and typing on Wayland/NVIDIA systems. Prefer the shared-memory
/// DMA-BUF path where available and disable explicit sync for this process.
/// Every variable can still be overridden by the user, and
/// `KITAPLIK_LINUX_WEBVIEW_TUNING=0` disables this block entirely.
#[cfg(target_os = "linux")]
fn configure_linux_webview() {
  use std::path::Path;

  if std::env::var("KITAPLIK_LINUX_WEBVIEW_TUNING")
    .map(|value| value == "0")
    .unwrap_or(false)
  {
    return;
  }

  let has_nvidia = Path::new("/proc/driver/nvidia").exists()
    || Path::new("/dev/nvidiactl").exists();
  if !has_nvidia {
    return;
  }

  let is_set = |name: &str| std::env::var_os(name).is_some();
  let dmabuf_disabled = is_set("WEBKIT_DISABLE_DMABUF_RENDERER");

  if !dmabuf_disabled && !is_set("WEBKIT_FORCE_DMABUF_RENDERER") {
    // Ubuntu's WebKitGTK patches disable DMA-BUF on NVIDIA by default. This
    // opts back into the GPU path; other WebKitGTK builds ignore the variable.
    // SAFETY: called before Tauri/GTK starts any threads.
    unsafe { std::env::set_var("WEBKIT_FORCE_DMABUF_RENDERER", "1") };
  }
  if !dmabuf_disabled && !is_set("WEBKIT_DMABUF_RENDERER_FORCE_SHM") {
    // Keep the GPU compositor but hand frames over through shared memory
    // instead of GBM buffers, which NVIDIA's driver handles poorly.
    unsafe { std::env::set_var("WEBKIT_DMABUF_RENDERER_FORCE_SHM", "1") };
  }
  if std::env::var_os("WAYLAND_DISPLAY").is_some()
    && !is_set("__NV_DISABLE_EXPLICIT_SYNC")
  {
    // NVIDIA's explicit-sync path can stall WebKitGTK's Wayland buffer
    // presentation on compositors such as Hyprland.
    unsafe { std::env::set_var("__NV_DISABLE_EXPLICIT_SYNC", "1") };
  }
}

#[tauri::command]
fn write_user_file(path: String, base64_data: String) -> Result<(), String> {
  let bytes = STANDARD
    .decode(base64_data)
    .map_err(|error| format!("Dosya verisi çözülemedi: {error}"))?;
  std::fs::write(&path, bytes).map_err(|error| format!("Dosya yazılamadı: {error}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  #[cfg(target_os = "linux")]
  configure_linux_webview();

  tauri::Builder::default()
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_process::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_updater::Builder::new().build())
    .invoke_handler(tauri::generate_handler![write_user_file])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
