# PYQ Portal

A static study-resource website for Graphic Era students: previous year question papers (PYQs), notes, lab manuals, syllabus and front pages. It is hosted on GitHub Pages and needs no server, database or student login.

**Live site:** https://aditya-xcity.github.io/pyq-portal/

## What is available

| Category | What you get |
|---|---|
| **PYQs** | Question papers for B.Tech CSE (and the common first-year papers), kept separate for **Graphic Era Hill University (GEHU)** and **Graphic Era (Deemed to be) University (GEU)**. |
| **Notes** | Section is in place; no notes have been added yet, so it shows an empty state. |
| **Lab manuals** | Links to lab manuals and term work for semesters 1 to 4 (hosted on Google Drive). |
| **Syllabus** | Links to semester-wise syllabus folders (Google Drive). Semesters 6 to 8 are marked as not available yet. |
| **Front pages** | Link to the shared Google Drive folder of introduction pages. |

## Features

- Entry page that links to the five categories; the PYQ explorer is a separate page.
- University selector (GEHU / GEU), semester chips, subject list with counts, exam-type, year and Chemistry/Physics group filters.
- Search by subject, course code (`TCS-509` or `TCS509`), year or month. All filters are stored in the URL, so any view can be shared.
- Grid and list layouts, breadcrumbs, document counts.
- Built-in PDF preview (the browser's native viewer, loaded only on the document page), download, open in new tab, fullscreen, copy link.
- Local bookmarks and recently viewed papers (stored in your browser only).
- Light, dark and system themes. The theme, university, semester and layout are remembered.
- Keyboard navigable, responsive from phone to desktop.

Papers are classified only from folder names and filenames. Where a detail (for example the semester) is not stated in the source, it is shown as "not specified" rather than guessed.

## Technology

React 18, TypeScript, Vite 5, Tailwind CSS 4, React Router (hash routing, so refreshes and direct links work on GitHub Pages), Lucide icons. Tests use Vitest and Playwright. The local admin tool is plain Node.js with no dependencies; some data tooling is Python 3 (standard library only).

## Repository layout

```
src/                  React application
public/
  data/manifest.json  The single canonical index (documents, courses, external links)
  BTech_CSE/          Original GEHU papers (paths kept so old links still work)
  resources/<uni>/…   Newer papers, organised by university, branch, semester, exam type, course code
  website/            Small redirect pages for old URLs
admin/                Local-only admin dashboard (never deployed)
tools/                Manifest validation, link check, ingestion and ZIP-import scripts
tests/                Unit, admin-security, ZIP-safety and browser tests
.github/workflows/    CI and GitHub Pages deployment
```

## Local development

Requires Node.js 20.11 or newer (Python 3 only for the data tools and ZIP tests).

```bash
npm ci
npm run dev        # http://localhost:5173/pyq-portal/
npm run build      # type-checks, then builds to dist/
npm run validate   # manifest, duplicate, link and size checks
npm test           # unit + admin security + ZIP safety tests
npx playwright install chromium   # once
npm run build && npm run test:e2e # browser tests at mobile, tablet and desktop sizes
```

## Admin dashboard (local only)

```bash
npm run admin
```

The server binds to `127.0.0.1` and prints a one-time token in the terminal; paste it into the page when asked. It is not part of the deployed site.

With it you can add PDFs or import a ZIP into a local inbox, preview a file beside its metadata form, save drafts, publish into `public/`, edit metadata, create or rename subjects, find duplicates, move documents to a recoverable trash, and preview, commit and push changes. Commits only stage `public/data/manifest.json` and the resource folders, and pushes are never forced.

## Contributing resources

1. Open an issue or pull request at https://github.com/Aditya-xcity/pyq-portal with the PDF(s) and, if you know them, the university, semester, subject/course code, exam type (mid/end) and year.
2. Maintainers add files through the admin dashboard, which validates metadata, rejects exact duplicates and updates `manifest.json`.
3. Only share papers you are allowed to share. Do not upload personal data.

Pull requests are checked by CI (type check, metadata validation, tests, build, link check, browser tests).

## Deployment

The workflow in `.github/workflows/ci-deploy.yml` verifies every push and pull request. On `main` it publishes `dist/` to GitHub Pages. In the repository settings, **Pages → Build and deployment → Source** must be set to **GitHub Actions**. The site is served under `/pyq-portal/` (see `base` in `vite.config.ts`). GitHub Pages has a 1 GB size limit; `npm run validate` fails the build if the public folder gets close to it.

## Maintainer

Aditya Bhardwaj, [@Aditya-xcity](https://github.com/Aditya-xcity).
This is not an official university website.
