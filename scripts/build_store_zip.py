#!/usr/bin/env python3
"""Validate the extension and build a root-manifest.json store ZIP into untracked dist/.

The build fails, and leaves no ZIP for that version and target behind, if anything unexpected would
be shipped. Output is reproducible: identical sources give byte-identical archives (given the same
zlib implementation, since that decides the compressed bytes).
"""

from __future__ import annotations

import argparse
import io
import json
import pathlib
import posixpath
import re
import struct
import sys
import zipfile
import zlib
from html.parser import HTMLParser

ROOT = pathlib.Path(__file__).resolve().parent.parent
INCLUDE_PATHS = (
    "manifest.json",
    "src",
    "assets/icons",
    "LICENSE",
    "PRIVACY.md",
    "TRADEMARK_NOTICE.md",
)
IGNORED_NAMES = {".DS_Store", "Thumbs.db", "__pycache__"}
SRC_SUFFIXES = {".js", ".css", ".html"}
ASSET_SUFFIXES = {".png"}
ALLOWED_HOSTS = {"https://docs.google.com/spreadsheets/*"}
ALLOWED_MANIFEST_KEYS = {
    "manifest_version", "name", "short_name", "version", "description", "permissions",
    "icons", "action", "background", "content_scripts", "commands", "content_security_policy",
}
FIREFOX_GECKO_ID = "{d8c4a19e-7b2f-4e65-9a38-5c1f6e2d8b40}"
FIREFOX_MIN_VERSION = "142.0"
FIREFOX_NAME = "Cruxbeam — Google Sheets™ Crosshair"
ALLOWED_CONTENT_SCRIPT_KEYS = {"matches", "js", "css", "run_at"}
REQUIRED_CSP = "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'self'"
PNG_CHUNKS = {b"IHDR", b"PLTE", b"tRNS", b"IDAT", b"IEND"}
ZIP_EPOCH = (1980, 1, 1, 0, 0, 0)
FORBIDDEN_CODE = (
    (".js", re.compile(r"\beval\s*\(|\bFunction\s*\("), "dynamic code execution"),
    (".js", re.compile(r"\bimportScripts\s*\(|\b(?:import|from)\s*\(?\s*['\"`](?:https?:)?//"), "remote script"),
    (".js", re.compile(r"\bfetch\s*\(|\b(?:XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b"), "network request"),
    (".css", re.compile(r"@import\b|\burl\(\s*['\"]?(?:https?:)?//", re.I), "imported or remote stylesheet"),
)
HTML_REFERENCE = re.compile(r"<(?:script|link|img)\b[^>]*\s(?:src|href)\s*=\s*['\"]([^'\"]+)['\"]", re.I)
MODULE_REFERENCE = re.compile(r"\b(?:import|from)\s*\(?\s*['\"`](\.{1,2}/[^'\"`]+)['\"`]")
LOCAL_PATH = re.compile(r"/(?:Users|home)/[^/\s]+|[A-Za-z]:\\Users\\")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}")


class PackagingError(Exception):
    """Raised when the source tree is not safe to publish."""


class ExtensionHtmlPolicy(HTMLParser):
    """Reject inline scripts, inline styles, event handlers, and remote resources in extension HTML."""

    def __init__(self, name: str):
        super().__init__(convert_charrefs=True)
        self.name = name
        self.in_script = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_lower = tag.lower()
        attributes = {key.lower(): value for key, value in attrs}
        if tag_lower == "style":
            raise PackagingError(f"inline style block found in {self.name}")
        if "style" in attributes:
            raise PackagingError(f"inline style attribute found in {self.name}")
        if any(key.lower().startswith("on") for key, _ in attrs):
            raise PackagingError(f"inline script event handler found in {self.name}")
        if tag_lower == "script":
            source = attributes.get("src")
            if not source or source.lstrip().startswith(("//", "http:", "https:", "data:")):
                raise PackagingError(f"inline script or remote script found in {self.name}")
            self.in_script = True
        if tag_lower == "link" and "stylesheet" in (attributes.get("rel") or "").lower():
            href = attributes.get("href") or ""
            if not href or href.lstrip().startswith(("//", "http:", "https:", "data:")):
                raise PackagingError(f"remote resource stylesheet found in {self.name}")
        for attr_name in ("src", "href"):
            val = attributes.get(attr_name) or ""
            if val.lstrip().startswith(("//", "http:", "https:")):
                raise PackagingError(f"remote resource found in {self.name}")

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "script":
            self.in_script = False

    def handle_data(self, data: str) -> None:
        if self.in_script and data.strip():
            raise PackagingError(f"inline script body found in {self.name}")


