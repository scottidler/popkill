use serde_json::Value;

use super::*;

#[test]
fn writes_a_manifest_for_only_this_extension() {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = install(&dir.path().join("hosts"), Path::new("/bin/popkill")).expect("install");

    let manifest: Value = serde_json::from_str(&fs::read_to_string(&path).expect("read")).expect("json");
    assert!(path.ends_with("hosts/popkill.json"));
    assert_eq!(manifest["path"], "/bin/popkill");
    assert_eq!(
        manifest["allowed_extensions"],
        serde_json::json!(["popkill@scottidler"])
    );
}

#[test]
fn registers_in_the_mozilla_hosts_directory() {
    assert!(hosts_dir().expect("dir").ends_with(".mozilla/native-messaging-hosts"));
}
