# Kitaplık

A private, local-first library web app. Upload PDFs, see them on a real bookshelf,
read them and pick up where you left off — or write your own books in a calm,
book-like editor.

The interface copy is Turkish (`Kitaplık` means "library"), while the code and
this document are in English.

## A look inside

The screenshots use temporary demo data.

| The shelf | The writer |
| --- | --- |
| ![The library shelf](docs/screenshots/library.png) | ![Writing a book](docs/screenshots/writer.png) |
| **Reading a PDF** | **Reading a book you wrote** |
| ![PDF reader](docs/screenshots/reader-pdf.png) | ![Written book reader](docs/screenshots/reader-written.png) |

## What is in this first version

### The library shelf

- A visual wooden bookshelf, with covers generated from uploaded PDFs and
  designed covers for books you write yourself.
- Search by title or author (Turkish-aware, case/diacritic-insensitive) and
  filter between all books, PDFs and your own writing.
- Reading progress bars on covers and a "continue where you left off" resume
  point for every PDF.
- Delete a book with confirmation, including its files and reading progress.
- Empty, loading and error states, plus a responsive layout for phones,
  tablets and desktops.

### PDF uploads and reading

- Upload one or many PDFs with the **PDF Yükle** button or by dropping files
  anywhere on the library page (up to 20 files at a time, 200 MB per file).
- The server reads title, author and page count from the PDF and renders the
  first page as the cover when the optional Poppler tools are installed.
- If Poppler is missing, the browser generates the cover and page count instead,
  so the feature still works.
- The reader renders pages with PDF.js. It supports previous/next page, typing a
  page number, zoom, fit-to-width, fullscreen and reading progress that is saved
  automatically.
- Keyboard shortcuts in the PDF reader: `←` / `→` or `PageUp` / `PageDown` for
  pages, `+` / `-` for zoom, `0` to fit the width.

### Writing your own books

- Write books, diaries, stories or notes in a rich-text editor built on Tiptap.
- Formatting: font family, font size, text color, highlight color, bold, italic,
  underline, strikethrough, paragraph / heading / subheading, left / center /
  right alignment, bullet list, numbered list, blockquote, undo and redo.
- Pick from six cloth-bound cover themes; the cover preview updates as you type
  the title and author.
- Save with the **Rafa Koy / Kaydet** button or `Ctrl`/`Cmd` + `S`. After the
  first save the URL becomes `/write/<book-id>`, so you can return to it later.
- Clicking the in-app **Kitaplık** back link with unsaved changes opens a
  confirmation dialog, and closing or reloading the tab triggers the browser's
  unsaved-changes prompt. (Browser Back inside the app is not intercepted yet.)
- Your written books appear on the same shelf and have their own reading view
  with word count and reading time.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 7, React Router |
| Styling | Hand-written CSS with design tokens (no CSS framework) |
| PDF rendering | PDF.js (`pdfjs-dist`) |
| Writing editor | Tiptap 3 (ProseMirror) |
| Backend | Node.js, Express 5, Multer, TypeScript (run with `tsx`) |
| Data | A JSON index plus files on disk — no database or external service |
| Fonts | Self-hosted via Fontsource (Fraunces, Manrope, Lora, Caveat, JetBrains Mono) |

The client is a single-page app. The API and (in production) the built client
are served by the same Express process.

## Requirements

