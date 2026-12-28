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
    let mut output = Vec::new();

    serve(&mut input.as_slice(), &mut output, &log).expect("serve");

    assert_eq!(
        fs::read_to_string(&log).expect("log"),
        "{\"ev\":\"a\"}\n{\"ev\":\"b\"}\n"
    );
    let ack = frame(br#"{"ok":true}"#);
    assert_eq!(output, [ack.clone(), ack].concat());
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
        assert!(serve(&mut input.as_slice(), &mut Vec::new(), &log).is_err());
    }
    assert!(!log.exists());
}
