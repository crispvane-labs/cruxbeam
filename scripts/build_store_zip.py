#!/usr/bin/env python3
"""Build a clean, root-manifest.json Manifest V3 store ZIP into untracked dist/."""

from __future__ import annotations

import argparse
import json
import pathlib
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
EXCLUDED_NAMES = {".DS_Store", "Thumbs.db", "__pycache__"}


def iter_files(root: pathlib.Path) -> list[pathlib.Path]:
    files: list[pathlib.Path] = []
    for rel in INCLUDE_PATHS:
        target = root / rel
        if not target.exists():
            continue
        if target.is_file():
            files.append(target)
        else:
            for item in sorted(target.rglob("*")):
                if item.is_file() and not any(p in EXCLUDED_NAMES for p in item.parts):
                    files.append(item)
    return files


def main() -> int:
    parser = argparse.ArgumentParser(description="Package Cruxbeam MV3 store ZIP.")
    parser.add_argument("--target", choices=("cws", "edge"), default="cws")
    args = parser.parse_args()

    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    dist_dir = ROOT / "dist"
    dist_dir.mkdir(parents=True, exist_ok=True)
    out_zip = dist_dir / f"cruxbeam-{version}-{args.target}.zip"

    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in iter_files(ROOT):
            arcname = file_path.relative_to(ROOT).as_posix()
            zf.write(file_path, arcname=arcname)

    print(f"Built {out_zip.relative_to(ROOT)} ({out_zip.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
