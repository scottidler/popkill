//! Writes the file that tells Firefox where the host binary is.

use std::fs;
use std::path::{Path, PathBuf};

use eyre::{Context, Result};
use serde_json::json;

use crate::host::{EXTENSION_ID, HOST_NAME};

pub fn hosts_dir() -> Result<PathBuf> {
    let home = dirs::home_dir().ok_or_else(|| eyre::eyre!("no home directory"))?;
    Ok(home.join(".mozilla/native-messaging-hosts"))
}

pub fn install(dir: &Path, binary: &Path) -> Result<PathBuf> {
    fs::create_dir_all(dir).with_context(|| format!("create {}", dir.display()))?;
    let path = dir.join(format!("{HOST_NAME}.json"));
    let manifest = json!({
        "name": HOST_NAME,
        "description": env!("CARGO_PKG_DESCRIPTION"),
        "path": binary,
        "type": "stdio",
        "allowed_extensions": [EXTENSION_ID],
    });
    fs::write(&path, format!("{manifest:#}\n")).with_context(|| format!("write {}", path.display()))?;
    Ok(path)
}

#[cfg(test)]
mod tests;
