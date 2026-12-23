#!/usr/bin/env python3
"""Validate the extension and build a root-manifest.json store ZIP into untracked dist/.

The build fails, and leaves no ZIP behind, if anything unexpected would be shipped. Output is
reproducible: identical sources give byte-identical archives.
"""

from __future__ import annotations

import argparse
import io
import json
import pathlib
import re
import struct
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
INCLUDE_PATHS = (
    "manifest.json",
    "src",
    "assets",
    "LICENSE",
    "PRIVACY.md",
    "TRADEMARK_NOTICE.md",
)
IGNORED_NAMES = {".DS_Store", "Thumbs.db", "__pycache__"}
SRC_SUFFIXES = {".js", ".css", ".html"}
ASSET_SUFFIXES = {".png"}
ALLOWED_PERMISSIONS = {"storage"}
ALLOWED_HOSTS = {"https://docs.google.com/spreadsheets/*"}
REQUIRED_CSP = "script-src 'self'; object-src 'self'"
PNG_CHUNKS = {b"IHDR", b"PLTE", b"tRNS", b"IDAT", b"IEND"}
ZIP_EPOCH = (1980, 1, 1, 0, 0, 0)
FORBIDDEN_CODE = (
    (re.compile(r"\beval\s*\(|\bnew\s+Function\s*\("), "dynamic code execution"),
    (re.compile(r"\bimportScripts\s*\(|\b(?:import|from)\s*\(?\s*['\"](?:https?:)?//"), "remote script"),
    (re.compile(r"<script[^>]+src\s*=\s*['\"]?(?:https?:)?//", re.I), "remote script"),
)
LOCAL_PATH = re.compile(r"/(?:Users|home)/[^/\s]+|[A-Za-z]:\\Users\\")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}")
NEUTRAL_EMAILS = {"contributors@users.noreply.github.com"}


class PackagingError(Exception):
    """Raised when the source tree is not safe to publish."""


def iter_files(root: pathlib.Path) -> list[pathlib.Path]:
    files: list[pathlib.Path] = []
    for rel in INCLUDE_PATHS:
        target = root / rel
        if not target.exists():
            raise PackagingError(f"required path is missing: {rel}")
        for item in [target] if target.is_file() else sorted(target.rglob("*")):
            name = item.relative_to(root)
            if any(part in IGNORED_NAMES for part in name.parts):
                continue
            if item.is_symlink():
                raise PackagingError(f"symbolic link is not allowed: {name}")
            if not item.is_file():
                continue
            allowed = {"src": SRC_SUFFIXES, "assets": ASSET_SUFFIXES}.get(rel)
            if allowed is not None and item.suffix not in allowed:
                raise PackagingError(f"unexpected file: {name}")
            files.append(item)
    return files


def check_png(name: str, data: bytes) -> tuple[int, int]:
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise PackagingError(f"not a PNG file: {name}")
    offset = 8
    chunk = b""
    while offset + 8 <= len(data) and chunk != b"IEND":
        length, chunk = struct.unpack(">I4s", data[offset : offset + 8])
        if chunk not in PNG_CHUNKS:
            raise PackagingError(f"metadata chunk {chunk!r} found in {name}")
        offset += 12 + length
    if chunk != b"IEND" or offset != len(data):
        raise PackagingError(f"truncated PNG or trailing data: {name}")
    return struct.unpack(">II", data[16:24])


def check_text(name: str, data: bytes) -> None:
    text = data.decode("utf-8")
    if name.startswith("src/"):
        for pattern, label in FORBIDDEN_CODE:
            if pattern.search(text):
                raise PackagingError(f"{label} found in {name}")
    if LOCAL_PATH.search(text):
        raise PackagingError(f"local filesystem path found in {name}")
    if set(EMAIL.findall(text)) - NEUTRAL_EMAILS:
        raise PackagingError(f"email address found in {name}")


def check_manifest(manifest: dict, contents: dict[str, bytes]) -> None:
    def require(condition: bool, message: str) -> None:
        if not condition:
            raise PackagingError(f"manifest.json: {message}")

    require(manifest.get("manifest_version") == 3, "manifest_version must be 3")
    require("author" not in manifest, 'deprecated "author" key must be omitted')
    require(0 < len(manifest.get("name", "")) <= 75, "name must be 1-75 characters")
    require(0 < len(manifest.get("description", "")) <= 132, "description must be 1-132 characters")
    parts = manifest.get("version", "").split(".")
    require(
        1 <= len(parts) <= 4 and all(re.fullmatch(r"0|[1-9]\d{0,4}", p) and int(p) <= 65535 for p in parts),
        "version must be one to four dot-separated integers up to 65535",
    )
    scripts = manifest.get("content_scripts", [])
    hosts = set(manifest.get("host_permissions", []))
    hosts.update(match for entry in scripts for match in entry.get("matches", []))
    require(set(manifest.get("permissions", [])) <= ALLOWED_PERMISSIONS, "unapproved permission")
    require(hosts <= ALLOWED_HOSTS, "unapproved host access")
    for key in ("optional_permissions", "optional_host_permissions", "externally_connectable",
                "web_accessible_resources", "update_url", "key"):
        require(key not in manifest, f"unapproved key: {key}")
    require(
        manifest.get("content_security_policy") == {"extension_pages": REQUIRED_CSP},
        "content_security_policy must be the strict baseline",
    )

    references = [manifest["background"]["service_worker"], manifest["action"]["default_popup"]]
    references += [path for entry in scripts for path in entry.get("js", []) + entry.get("css", [])]
    for reference in references:
        require(reference in contents, f"referenced file is missing: {reference}")
    for icons in (manifest.get("icons", {}), manifest["action"].get("default_icon", {})):
        for size, path in icons.items():
            require(path in contents, f"referenced file is missing: {path}")
            require(check_png(path, contents[path]) == (int(size), int(size)), f"{path} is not {size}x{size}")
    require("128" in manifest.get("icons", {}), "a 128x128 icon is required")


def build_archive(contents: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, data in contents.items():
            # Fixed timestamp, platform and mode: nothing about the build machine is recorded
            info = zipfile.ZipInfo(name, date_time=ZIP_EPOCH)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            zf.writestr(info, data)
    return buffer.getvalue()


def main() -> int:
    parser = argparse.ArgumentParser(description="Package Cruxbeam MV3 store ZIP.")
    parser.add_argument("--target", choices=("cws", "edge"), default="cws")
    args = parser.parse_args()

    dist_dir = ROOT / "dist"
    try:
        contents = {p.relative_to(ROOT).as_posix(): p.read_bytes() for p in iter_files(ROOT)}
        for name, data in contents.items():
            if name.endswith(".png"):
                check_png(name, data)
            else:
                check_text(name, data)
        manifest = json.loads(contents["manifest.json"])
        check_manifest(manifest, contents)
        out_zip = dist_dir / f"cruxbeam-{manifest['version']}-{args.target}.zip"
        archive = build_archive(contents)
    except (PackagingError, KeyError, ValueError, struct.error) as error:
        print(f"Packaging failed: {error}", file=sys.stderr)
        return 1

    dist_dir.mkdir(parents=True, exist_ok=True)
    out_zip.write_bytes(archive)
    print(f"Built {out_zip.relative_to(ROOT).as_posix()} ({len(archive)} bytes, {len(contents)} files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
