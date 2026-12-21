use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_opener::OpenerExt;

const MIN_SIZE: i32 = 1;
const MAX_SIZE: i32 = 10;
const DEFAULT_SIZE: i32 = 4;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MontyStats {
    pub size: i32,
}

impl Default for MontyStats {
    fn default() -> Self {
        Self { size: DEFAULT_SIZE }
    }
}

fn clamp_size(size: i32) -> i32 {
    size.clamp(MIN_SIZE, MAX_SIZE)
}

fn stats_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir.join("stats.json"))
}

fn ensure_stats_file(app: &AppHandle) -> Result<(PathBuf, MontyStats), String> {
    let path = stats_file_path(app)?;
    if path.exists() {
        let raw = fs::read_to_string(&path).map_err(|e| format!("Failed to read stats.json: {e}"))?;
        let parsed: MontyStats = serde_json::from_str(&raw).unwrap_or_default();
        let clean = MontyStats {
            size: clamp_size(parsed.size),
        };
        Ok((path, clean))
    } else {
        let default = MontyStats::default();
        let json = serde_json::to_string_pretty(&default)
            .map_err(|e| format!("Failed to serialize stats: {e}"))?;
        fs::write(&path, json).map_err(|e| format!("Failed to write stats.json: {e}"))?;
        Ok((path, default))
    }
}

#[tauri::command]
fn load_stats(app: AppHandle) -> Result<MontyStats, String> {
    let (_, stats) = ensure_stats_file(&app)?;
    Ok(stats)
}

#[tauri::command]
fn save_stats(app: AppHandle, size: i32) -> Result<MontyStats, String> {
    let path = stats_file_path(&app)?;
    let stats = MontyStats {
        size: clamp_size(size),
    };
    let json = serde_json::to_string_pretty(&stats)
        .map_err(|e| format!("Failed to serialize stats: {e}"))?;
    fs::write(&path, json).map_err(|e| format!("Failed to write stats.json: {e}"))?;
    Ok(stats)
}

#[tauri::command]
fn open_stats_file(app: AppHandle) -> Result<String, String> {
    let (path, _) = ensure_stats_file(&app)?;
    let path_str = path.to_string_lossy().to_string();
    app.opener()
        .open_path(&path_str, None::<&str>)
        .map_err(|e| format!("Failed to open stats.json: {e}"))?;
    Ok(path_str)
}

#[tauri::command]
fn set_click_through(window: WebviewWindow, ignore: bool) -> Result<(), String> {
    window
        .set_ignore_cursor_events(ignore)
        .map_err(|e| format!("Failed to update click-through: {e}"))
}

#[cfg(target_os = "macos")]
fn configure_desktop_layer(window: &WebviewWindow) {
    use cocoa::appkit::{NSWindow, NSWindowCollectionBehavior};
    use cocoa::base::id;

    // kCGDesktopIconWindowLevel (-2147483603) + 1:
    // sits above wallpaper and desktop icons, strictly behind normal app windows (0).
    const ABOVE_DESKTOP_BEHIND_APPS_LEVEL: isize = -2147483602;

    if let Ok(ns_win) = window.ns_window() {
        let ns_win = ns_win as id;
        unsafe {
            ns_win.setLevel_(ABOVE_DESKTOP_BEHIND_APPS_LEVEL);
            ns_win.setCollectionBehavior_(
                NSWindowCollectionBehavior::NSWindowCollectionBehaviorCanJoinAllSpaces
                    | NSWindowCollectionBehavior::NSWindowCollectionBehaviorStationary
                    | NSWindowCollectionBehavior::NSWindowCollectionBehaviorIgnoresCycle,
            );
        }
    }
}

#[cfg(not(target_os = "macos"))]
fn configure_desktop_layer(_window: &WebviewWindow) {}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let _ = ensure_stats_file(app.handle());
            if let Some(window) = app.get_webview_window("main") {
                configure_desktop_layer(&window);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_stats,
            save_stats,
            open_stats_file,
            set_click_through
        ])
        .run(tauri::generate_context!())
        .expect("error while running Digital Monty");
}
