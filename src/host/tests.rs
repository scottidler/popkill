use std::os::unix::fs::PermissionsExt;

use super::*;

fn frame(body: &[u8]) -> Vec<u8> {
    let mut out = (body.len() as u32).to_ne_bytes().to_vec();
    out.extend_from_slice(body);
    out
}

fn args(list: &[&str]) -> Vec<String> {
    list.iter().map(|s| s.to_string()).collect()
}

#[test]
fn detects_only_a_firefox_launch() {
    let manifest = "/home/u/.mozilla/native-messaging-hosts/popkill.json";
    assert!(launched_by_firefox(&args(&["popkill", manifest, EXTENSION_ID])));
    assert!(!launched_by_firefox(&args(&["popkill", manifest, "other@x"])));
    assert!(!launched_by_firefox(&args(&["popkill", "/tmp/x.json", EXTENSION_ID])));
    assert!(!launched_by_firefox(&args(&["popkill", "install"])));
}

#[test]
fn appends_one_line_per_message_and_acks_each() {
    let dir = tempfile::tempdir().expect("tempdir");
    let log = dir.path().join("logs/popkill.log");
    let mut input = frame(br#"{"ev":"a"}"#);
    input.extend(frame(b"{\n \"ev\": \"b\"\n}"));
    // A fixed-size output, so a serve loop that never ends errors instead of hanging.
    let mut buffer = [0u8; 64];
    let mut output = &mut buffer[..];

    serve(&mut input.as_slice(), &mut output, &log).expect("serve");
    let unused = output.len();

    assert_eq!(
        fs::read_to_string(&log).expect("log"),
        "{\"ev\":\"a\"}\n{\"ev\":\"b\"}\n"
    );
    let ack = frame(br#"{"ok":true}"#);
    assert_eq!(buffer[..buffer.len() - unused], [ack.clone(), ack].concat());
    assert_eq!(fs::metadata(&log).expect("meta").permissions().mode() & 0o777, 0o600);
}

#[test]
fn rejects_oversized_truncated_and_non_json_messages() {
    let dir = tempfile::tempdir().expect("tempdir");
    let log = dir.path().join("popkill.log");
    let oversized = (MAX_MESSAGE_BYTES + 1).to_ne_bytes().to_vec();
    let mut truncated = frame(br#"{"ev":"a"}"#);
    truncated.pop();

    for input in [oversized, truncated, frame(b"nope")] {
        assert!(serve(&mut input.as_slice(), &mut &mut [0u8; 64][..], &log).is_err());
    }
    assert!(!log.exists());
}

struct Broken;

impl Read for Broken {
    fn read(&mut self, _: &mut [u8]) -> std::io::Result<usize> {
        Err(ErrorKind::PermissionDenied.into())
    }
}

fn json_of_length(length: u32) -> Vec<u8> {
    let text = "a".repeat(length as usize - 2);
    frame(format!("\"{text}\"").as_bytes())
}

#[test]
fn reads_a_message_then_reports_end_of_input() {
    let input = frame(br#"{"ev":"a"}"#);
    let mut input = input.as_slice();
    assert_eq!(read_message(&mut input).expect("read"), Some(json!({"ev": "a"})));
    assert_eq!(read_message(&mut input).expect("eof"), None);
}

#[test]
fn a_failed_read_is_an_error_not_end_of_input() {
    assert!(read_message(&mut Broken).is_err());
}

#[test]
fn accepts_exactly_the_limit_and_rejects_one_byte_more() {
    let limit = 1_048_576;
    assert!(read_message(&mut json_of_length(limit).as_slice()).is_ok());
    assert!(read_message(&mut json_of_length(limit + 1).as_slice()).is_err());
}

#[test]
fn logs_under_the_local_data_directory() {
    assert!(log_path().expect("path").ends_with("popkill/logs/popkill.log"));
}
