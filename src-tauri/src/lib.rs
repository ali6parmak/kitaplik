use base64::{engine::general_purpose::STANDARD, Engine as _};

#[tauri::command]
fn write_user_file(path: String, base64_data: String) -> Result<(), String> {
  let bytes = STANDARD
    .decode(base64_data)
    .map_err(|error| format!("Dosya verisi çözülemedi: {error}"))?;
  std::fs::write(&path, bytes).map_err(|error| format!("Dosya yazılamadı: {error}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_dialog::init())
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
