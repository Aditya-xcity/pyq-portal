"""Path/filename based classification of question papers.

Only information that is explicitly present in directory names or filenames is
used. Nothing is inferred with OCR or AI. Every classifier returns a dict with
explicit ``None`` for unknown fields and a list of ``notes`` describing
conflicts or weak evidence.
"""
from __future__ import annotations

import re

MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}
MONTH_RE = re.compile(
    r"(?<![A-Za-z])(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?![a-z])", re.I
)
CODE_RE = re.compile(r"(?<![A-Za-z])([A-Za-z]{2,4})[ -]?(\d{3})([A-Za-z])?(?!\d)")
CODE_STOP = {"END", "MID", "SEM", "SET", "QP", "PDF", "OCT", "NOV", "DEC", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP"}
SEM_RE = re.compile(r"(?<!\d)([1-8])\s*(?:st|nd|rd|th|h)?\s*(?:sem(?:ester)?)\b", re.I)
YEAR_RE = re.compile(r"(?<!\d)(20[12]\d)(?!\d)")

SUBJECT_FIXES = {
    "carrerskills": "Career Skills",
    "indian consitutionn": "Indian Constitution",
    "ai stats": "AI Stats",
    "daa": "Design and Analysis of Algorithms",
    "ds": "Data Structures",
    "chemistry": "Chemistry",
    "maths": "Mathematics",
    "python": "Python",
    "electrical": "Electrical",
    "electronics": "Electronics",
    "physics": "Physics",
    "java": "Java",
    "automata": "Automata",
    "android": "Android",
    "microprocessor": "Microprocessor",
    "computer network": "Computer Networks",
    "deeplearning fundamentals": "Deep Learning Fundamentals",
    "database managment system": "Database Management System",
    "security audit and complisnce-i": "Security Audit and Compliance-I",
    "cloud-based application development & managemenet": "Cloud-Based Application Development & Management",
}


def norm_code(text: str) -> str | None:
    for m in CODE_RE.finditer(text):
        prefix = m.group(1).upper()
        if prefix in CODE_STOP:
            continue
        return f"{prefix}-{m.group(2)}{(m.group(3) or '').upper()}"
    return None


def _sems_in(t: str) -> set[int]:
    found = set()
    for m in re.finditer(r"(?<!\d)([1-8])\s*(?:st|nd|rd|th|h)\.?[\s\w.&-]{0,12}?sem", t, re.I):
        found.add(int(m.group(1)))
    for m in re.finditer(r"(?<![A-Za-z])sem\s?([1-8])(?!\d)", t, re.I):
        found.add(int(m.group(1)))
    return found


def find_semester(*texts: str) -> tuple[int | None, bool]:
    """Most specific text (last argument is shallowest, first is deepest) with exactly one semester wins."""
    ambiguous = False
    for t in texts:
        found = _sems_in(t)
        if len(found) == 1:
            return next(iter(found)), False
        if len(found) > 1:
            ambiguous = True
    return None, ambiguous


def find_exam_type(filename: str, dirs: list[str]) -> tuple[str | None, list[str]]:
    notes: list[str] = []
    fn = re.sub(r"\.pdf$", "", filename, flags=re.I)
    f_mid = re.search(r"(?<![A-Za-z])mid(?:[ _-]?(?:sem|term))?(?![a-z])", fn, re.I)
    f_end = re.search(r"(?<![A-Za-z])end(?:[ _-]?(?:sem|term))?(?![a-z])", fn, re.I)
    ftype = None
    if f_mid and not f_end:
        ftype = "mid"
    elif f_end and not f_mid:
        ftype = "end"
    dtypes = set()
    for d in dirs:
        has_mid = re.search(r"(?<![A-Za-z])mid(?![a-z])", d, re.I) is not None
        has_end = re.search(r"(?<![A-Za-z])end(?![a-z])", d, re.I) is not None
        if has_mid and not has_end:
            dtypes.add("mid")
        elif has_end and not has_mid:
            dtypes.add("end")
    dtype = next(iter(dtypes)) if len(dtypes) == 1 else None
    if ftype and dtype and ftype != dtype:
        notes.append(f"filename says {ftype} but folder says {dtype}; filename used")
    return ftype or dtype, notes


def find_year(filename: str, dirs: list[str]) -> int | None:
    ys = set(YEAR_RE.findall(filename))
    if len(ys) == 1:
        return int(next(iter(ys)))
    for d in reversed(dirs):
        if re.search(r"20\d\d\s*-\s*\d\d", d):
            return None  # academic-year range: ambiguous
        ys = set(YEAR_RE.findall(d))
        if len(ys) == 1:
            return int(next(iter(ys)))
    return None


def find_month(filename: str, dirs: list[str]) -> int | None:
    found = {MONTHS[m.group(1).lower()] for m in MONTH_RE.finditer(" ".join([filename] + dirs))}
    return next(iter(found)) if len(found) == 1 else None


def find_set(filename: str) -> str | None:
    m = re.search(r"(?<![A-Za-z])set[ _-]?([A-Da-d])(?![A-Za-z])", filename)
    return m.group(1).upper() if m else None


def clean_subject(raw: str | None) -> str | None:
    if not raw:
        return None
    s = re.sub(r"\s+", " ", raw).strip(" -_,.")
    if not s:
        return None
    fixed = SUBJECT_FIXES.get(s.lower())
    if fixed:
        return fixed
    if s.isupper() and len(s) > 5:
        small = {"and", "of", "for", "in", "to", "the", "ai", "ml", "iot", "it", "ii", "iii", "i"}
        words = [w.lower() if w.lower() in small and w.lower() not in ("ai", "ml", "iot", "it", "ii", "iii", "i") else w.title() for w in s.split(" ")]
        return " ".join(w.upper() if w.lower() in ("ai", "ml", "iot", "ii", "iii") else w for w in words)
    return s[:1].upper() + s[1:] if s.islower() else s


def subject_from_filename(filename: str, code: str | None) -> str | None:
    """Subject only when the filename has a readable name besides code/exam tokens."""
    s = re.sub(r"\.pdf$", "", filename, flags=re.I)
    s = CODE_RE.sub(" ", s) if code else s
    s = re.sub(r"(?<![A-Za-z])(mid|end)[ _-]?(sem|term)?(?![a-z])", " ", s, flags=re.I)
    s = re.sub(r"(?<!\d)20\d\d(?!\d)", " ", s)
    s = MONTH_RE.sub(" ", s)
    s = re.sub(r"(?<![A-Za-z])(term|even|odd|sem|set[a-d]?|back|testcase|aditya)(?![a-z])", " ", s, flags=re.I)
    s = re.sub(r"^b\.?\s?tech(?![a-z])", " ", s, flags=re.I)
    s = re.sub(r"[_,]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" -")
    s = re.sub(r"^(cse\s+spl|cse)\s+", "", s, flags=re.I).strip(" -")
    if re.search(r"[()\d.]", s) or re.search(r"late admission|paper|termoct", s, re.I):
        return None
    if len(re.findall(r"[A-Za-z]{3,}", s)) < 1 or len(s) < 4 or re.match(r"^[A-Za-z]{2,5}\s?-", s):
        return None
    return clean_subject(s)


# ----------------------------------------------------------------- GEHU
BRANCH_TOKENS = [
    ("CSE", re.compile(r"(?<![A-Za-z])(cse|cs)(?![A-Za-z])", re.I)),
    ("ECE", re.compile(r"(?<![A-Za-z])(ece|ec)(?![A-Za-z])", re.I)),
    ("CE", re.compile(r"(?<![A-Za-z])ce(?![A-Za-z])|civil", re.I)),
    ("ME", re.compile(r"(?<![A-Za-z])me(?![A-Za-z])", re.I)),
    ("EE", re.compile(r"(?<![A-Za-z])ee(?![A-Za-z])|electrical engg", re.I)),
]


def find_branch(texts: list[str]) -> str | None:
    found = []
    for t in texts:
        for name, rx in BRANCH_TOKENS:
            if rx.search(t) and name not in found:
                found.append(name)
    return found[0] if len(found) == 1 else None


def classify_gehu(rel: str) -> dict:
    """rel is relative to the 'QP_GEHU(Btl)' directory."""
    parts = rel.split("/")
    filename, dirs = parts[-1], parts[:-1]
    notes: list[str] = []
    joined = " / ".join(dirs)
    degree = None
    for d in dirs:
        if re.search(r"b\.?\s?tech|btech", d, re.I) and not re.search(r"m\.?\s?tech|mtech", d, re.I):
            degree = "B.Tech"
            break
    top_degree_dir = dirs[2] if len(dirs) > 2 else ""
    if degree is None and re.search(r"b\.?\s?tech|btech", filename, re.I):
        degree = "B.Tech"
    branch_texts = [d for d in dirs[2:]]
    branch = find_branch(branch_texts)
    # first-year / common material
    first_year = any(re.search(r"1st\s*(odd\s*)?sem|first sem|2nd (end )?sem|common|2nd mid|2nd end", d, re.I) for d in dirs[2:])
    code = norm_code(filename)
    sem, sem_ambig = find_semester(filename, *reversed(dirs[2:]))
    if re.search(r"first semester", joined, re.I):
        sem, sem_ambig = 1, False
    if sem_ambig:
        notes.append("multiple semesters in path")
    if branch is None and first_year and sem in (1, 2):
        branch = "Common"
    if branch is None and code and code.startswith("TCS"):
        branch = "CSE"
        notes.append("branch from TCS course-code prefix")
    etype, n = find_exam_type(filename, dirs[1:])
    notes += n
    return {
        "degree": degree,
        "branch": branch,
        "semester": sem,
        "courseCode": code,
        "examType": etype,
        "examYear": find_year(filename, dirs),
        "examMonth": find_month(filename, dirs),
        "examSet": find_set(filename),
        "subject": subject_from_filename(filename, code),
        "notes": notes,
    }


# ------------------------------------------------------------------ GEU
GEU_BRANCH = [
    ("CSE", r"(?<![A-Za-z])cse(?![A-Za-z])"),
    ("ECE", r"(?<![A-Za-z])ece(?![A-Za-z])"),
    ("CE", r"(?<![A-Za-z])ce(?![A-Za-z])|civil"),
    ("ME", r"(?<![A-Za-z])(me|ame)(?![A-Za-z])|mechanical"),
    ("EE", r"(?<![A-Za-z])ee(?![A-Za-z])|electrical"),
    ("PE", r"(?<![A-Za-z])pe(?![A-Za-z])|petroleum"),
    ("BT", r"biotech|(?<![A-Za-z])bt(?![A-Za-z])"),
    ("AE", r"aerospace"),
]


def classify_geu(rel: str) -> dict:
    """rel is relative to the extracted archive root, e.g. 'B.Tech 3rd Sem/mid/2022/CSE 2022 MID/x.pdf'."""
    parts = rel.split("/")
    filename, dirs = parts[-1], parts[:-1]
    notes: list[str] = []
    code = norm_code(filename)
    sem, _ = find_semester(*reversed(dirs))
    branch = None
    fn_head = re.sub(r"^b\.?\s?tech\s*", "", re.sub(r"\.pdf$", "", filename, flags=re.I), flags=re.I)
    cands = []
    for name, rx in GEU_BRANCH:
        if re.search(rx, fn_head.split(code.replace("-", "") if code else "\x00")[0] if code else fn_head, re.I):
            cands.append(name)
    if len(cands) == 1:
        branch = cands[0]
    elif len(cands) > 1:
        notes.append("multiple branch tokens in filename: " + ",".join(cands))
    if branch is None:
        dcands = [n for n, rx in GEU_BRANCH if any(re.search(rx, d, re.I) for d in dirs[2:])]
        if len(dcands) == 1:
            branch = dcands[0]
    if branch is None and code and code.startswith("TCS"):
        branch = "CSE"
        notes.append("branch from TCS course-code prefix")
    etype, n = find_exam_type(filename, dirs)
    notes += n
    return {
        "degree": "B.Tech",
        "branch": branch,
        "semester": sem,
        "courseCode": code,
        "examType": etype,
        "examYear": find_year(filename, dirs),
        "examMonth": find_month(filename, dirs),
        "examSet": find_set(filename),
        "subject": subject_from_filename(re.sub(r"^b\.?\s?tech\s*", "", filename, flags=re.I), code),
        "notes": notes,
    }


# ------------------------------------------------------ existing BTech_CSE
def classify_existing(rel: str) -> dict:
    """rel like 'Year_2/Sem4/End/Daa/file.pdf' (GEHU, CSE)."""
    parts = rel.split("/")
    filename, dirs = parts[-1], parts[:-1]
    notes: list[str] = []
    year_dir = dirs[0]
    sem_dir = dirs[1]
    sem = int(re.search(r"Sem(\d)", sem_dir).group(1))
    group = None
    g = re.search(r"\((Chemistry|Physics) Group\)", sem_dir)
    if g:
        group = g.group(1)
    folder_type = None
    rest = dirs[2:]
    if rest and rest[0].lower() in ("mid", "end"):
        folder_type = rest[0].lower()
        rest = rest[1:]
    # subject = first remaining folder
    subj_raw = rest[0] if rest else None
    code = norm_code(filename)
    ftype, n = find_exam_type(filename, [])
    notes += n
    etype = ftype or folder_type
    if ftype and folder_type and ftype != folder_type:
        notes.append(f"filename says {ftype} but folder says {folder_type}; filename used")
    if etype is None and not folder_type:
        # Sem2 folder layout has no mid/end folder
        etype = None
    subj_code = norm_code(subj_raw) if subj_raw else None
    if code is None:
        code = subj_code
    subj = None
    if subj_raw:
        stripped = CODE_RE.sub(" ", subj_raw) if subj_code else subj_raw
        subj = clean_subject(re.sub(r"\s+", " ", stripped).strip(" -"))
        if subj and subj.lower() in ("end", "mid"):
            subj = None
    return {
        "degree": "B.Tech",
        "branch": "CSE",
        "semester": sem,
        "group": group,
        "courseCode": code,
        "examType": etype,
        "examYear": find_year(filename, []),
        "examMonth": find_month(filename, []),
        "examSet": find_set(filename),
        "subject": subj,
        "notes": notes,
    }