- **Node.js 20.19 or newer** (developed and tested on Node 24) and npm.
- Optional: [Poppler](https://poppler.freedesktop.org/) utilities `pdfinfo` and
  `pdftoppm`. On Debian/Ubuntu: `sudo apt install poppler-utils`. Without them
  the browser fallback is used for PDF covers and page counts; titles then come
  from the filename and authors stay empty.

Python is not used, so there is no virtual environment to manage.

## Getting started

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. Vite runs the web app and proxies `/api` to the
Express server on <http://localhost:3001>.

For a production-style run:

```bash
npm run build
npm start
```

Open <http://localhost:3001>. The API and the built frontend are served together.

Other scripts:

| Script | What it does |
| --- | --- |
| `npm run dev` | API with reload + Vite dev server |
| `npm run build` | Type-check both projects and build the frontend into `dist/` |
| `npm start` | Start the production server (expects `dist/` for the UI) |
| `npm run typecheck` | Type-check client and server without emitting files |

## Data and configuration

Everything you upload or write stays on this machine. The server stores:

```text
data/
├── library.json      # book metadata, written HTML, reading progress
├── pdfs/             # uploaded PDF files
└── covers/           # generated cover images
```

These files are created automatically on first start and are git-ignored. Back
up the whole `data/` folder to move your library to another machine.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | Port for the API/production server |
| `HOST` | `127.0.0.1` | Interface to bind. Set to `0.0.0.0` to expose on your LAN. |
| `KITAPLIK_DATA_DIR` | `<project>/data` | Where the library data lives |
| `KITAPLIK_API_TARGET` | `http://localhost:3001` | Where the Vite dev server proxies `/api` |

There is no login and no encryption at rest. The server binds to localhost by
default; only expose it to a network you trust, and keep the `data/` folder
private.

## How it works

- `POST /api/books/upload` receives PDFs, checks their `%PDF-` signature, reads
  metadata with `pdfinfo` when available, renders cover JPGs with `pdftoppm`,
  and records the books in `library.json`.
- The browser uploads a cover and page count as a fallback when the server could
  not; no Poppler is required for the app to function.
- Reading progress is saved with small `PATCH /api/books/:id` requests as you
  turn pages. Progress is stored as the current page; the percentage is derived
  from the page count.
- Written books are stored as sanitized HTML. The server strips scripts and
  unknown tags/styles with `sanitize-html`, and the reading view sanitizes the
  HTML again with DOMPurify before rendering.
- Cover art for written books is drawn in CSS from the title, author and one of
  six themes, so no image generation is needed.

### Project layout

```text
shared/            Types, cover themes and editor font list shared by both sides
server/
  index.ts         Express app, routes and validation
  store.ts         JSON-backed library store and public book serializers
  pdf-tools.ts     Optional Poppler wrapper (pdfinfo / pdftoppm)
  content.ts       Written-content sanitization and text cleanup
  paths.ts         Data and build paths
src/
  pages/           LibraryPage, ReaderPage, WriterPage, NotFoundPage
  components/      BookCover, BookItem, Shelf, PdfReader, EditorToolbar, ...
  lib/             API client, PDF.js helpers, formatting utilities
  hooks/           Toast provider, document title, popover dismissal
  styles.css       All application styles and responsive rules
```

### API sketch

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/books` | List books (metadata only) |
| `POST` | `/api/books/upload` | Upload one or more PDFs (`files` field) |
| `POST` | `/api/books` | Create a written book |
| `GET` | `/api/books/:id` | Book details, including written content |
| `PATCH` | `/api/books/:id` | Update title, author, cover theme, content, progress, page count |
| `DELETE` | `/api/books/:id` | Remove a book and its files |
| `GET` | `/api/books/:id/file` | Stream the PDF (supports range requests) |
| `GET` / `PUT` | `/api/books/:id/cover` | Read or replace a cover image |

## Current boundaries and ideas for the next round

- Single user, local-only design: no accounts, sharing, sync or cloud storage.
- PDFs with passwords are rejected with a clear message; there is no unlock
  prompt yet.
- PDF viewing is canvas-based, so text selection, search, annotations and
  copying are not supported yet.
- The PDF reader has no thumbnail sidebar or continuous-scroll mode yet.
- Writing uses a single continuous page — there is no chapter manager, page
  layout, export to PDF/EPUB or spell checker beyond the browser's.
- Saving is explicit (button or `Ctrl`/`Cmd`+`S`), with an unsaved-changes guard;
  there is no background autosave.
- No PDF metadata editing UI for uploaded books yet (title/author come from the
  PDF or filename).
