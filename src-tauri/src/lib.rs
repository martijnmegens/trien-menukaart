//! Trien Menukaart: the window around the editor in `../src`. The only native parts are the login (site address +
//! app key, kept in the OS keychain: macOS Keychain / Windows Credential Manager) and opening links in the browser.
//! Everything else (API calls, preview, print) happens in the web page.

use serde::{Deserialize, Serialize};

const SERVICE: &str = "nl.trien.menukaart";
const ACCOUNT: &str = "login";

#[derive(Serialize, Deserialize)]
struct Login {
    site: String,
    key: String,
}

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| e.to_string())
}

/// The stored login, or null when there is none yet (first start).
#[tauri::command]
fn login_get() -> Result<Option<Login>, String> {
    match entry()?.get_password() {
        Ok(s) => Ok(serde_json::from_str(&s).ok()),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn login_set(site: String, key: String) -> Result<(), String> {
    let s = serde_json::to_string(&Login { site, key }).map_err(|e| e.to_string())?;
    entry()?.set_password(&s).map_err(|e| e.to_string())
}

#[tauri::command]
fn login_clear() -> Result<(), String> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![login_get, login_set, login_clear])
        .run(tauri::generate_context!())
        .expect("Trien Menukaart kon niet starten");
}
