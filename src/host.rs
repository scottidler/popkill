//! Native messaging host: each message is a 4-byte native-endian length, then that much JSON.

use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Read, Write};
use std::os::unix::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};

use eyre::{Context, Result, bail};
use serde_json::{Value, json};

pub const EXTENSION_ID: &str = "popkill@scottidler";
pub const HOST_NAME: &str = "popkill";

const MAX_MESSAGE_BYTES: u32 = 1024 * 1024;

/// Firefox passes the host manifest path, then the extension ID, and nothing else can be configured.
pub fn launched_by_firefox(args: &[String]) -> bool {
    matches!(args, [_, manifest, id] if id == EXTENSION_ID && Path::new(manifest).ends_with("popkill.json"))
}

pub fn log_path() -> Result<PathBuf> {
    let data = dirs::data_local_dir().ok_or_else(|| eyre::eyre!("no local data directory"))?;
    Ok(data.join("popkill/logs/popkill.log"))
}

fn read_message(input: &mut impl Read) -> Result<Option<Value>> {
    let mut length = [0u8; 4];
    match input.read_exact(&mut length) {
        Ok(()) => {}
        Err(e) if e.kind() == ErrorKind::UnexpectedEof => return Ok(None),
        Err(e) => return Err(e).context("read message length"),
    }
    let length = u32::from_ne_bytes(length);
    if length > MAX_MESSAGE_BYTES {
        bail!("message of {length} bytes is over the {MAX_MESSAGE_BYTES} byte limit");
    }
    let mut body = vec![0u8; length as usize];
    input.read_exact(&mut body).context("read message body")?;
    serde_json::from_slice(&body).context("parse message").map(Some)
}

fn write_message(output: &mut impl Write, message: &Value) -> Result<()> {
    let body = serde_json::to_vec(message)?;
    output.write_all(&u32::try_from(body.len())?.to_ne_bytes())?;
    output.write_all(&body)?;
    output.flush()?;
    Ok(())
}

/// The log holds page URLs and searches, so only the owner may read it.
fn append(log: &Path, event: &Value) -> Result<()> {
    if let Some(dir) = log.parent() {
        fs::create_dir_all(dir).with_context(|| format!("create {}", dir.display()))?;
    }
    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .mode(0o600)
        .open(log)
        .with_context(|| format!("open {}", log.display()))?;
    // One write per line, so concurrent hosts cannot interleave.
    file.write_all(format!("{event}\n").as_bytes())?;
    Ok(())
}

pub fn serve(input: &mut impl Read, output: &mut impl Write, log: &Path) -> Result<()> {
    while let Some(event) = read_message(input)? {
        append(log, &event)?;
        write_message(output, &json!({ "ok": true }))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests;
