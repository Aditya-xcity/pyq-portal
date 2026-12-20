"""Compute SHA-256 inventory for a directory tree: hash_inventory.py <root> <out.json>"""
import hashlib, json, os, sys
def sha(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for c in iter(lambda: f.read(1 << 20), b''):
            h.update(c)
    return h.hexdigest()
root, out = sys.argv[1], sys.argv[2]
inv = []
for d, _, fs in os.walk(root):
    for f in fs:
        p = os.path.join(d, f)
        inv.append({"rel": os.path.relpath(p, root).replace("\\", "/"), "size": os.path.getsize(p), "sha256": sha(p)})
inv.sort(key=lambda x: x["rel"])
json.dump(inv, open(out, "w"), indent=1)
print(len(inv))
