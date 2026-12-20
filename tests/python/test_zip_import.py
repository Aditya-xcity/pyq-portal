"""ZIP import safety tests. Run: python -m unittest discover -s tests/python"""
import json
import os
import stat
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCRIPT = os.path.join(ROOT, "tools", "zip_import.py")
PDF = b"%PDF-1.4\n%fake\n"


class ZipImportTest(unittest.TestCase):
    def run_import(self, build):
        with tempfile.TemporaryDirectory() as tmp:
            z = os.path.join(tmp, "in.zip")
            with zipfile.ZipFile(z, "w") as zf:
                build(zf)
            out = os.path.join(tmp, "out")
            r = subprocess.run([sys.executable, "-I", SCRIPT, z, out], capture_output=True, text=True, check=True)
            files = [os.path.relpath(os.path.join(d, f), out).replace("\\", "/") for d, _, fs in os.walk(out) for f in fs]
            escaped = [n for n in os.listdir(tmp) if n not in ("in.zip", "out")]
            return json.loads(r.stdout), sorted(files), escaped

    def test_extracts_normal_pdfs(self):
        s, files, _ = self.run_import(lambda zf: zf.writestr("a/b.pdf", PDF))
        self.assertEqual(s["extracted"], 1)
        self.assertEqual(files, ["a/b.pdf"])

    def test_rejects_traversal_and_absolute_paths(self):
        def build(zf):
            zf.writestr("../evil.pdf", PDF)
            zf.writestr("a/../../evil2.pdf", PDF)
            zf.writestr("/abs.pdf", PDF)
            zf.writestr("C:/drive.pdf", PDF)
        s, files, escaped = self.run_import(build)
        self.assertEqual(s["extracted"], 0)
        self.assertEqual(files, [])
        self.assertEqual(escaped, [])
        self.assertEqual(len(s["skipped"]), 4)

    def test_rejects_symlinks(self):
        def build(zf):
            info = zipfile.ZipInfo("link.pdf")
            info.external_attr = (stat.S_IFLNK | 0o777) << 16
            zf.writestr(info, "/etc/passwd")
        s, files, _ = self.run_import(build)
        self.assertEqual((s["extracted"], files), (0, []))

    def test_rejects_non_pdf_and_fake_pdf(self):
        def build(zf):
            zf.writestr("x.exe", b"MZ")
            zf.writestr("nested.zip", b"PK")
            zf.writestr("fake.pdf", b"MZ not really a pdf")
        s, files, _ = self.run_import(build)
        self.assertEqual((s["extracted"], files), (0, []))
        self.assertEqual({k["reason"] for k in s["skipped"]}, {"not a pdf", "content is not a PDF"})

    def test_never_overwrites_duplicate_members(self):
        def build(zf):
            zf.writestr("d.pdf", PDF + b"first")
            zf.writestr("d.pdf", PDF + b"second")
        s, files, _ = self.run_import(build)
        self.assertEqual(s["extracted"], 1)
        self.assertEqual(s["skipped"][0]["reason"], "would overwrite")


if __name__ == "__main__":
    unittest.main()
