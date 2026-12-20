"""Build the canonical manifest from hashed inventories.

Usage:
  python tools/ingest.py --staging <dir> [--apply] [--report <dir>]

Reads ``inv_{gehu,geu_sem3,geu_sem5,existing}.json`` (produced by
hash_inventory.py) from the staging directory, classifies every PDF from its
path/filename, de-duplicates exact copies by SHA-256 within a university,
and writes ``public/data/manifest.json``. With ``--apply`` the publishable new
PDFs are copied from the staging tree into ``public/resources``.

Documents that cannot be classified with certainty are *not published*; they
are written to the local review queue in the report directory.
"""
from __future__ import annotations

import argparse
import collections
import datetime
import json
import os
import re
import shutil
import sys

sys.path.insert(0, os.path.dirname(__file__))
from classify import classify_existing, classify_gehu, classify_geu  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = os.path.join(ROOT, "public")
PUBLISH_BRANCHES = {"CSE", "Common"}

UNIVERSITIES = [
    {"id": "gehu", "name": "Graphic Era Hill University", "short": "GEHU"},
    {"id": "geu", "name": "Graphic Era (Deemed to be) University", "short": "GEU"},
]


def safe_name(name: str) -> str:
    stem, ext = os.path.splitext(name)
    stem = re.sub(r"[^A-Za-z0-9._()&-]+", "-", stem).strip("-.")
    return (stem or "file") + ext.lower()


