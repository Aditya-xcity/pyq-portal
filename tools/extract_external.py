"""One-time extraction of the legacy external links (lab manuals, syllabus, front pages)
from the old static pages into public/data/external.json. Reads website/ (legacy source)."""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "website")
out = []
lab = [("labManuals/SEM1-2/sem12.html", [1, 2]), ("labManuals/SEM3/SEM3.html", [3]), ("labManuals/SEM4/SEM4.html", [4])]
for rel, sems in lab:
    t = open(os.path.join(src, rel), encoding="utf-8").read()
    seen = set()
    for m in re.finditer(r'name:\s*"([^"]+)"[^{}]*?link:\s*"([^"]+)"(?:[^{}]*?description:\s*"([^"]*)")?', t, re.S):
        name, link, desc = m.group(1).strip(), m.group(2).strip(), (m.group(3) or "").strip()
        if (name, link) in seen:
            continue
        seen.add((name, link))
        e = {"resourceType": "lab-manual", "title": name, "url": link, "semesters": sems, "status": "available"}
        if desc:
            e["description"] = desc
        out.append(e)
t = open(os.path.join(src, "syllabus.html"), encoding="utf-8").read()
for m in re.finditer(r"openLink\((null|'[^']+')\)\">\s*Semester (\d)", t):
    link = None if m.group(1) == "null" else m.group(1).strip("'")
    out.append({"resourceType": "syllabus", "title": f"Semester {m.group(2)} syllabus", "url": link,
                "semesters": [int(m.group(2))], "status": "available" if link else "unavailable"})
out.append({"resourceType": "front-page", "title": "Introduction / front pages",
            "url": "https://drive.google.com/drive/folders/1pVTpTB8PLrDP3BXFfdnHnxM2oOzNWXt1", "status": "available",
            "description": "Assignment and practical file introduction pages."})
for i, e in enumerate(out):
    e["id"] = f"ext-{e['resourceType']}-{i+1:02d}"
os.makedirs(os.path.join(ROOT, "public", "data"), exist_ok=True)
json.dump(out, open(os.path.join(ROOT, "public", "data", "external.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
print(len(out))
for e in out: print(e["id"], e["title"], e["url"] and e["url"][:60])
