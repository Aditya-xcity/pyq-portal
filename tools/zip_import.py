"""Safely extract PDFs from a ZIP into a new or empty directory.

usage: python -I tools/zip_import.py <archive.zip> <out_dir>

Rejects path traversal, absolute paths, drive letters, symlinks, nested archives,
non-PDF members and files whose content is not a PDF. Never overwrites, and
enforces size, count and compression-ratio limits. Prints a JSON summary.
"""
import json
import os
import re
import shutil
import stat
import sys
import zipfile

MAX_FILES = 8000
MAX_TOTAL = 3 * 1024**3
MAX_MEMBER = 60 * 1024 * 1024
MAX_RATIO = 200


def main(zip_path: str, out_dir: str) -> int:
    os.makedirs(out_dir, exist_ok=True)
    root = os.path.realpath(out_dir)
    summary = {"extracted": 0, "skipped": []}
    total = 0
    with zipfile.ZipFile(zip_path) as zf:
        infos = zf.infolist()
        if len(infos) > MAX_FILES:
            raise SystemExit(f"too many entries ({len(infos)})")
        for i in infos:
            name = i.filename.replace("\\", "/")
            if i.is_dir():
                continue
            parts = [p for p in name.split("/") if p not in ("", ".")]
            reason = None
            target = None
            if stat.S_ISLNK(i.external_attr >> 16):
                reason = "symlink"
            elif name.startswith("/") or re.match(r"^[A-Za-z]:", name) or ".." in parts:
                reason = "unsafe path"
            elif not name.lower().endswith(".pdf"):
                reason = "not a pdf"
            elif i.file_size > MAX_MEMBER:
                reason = "too large"
            elif i.compress_size and i.file_size / i.compress_size > MAX_RATIO:
                reason = "suspicious compression ratio"
            elif total + i.file_size > MAX_TOTAL:
                reason = "archive total too large"
            if reason is None:
                target = os.path.realpath(os.path.join(out_dir, *parts))
                if os.path.commonpath([target, root]) != root:
                    reason = "escapes output directory"
                elif os.path.exists(target):
                    reason = "would overwrite"
            if reason is None:
                with zf.open(i) as s:
                    if s.read(5) != b"%PDF-":
                        reason = "content is not a PDF"
            if reason:
                summary["skipped"].append({"name": name, "reason": reason})
                continue
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with zf.open(i) as s, open(target, "wb") as o:
                shutil.copyfileobj(s, o)
            total += i.file_size
            summary["extracted"] += 1
    print(json.dumps(summary))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1], sys.argv[2]))