def load(staging: str, key: str):
    with open(os.path.join(staging, f"inv_{key}.json"), encoding="utf-8") as f:
        return json.load(f)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--staging", required=True)
    ap.add_argument("--report", default=os.path.join(ROOT, "AI_LOG"))
    ap.add_argument("--apply", action="store_true")
    a = ap.parse_args()
    os.makedirs(a.report, exist_ok=True)

    records = []  # one per physical source file
    for e in load(a.staging, "existing"):
        if not e["rel"].lower().endswith(".pdf"):
            continue
        records.append({**e, "uni": "gehu", "origin": "existing", "published_path": "BTech_CSE/" + e["rel"],
                        "meta": classify_existing(e["rel"]), "src_abs": None, "source_label": "BTech_CSE/" + e["rel"]})
    for e in load(a.staging, "gehu"):
        if not e["rel"].lower().endswith(".pdf"):
            continue
        rel = e["rel"].split("/", 1)[1]  # strip QP_GEHU(Btl)/
        records.append({**e, "uni": "gehu", "origin": "gehu-zip", "meta": classify_gehu(rel),
                        "src_abs": os.path.join(a.staging, "gehu", e["rel"]),
                        "source_label": "Graphic Era Hill.zip/" + e["rel"]})
    for key, label in (("geu_sem3", "B.Tech 3rd Sem-…zip"), ("geu_sem5", "B.Tech 5th Sem-…zip")):
        for e in load(a.staging, key):
            if not e["rel"].lower().endswith(".pdf"):
                continue
            records.append({**e, "uni": "geu", "origin": key, "meta": classify_geu(e["rel"]),
                            "src_abs": os.path.join(a.staging, key, e["rel"]),
                            "source_label": f"{label}/{e['rel']}"})

    # ---- group by (university, hash) -> one canonical document
    groups: dict[tuple, list] = collections.defaultdict(list)
    for r in records:
        groups[(r["uni"], r["sha256"])].append(r)

    cross_uni = collections.defaultdict(set)
    for r in records:
        cross_uni[r["sha256"]].add(r["uni"])
    cross_uni_hashes = [h for h, s in cross_uni.items() if len(s) > 1]

    # filename collisions with different content
    by_name = collections.defaultdict(set)
    for r in records:
        by_name[(r["uni"], os.path.basename(r["rel"]).lower())].add(r["sha256"])
    same_name_diff_content = sum(1 for v in by_name.values() if len(v) > 1)

    used_paths: set[str] = {r["published_path"] for r in records if r["origin"] == "existing"}
    docs, review, out_of_scope, conflicts = [], [], [], []
    to_copy = []
    for (uni, sha), recs in sorted(groups.items(), key=lambda kv: (kv[0][0], kv[1][0]["source_label"])):
        # prefer the already-published copy, then the most complete metadata
        recs.sort(key=lambda r: (r["origin"] != "existing", -sum(v is not None for k, v in r["meta"].items() if k != "notes")))
        primary = recs[0]
        m = dict(primary["meta"])
        notes = list(m.pop("notes"))
        # conflicts between duplicate copies
        for other in recs[1:]:
            for k in ("semester", "examType", "examYear", "branch"):
                ov = other["meta"].get(k)
                if k == "branch" and {ov, m.get(k)} == {"CSE", "Common"}:
                    continue
                if ov is not None and m.get(k) is not None and ov != m[k]:
                    conflicts.append({"sha256": sha, "field": k, "a": m[k], "b": ov,
                                      "sources": [primary["source_label"], other["source_label"]]})
                    notes.append(f"conflict on {k} between duplicate copies")
            for k in ("semester", "examType", "examYear", "examMonth", "courseCode", "subject", "branch"):
                if m.get(k) is None and other["meta"].get(k) is not None:
                    m[k] = other["meta"][k]
        entry = {
            "sources": [{"origin": r["origin"], "path": r["source_label"]} for r in recs],
            "sha256": sha, "uni": uni, "meta": m, "notes": notes, "size": primary["size"],
            "original": os.path.basename(primary["rel"]),
        }
        if m["degree"] != "B.Tech" or m.get("branch") not in PUBLISH_BRANCHES:
            out_of_scope.append({**entry, "reason": "outside B.Tech CSE/common scope"})
            continue
        missing = [k for k in ("examType",) if m.get(k) is None]
        if missing:
            review.append({**entry, "reason": "missing " + ",".join(missing)})
            continue
        if primary["origin"] == "existing":
            path = primary["published_path"]
        else:
            folder = f"resources/{uni}/{m['branch'].lower()}/sem{m['semester'] or 'x'}/{m['examType']}/{m.get('courseCode') or 'unspecified'}"
            fname = safe_name(entry["original"])
            path = f"{folder}/{fname}"
            if path in used_paths:
                base, ext = os.path.splitext(fname)
                path = f"{folder}/{base}-{sha[:8]}{ext}"
            used_paths.add(path)
            to_copy.append((primary["src_abs"], os.path.join(PUBLIC, path)))
        entry["path"] = path
        docs.append(entry)

    # ---- courses table: only explicit, unambiguous names
    names = collections.defaultdict(collections.Counter)
    for d in docs:
        if d["meta"].get("courseCode") and d["meta"].get("subject"):
            names[(d["uni"], d["meta"]["courseCode"])][d["meta"]["subject"]] += 1
    courses = []
    for (uni, code), c in sorted(names.items()):
        courses.append({"universityId": uni, "code": code, "name": sorted(c.items(), key=lambda kv: (-kv[1], -len(kv[0])))[0][0],
                        "nameVariants": sorted(c) if len(c) > 1 else []})

    out_docs = []
    for d in sorted(docs, key=lambda d: (d["uni"], d["meta"]["semester"] or 99, d["meta"]["examType"], d["path"])):
        m = d["meta"]
        out_docs.append({
            "id": "pyq-" + d["sha256"][:12],
            "universityId": d["uni"], "degree": "B.Tech", "branch": m["branch"],
            "semester": m["semester"], "group": m.get("group"),
            "subject": m.get("subject"), "courseCode": m.get("courseCode"),
            "resourceType": "pyq", "examType": m["examType"], "examYear": m.get("examYear"),
            "examMonth": m.get("examMonth"), "examSet": m.get("examSet"),
            "originalFilename": d["original"], "path": d["path"], "sizeBytes": d["size"],
            "sha256": d["sha256"], "alsoSeenAs": [s["path"] for s in d["sources"][1:]] or None,
            "notes": d["notes"] or None, "status": "published",
        })
        out_docs[-1] = {k: v for k, v in out_docs[-1].items() if v is not None}

    manifest = {
        "schemaVersion": 1,
        "generated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "universities": UNIVERSITIES,
        "courses": courses,
        "documents": out_docs,
    }
    preserved = os.path.join(PUBLIC, "data", "external.json")
    if os.path.exists(preserved):
        with open(preserved, encoding="utf-8") as f:
            manifest["externalResources"] = json.load(f)
    os.makedirs(os.path.join(PUBLIC, "data"), exist_ok=True)
    with open(os.path.join(PUBLIC, "data", "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1, sort_keys=False)
        f.write("\n")

    if a.apply:
        for src, dst in to_copy:
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            if os.path.exists(dst):
                raise SystemExit(f"refusing to overwrite {dst}")
            shutil.copy2(src, dst)

    def strip(x):
        return {k: v for k, v in x.items() if k in ("sources", "sha256", "uni", "meta", "reason", "notes", "size")}

    report = {
        "totalSourceFiles": len(records),
        "byOrigin": collections.Counter(r["origin"] for r in records),
        "uniqueByUniversity": collections.Counter(u for (u, _h) in groups),
        "exactDuplicateGroups": sum(1 for v in groups.values() if len(v) > 1),
        "duplicateFilesCollapsed": sum(len(v) - 1 for v in groups.values()),
        "crossUniversityIdenticalHashes": len(cross_uni_hashes),
        "sameNameDifferentContent": same_name_diff_content,
        "published": collections.Counter(d["universityId"] for d in out_docs),
        "reviewQueue": len(review), "outOfScope": len(out_of_scope), "metadataConflicts": len(conflicts),
        "filesCopied": len(to_copy) if a.apply else 0,
    }
    with open(os.path.join(a.report, "migration_report.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=1)
    with open(os.path.join(a.report, "review_queue.json"), "w", encoding="utf-8") as f:
        json.dump([strip(x) for x in review], f, indent=1, ensure_ascii=False)
    with open(os.path.join(a.report, "out_of_scope.json"), "w", encoding="utf-8") as f:
        json.dump([strip(x) for x in out_of_scope], f, indent=1, ensure_ascii=False)
    with open(os.path.join(a.report, "metadata_conflicts.json"), "w", encoding="utf-8") as f:
        json.dump(conflicts, f, indent=1, ensure_ascii=False)
    print(json.dumps(report, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