def iter_files(root: pathlib.Path) -> list[pathlib.Path]:
    files: list[pathlib.Path] = []
    for rel in INCLUDE_PATHS:
        target = root / rel
        if not target.exists():
            raise PackagingError(f"required path is missing: {rel}")
        if target.is_symlink():
            raise PackagingError(f"symbolic link is not allowed: {rel}")
        if target.is_file():
            files.append(target)
            continue
        for item in sorted(target.rglob("*")):
            if item.name in IGNORED_NAMES:
                continue
            if item.is_symlink():
                raise PackagingError(f"symbolic link is not allowed: {item.relative_to(root).as_posix()}")
            if item.is_dir():
                continue
            allowed = SRC_SUFFIXES if rel == "src" else ASSET_SUFFIXES
            if item.name.startswith(".") or item.suffix not in allowed:
                raise PackagingError(f"unexpected file: {item.relative_to(root).as_posix()}")
            files.append(item)
    return sorted(files, key=lambda p: (p.name != "manifest.json", p.relative_to(root).as_posix()))


def check_png(name: str, data: bytes) -> tuple[int, int]:
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise PackagingError(f"not a PNG file: {name}")
    offset = 8
    chunks: list[bytes] = []
    image_data_seen = False
    while offset + 12 <= len(data):
        length, chunk = struct.unpack(">I4s", data[offset : offset + 8])
        end = offset + 12 + length
        if end > len(data):
            raise PackagingError(f"truncated PNG chunk in {name}")
        payload = data[offset + 8 : offset + 8 + length]
        expected_crc = struct.unpack(">I", data[offset + 8 + length : end])[0]
        if (zlib.crc32(chunk + payload) & 0xFFFFFFFF) != expected_crc:
            raise PackagingError(f"invalid PNG checksum in {name}")
        if chunk not in PNG_CHUNKS:
            raise PackagingError(f"metadata chunk {chunk!r} found in {name}")
        if not chunks and (chunk != b"IHDR" or length != 13):
            raise PackagingError(f"PNG must begin with a 13-byte IHDR in {name}")
        if chunk == b"IHDR" and chunks:
            raise PackagingError(f"duplicate PNG header in {name}")
        if chunk == b"IDAT":
            image_data_seen = True
        if chunk == b"IEND" and (length != 0 or not image_data_seen):
            raise PackagingError(f"invalid PNG end chunk in {name}")
        chunks.append(chunk)
        offset = end
        if chunk == b"IEND":
            break
    if not chunks or chunks[-1] != b"IEND" or offset != len(data):
        raise PackagingError(f"truncated PNG or trailing data: {name}")
    if b"IHDR" in chunks[1:] or b"IDAT" not in chunks:
        raise PackagingError(f"invalid PNG chunk order in {name}")
    return struct.unpack(">II", data[16:24])


def check_text(name: str, data: bytes) -> None:
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError as error:
        raise PackagingError(f"file is not UTF-8 text: {name}") from error
    for suffix, pattern, label in FORBIDDEN_CODE:
        if name.endswith(suffix) and pattern.search(text):
            raise PackagingError(f"{label} found in {name}")
    if name.endswith(".html"):
        ExtensionHtmlPolicy(name).feed(text)
    if LOCAL_PATH.search(text):
        raise PackagingError(f"local filesystem path found in {name}")
    if EMAIL.search(text):
        raise PackagingError(f"email address found in {name}")


def check_references(name: str, data: bytes, contents: dict[str, bytes]) -> None:
    pattern = {".html": HTML_REFERENCE, ".js": MODULE_REFERENCE}.get(posixpath.splitext(name)[1])
    for reference in pattern.findall(data.decode("utf-8")) if pattern else ():
        if posixpath.normpath(posixpath.join(posixpath.dirname(name), reference)) not in contents:
            raise PackagingError(f"{name} refers to a missing file: {reference}")


def is_valid_version(version: object) -> bool:
    parts = version.split(".") if isinstance(version, str) else []
    return 1 <= len(parts) <= 4 and all(re.fullmatch(r"0|[1-9]\d{0,4}", p) and int(p) <= 65535 for p in parts)


def adapt_manifest_for_firefox(manifest: dict) -> dict:
    ff = json.loads(json.dumps(manifest))
    ff["name"] = FIREFOX_NAME
    bg = ff.get("background")
    if isinstance(bg, dict) and isinstance(bg.get("service_worker"), str):
        new_bg: dict = {"scripts": [bg["service_worker"]]}
        if "type" in bg:
            new_bg["type"] = bg["type"]
        ff["background"] = new_bg
    ff["browser_specific_settings"] = {
        "gecko": {
            "id": FIREFOX_GECKO_ID,
            "strict_min_version": FIREFOX_MIN_VERSION,
            "data_collection_permissions": {
                "required": ["none"]
            },
        }
    }
    return ff


