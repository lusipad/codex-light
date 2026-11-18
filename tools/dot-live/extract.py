"""Extract the original Dot UI and call components from the pinned Windows desktop build."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import struct
import tempfile
import zipfile


VERSION = "26.1111.2228.0"
ASAR_SHA256 = "2551cba1057a05cdc5cf5d75b146fac4092bff4ce77a10c43e3286c88d24c82d"
ASSETS = "webview/assets/"

# The two import groups in module o91h and the conversation prefetches.
HOME = {993374, 983280, 877217, 135279, 722001, 427361, 289848, 569087, 658733}
CONVERSATION = {198667, 992177, 993374, 983280, 541638, 877217, 435437, 135279,
                914909, 791964, 238393, 309092, 602117, 350901, 33652, 178078,
                267015, 713606, 13181, 197966}
CHUNKS = HOME | CONVERSATION | {907538, 757723, 908313, 98815}
CALL_CSS = {"16a13e66b3ca.css", "70807c22f823.css", "e2d6e4340a47.css"}
HOST_FILES = {".vite/build/preload.js", ".vite/build/early-bootstrap-331-29198f5b57adf59a.js"}


def walk(node, prefix=""):
    for name, entry in node["files"].items():
        path = prefix + name
        if "files" in entry:
            yield from walk(entry, path + "/")
        else:
            yield path, entry


def selected(path):
    if path in HOST_FILES:
        return True
    if path.startswith(ASSETS + "orbit-character-"):
        return True
    name = path.removeprefix(ASSETS)
    if re.fullmatch(r"(?:orbit-ringing|realtime-(?:start|end|voice-mute|voice-unmute))\.[\da-f]+\.wav", name):
        return True
    if re.fullmatch(r"workers/realtime-buffered-audio-worklet\.[\da-f]+\.js", name):
        return True
    filename = name.removeprefix("async/")
    if filename == name:
        return False
    chunk = re.fullmatch(r"(\d+)\.[\da-f]+\.js", filename)
    return filename in CALL_CSS or (chunk is not None and int(chunk[1]) in CHUNKS)


def extract(archive, output):
    with archive.open("rb") as source:
        digest = hashlib.file_digest(source, "sha256").hexdigest()
        if digest != ASAR_SHA256:
            raise ValueError(f"Expected the original {VERSION} app.asar. SHA-256 received: {digest}")
        source.seek(0)
        _, header_size, _, json_size = struct.unpack("<IIII", source.read(16))
        header = json.loads(source.read(json_size))
        base = 8 + header_size
        output.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=output.parent) as staging:
            package = Path(staging) / output.name
            members = {}
            with zipfile.ZipFile(package, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
                for path, entry in walk(header):
                    if not selected(path):
                        continue
                    source.seek(base + int(entry["offset"]))
                    data = source.read(entry["size"])
                    integrity = entry["integrity"]
                    actual = hashlib.sha256(data).hexdigest()
                    if len(data) != entry["size"] or integrity["algorithm"] != "SHA256" or actual != integrity["hash"]:
                        raise ValueError(f"Original member failed integrity check: {path}")
                    members[path] = actual
                    bundle.writestr(path, data)
                bundle.write(Path(__file__).with_name("README.md"), "README.md")
                manifest = {"desktopVersion": VERSION, "asarSha256": digest, "files": members}
                bundle.writestr("source.json", json.dumps(manifest, indent=2) + "\n")
            package.replace(output)
    print(f"{output} ({len(members)} verified original files)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("asar", type=Path)
    args = parser.parse_args()
    extract(args.asar, Path(__file__).resolve().parent / "dist" / f"dot-live-components-{VERSION}.zip")
