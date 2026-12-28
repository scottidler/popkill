# popkill

Firefox extension that kills click-catcher overlays and closes popups you did not click for, plus a native host that logs what it did.

## Layout

- `extension/`: the Firefox extension
- `src/`: the `popkill` binary (native messaging host)

## Install

```bash
cargo install --path .
popkill install   # registers the binary with Firefox
otto sign         # builds the signed .xpi in web-ext-artifacts/
```

## Logs

`~/.local/share/popkill/logs/popkill.log`: one JSON event per line. It holds page URLs and searches, so it is readable by the owner only.