def check_manifest(manifest: dict, contents: dict[str, bytes], target: str = "cws") -> None:
    def require(condition: bool, message: str) -> None:
        if not condition:
            raise PackagingError(f"manifest.json: {message}")

    require(manifest.get("manifest_version") == 3, "manifest_version must be 3")
    require("author" not in manifest, 'deprecated "author" key must be omitted')
    name = manifest.get("name")
    description = manifest.get("description")
    version = manifest.get("version")
    max_name_len = 45 if target == "firefox" else 75
    require(isinstance(name, str) and 0 < len(name) <= max_name_len, f"name must be 1-{max_name_len} characters")
    require(isinstance(description, str) and 0 < len(description) <= 132, "description must be 1-132 characters")
    require(is_valid_version(version), "version must be one to four dot-separated integers up to 65535")
    require("host_permissions" not in manifest, "host_permissions must be omitted")
    require(manifest.get("permissions") == ["storage"], 'unapproved permission (must be exactly ["storage"])')

    allowed_keys = set(ALLOWED_MANIFEST_KEYS)
    if target == "firefox":
        allowed_keys.add("browser_specific_settings")
    for key in manifest:
        require(key in allowed_keys, f"unapproved key: {key}")

    scripts = manifest.get("content_scripts")
    require(isinstance(scripts, list) and len(scripts) == 1, "exactly one content script is required")
    entry = scripts[0]
    require(isinstance(entry, dict), "content script entry must be an object")
    for key in entry:
        require(key in ALLOWED_CONTENT_SCRIPT_KEYS, f"unapproved content script key: {key}")
    require(entry.get("matches") == sorted(ALLOWED_HOSTS), "unapproved host access")
    require(
        not entry.get("all_frames", False)
        and not entry.get("match_about_blank", False)
        and not entry.get("match_origin_as_fallback", False),
        "content script must not extend matching to other frames",
    )
    require(
        manifest.get("content_security_policy") == {"extension_pages": REQUIRED_CSP},
        "content_security_policy must be the strict baseline",
    )

    background = manifest.get("background")
    action = manifest.get("action")
    require(isinstance(action, dict) and isinstance(action.get("default_popup"), str),
            "action popup is required")

    references: list[str] = [action["default_popup"]]
    if target == "firefox":
        require(
            isinstance(background, dict)
            and isinstance(background.get("scripts"), list)
            and len(background["scripts"]) > 0
            and all(isinstance(s, str) for s in background["scripts"])
            and "service_worker" not in background,
            "firefox background scripts list is required without service_worker",
        )
        bss = manifest.get("browser_specific_settings")
        gecko = bss.get("gecko") if isinstance(bss, dict) else None
        require(
            isinstance(gecko, dict)
            and gecko.get("id") == FIREFOX_GECKO_ID
            and gecko.get("strict_min_version") == FIREFOX_MIN_VERSION
            and gecko.get("data_collection_permissions") == {"required": ["none"]},
            "firefox browser_specific_settings.gecko metadata is invalid",
        )
        references.extend(background["scripts"])
    else:
        require(isinstance(background, dict) and isinstance(background.get("service_worker"), str),
                "background service worker is required")
        references.append(background["service_worker"])

    references += [path for s in scripts for path in s.get("js", []) + s.get("css", [])]
    for reference in references:
        require(reference in contents, f"referenced file is missing: {reference}")

    action_icons = action.get("default_icon", {})
    require(isinstance(action_icons, dict), "action default_icon must be an object")
    for icons in (manifest.get("icons", {}), action_icons):
        require(isinstance(icons, dict), "icons must be an object")
        for size, path in icons.items():
            require(path in contents, f"referenced file is missing: {path}")
            require(check_png(path, contents[path]) == (int(size), int(size)), f"{path} is not {size}x{size}")


def build_archive(contents: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for name, data in contents.items():
            info = zipfile.ZipInfo(name, date_time=ZIP_EPOCH)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            zf.writestr(info, data)
    return buffer.getvalue()


def main() -> int:
    parser = argparse.ArgumentParser(description="Build Cruxbeam MV3 store package.")
    parser.add_argument("--target", choices=("cws", "edge", "firefox"), default="cws")
    args = parser.parse_args()

    dist_dir = ROOT / "dist"
    try:
        # Remove any previous ZIP for this version & target first so a failed build never leaves a stale ZIP
        raw_manifest = json.loads((ROOT / "manifest.json").read_bytes())
        if not isinstance(raw_manifest, dict):
            raise PackagingError("manifest.json must contain a JSON object")
        version = raw_manifest.get("version")
        if not is_valid_version(version):
            raise PackagingError("manifest.json: version must be one to four dot-separated integers up to 65535")
        out_zip = dist_dir / f"cruxbeam-{version}-{args.target}.zip"
        out_zip.unlink(missing_ok=True)

        contents = {p.relative_to(ROOT).as_posix(): p.read_bytes() for p in iter_files(ROOT)}
        if args.target == "firefox":
            ff_manifest = adapt_manifest_for_firefox(json.loads(contents["manifest.json"]))
            contents["manifest.json"] = (json.dumps(ff_manifest, indent=2) + "\n").encode("utf-8")
        for name, data in contents.items():
            if name.endswith(".png"):
                check_png(name, data)
            else:
                check_text(name, data)
                check_references(name, data, contents)
        check_manifest(json.loads(contents["manifest.json"]), contents, target=args.target)
        archive = build_archive(contents)
    except (PackagingError, OSError, AttributeError, KeyError, TypeError, ValueError, struct.error) as error:
        print(f"Packaging failed: {error}", file=sys.stderr)
        return 1

    dist_dir.mkdir(parents=True, exist_ok=True)
    out_zip.write_bytes(archive)
    print(f"Built {out_zip.relative_to(ROOT)} ({len(archive)} bytes, {len(contents)} files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
