# Kitaplık

A private, local-first library web app. Group your reading into separate
libraries, upload PDFs, see them on a real bookshelf, read them in a page or
scroll view — or write your own books in a calm, book-like editor. Dress the
whole app in a theme that fits your mood.

The interface copy is Turkish (`Kitaplık` means "library"), while the code and
this document are in English.

## A look inside

The screenshots use temporary demo data.

| The shelf | The writer |
| --- | --- |
| ![The library shelf](docs/screenshots/library.png) | ![Writing a book on A4 pages](docs/screenshots/writer.png) |
| **Sakura theme** | **Rain theme** |
| ![Sakura theme](docs/screenshots/theme-sakura.png) | ![Rain theme](docs/screenshots/theme-rain.png) |
| **Catppuccin Mocha theme** | **Kış theme** |
| ![Catppuccin Mocha theme](docs/screenshots/theme-mocha.png) | ![Kış theme with falling snow](docs/screenshots/theme-winter.png) |
| **Yıldızlı Gece theme** | **Sonbahar theme** |
| ![Yıldızlı Gece theme with stars and a shooting star](docs/screenshots/theme-starry-night.png) | ![Sonbahar theme with falling autumn leaves](docs/screenshots/theme-autumn.png) |
| **Yaz theme** | **Choosing a theme** |
| ![Yaz theme with drifting dandelion seeds](docs/screenshots/theme-summer.png) | ![Theme picker with all eight themes](docs/screenshots/theme-picker.png) |
| **PDF – two-page spread** | **PDF – continuous scroll** |
| ![Two-page PDF spread](docs/screenshots/reader-pdf.png) | ![Continuous PDF scroll](docs/screenshots/reader-continuous.png) |
| **PDF – highlight or add a note** | **PDF – all notes and highlights** |
| ![Selecting PDF text with highlight colours and a note action](docs/screenshots/reader-annotation-toolbar.png) | ![Notes drawer listing highlights and notes for a PDF](docs/screenshots/reader-annotations.png) |

**PDF export from the writer**

![PDF export dialog; the native save picker opens after pressing Kaydet](docs/screenshots/writer-export.png)

**Reading a book you wrote**

![Written book reader](docs/screenshots/reader-written.png)

## What's inside

### Libraries and the shelf

- Create as many libraries as you like — for example a `technical` library next
  to the default **Genel** library. Libraries can be renamed, and empty libraries
  can be deleted from the active library's **⋯** menu. The default library can be
  renamed but not deleted.
- The selected library is kept in the URL (`/?library=…`) and remembered for the
  next visit. Its chip shows how many books it contains.
- PDF uploads and new written books go into the currently selected library.
  Existing books can be moved with **Taşı** in the book menu.
- A visual wooden bookshelf, with covers generated from uploaded PDFs and
  designed covers for books you write yourself.
- Search by title or author (Turkish-aware, case/diacritic-insensitive) and
  filter between all books, PDFs and your own writing, within the active
  library.
- Reading progress bars on covers and a "continue where you left off" resume
  point for every PDF.
- Delete a book with confirmation, including its files and reading progress.
- Empty, loading and error states, plus a responsive layout for phones, tablets
  and desktops. The header keeps short **Yükle / Yaz** buttons on small screens
  and collapses to icons on the narrowest phones.

### Themes

- Eight built-in themes, selectable from the **Tema** button in the library,
  reader and writer top bars. The choice updates the whole app immediately and
  is remembered in this browser:
  - **Klasik** — the original warm paper, forest green and brass palette; no
    background animation.
  - **Sakura** — a soft pink and plum palette with slow-falling sakura petals. Its
    tagline, *“Saniyede beş santimetre”*, is a small nod to *5 Centimeters per
    Second*.
  - **Yağmur** — a darker storm-blue palette with fine rain streaks behind the
    interface.
  - **Catppuccin Mocha** — the official [Catppuccin](https://catppuccin.com/palette/)
    Mocha flavor: base, mantle and surface layers with pastel mauve, pink,
    peach, yellow and teal accents. It has no background animation.
  - **Kış** — a pale icy-blue daytime palette with white snowflakes drifting
    slowly across the background.
  - **Yıldızlı Gece** — a deep midnight-navy palette with twinkling stars and
    occasional shooting stars crossing the sky.
  - **Sonbahar** — a warm ochre, cream and rust palette with rust, amber and
    maroon leaves tumbling down the page.
  - **Yaz** — a bright sky-blue palette with dandelion seeds drifting upward on
    the breeze.
- Themes with an effect expose an **Arka plan animasyonu** switch in the theme
  dialog. The preference is remembered separately from the theme. Effects are
  also turned off automatically when the system asks for reduced motion, and the
  switch is disabled in that case.
- Palettes, reader colours, surfaces, shadows and effect settings all live in
  `src/lib/themes.ts`. A new theme is one object in `APP_THEMES`; the picker,
  persistence and background layer pick it up automatically. See **How it
  works** below for the extension points.

### PDF uploads and reading

- Upload one or many PDFs with the **PDF Yükle** button or by dropping files
  anywhere on the library page (up to 20 files at a time, 200 MB per file). They
  are added to the active library.
- The server reads title, author and page count from the PDF and renders the
  first page as the cover when the optional Poppler tools are installed.
- If Poppler is missing, the browser generates the cover and page count instead,
  so the feature still works.
- Three PDF view modes, switchable from the reader's top bar and remembered
  between visits:
  - **Tek sayfa** – one page at a time with previous/next and a page number box.
  - **Kaydır** – continuous scroll: every page is laid out in one tall strip and
    pages are rendered as they approach the viewport, so long PDFs stay light.
  - **Çift sayfa** – a two-page spread with a book-like feel. Click the right half
    of the spread to move forward, the left half to go back. The first spread
    advances on any click; a lone final page turns back on any click.
- Text on a page is selectable and copyable in every mode, through PDF.js's
  invisible text layer over the rendered canvas. Dragging over text selects it
  and never turns a spread page; double-click selects a word, and a plain click
  still turns the page after a very short pause (which is what makes double-click
  word selection possible).
- Highlights and notes: select text inside a page and a floating toolbar offering
  four highlight colours plus **Not ekle** appears. A colour click saves a
  highlight immediately; **Not ekle** opens a small editor for note text and
  anchor colour. Notes get a small marker on the page. Highlight and note
  anchors are stored as page-relative rectangles, so they stay aligned when the
  zoom or view mode changes.
- The selection toolbar survives scrolling and touch-swiping: it follows the
  selected passage, pins to the top or bottom of the reader when the passage
  scrolls out of view, and clears when you click elsewhere, press `Escape`,
  pick an action, or leave the current page/view mode. On touch-first screens
  it sits below the selection so it does not collide with the browser's own
  selection menu above it.
- **Notlar** in the reader top bar (with a count badge) opens a drawer grouped by
  page. It lists every highlight and note with its selected-text excerpt and
  full note text; clicking an entry jumps to that page and briefly flashes the
  passage. Notes can be edited (text and colour) and any entry can be deleted
  from the drawer. Clicking a note marker on the page opens the drawer focused on
  that note.
- Zoom, fit-to-width, fullscreen and reading progress that is saved
  automatically in every mode.
- Keyboard shortcuts: `←` / `→` and `PageUp` / `PageDown` turn pages or spreads;
  in continuous mode the arrow keys, `PageUp` / `PageDown` and `Space` scroll the
  strip. `+` / `-` zoom, `0` fits the width, `Home` / `End` jump to the ends.

### Writing your own books

- Write books, diaries, stories or notes in a rich-text editor built on Tiptap.
- Formatting: font family, font size, text color, highlight color, bold, italic,
  underline, strikethrough, paragraph / heading / subheading, left / center /
  right alignment, bullet list, numbered list, blockquote, undo and redo.
- Automatic pagination in the editor: content flows onto discrete A4 or A5
  pages with page footers, instead of one long block. The **Sayfa boyutu**
  panel stores the chosen paper size with the book, and a floating page
  navigator shows the current and total pages and accepts a page number to jump
  directly. On windows narrower than the paper, pages scale down to fit the
  editor width for comfortable writing (the PDF export still uses true A4/A5).
- **PDF export** from the **PDF** button in the top bar. If there are unsaved
  edits the book is saved first; **Kaydet…** then opens the browser's native
  file save dialog so you can pick any folder and filename. In Chromium-based
  browsers this uses the File System Access API; in browsers without that API
  the PDF falls back to a normal browser download. Exported PDFs include a
  running title/author header and page numbers at the bottom, with the true
  A4/A5 page geometry. Export requires local Chromium/Chrome for rendering.
- Custom spacing controls in the settings panel beside the editor, each with a
  slider and an exact number input:
  - **Satır aralığı** (line height): any value from 0.8 to 3.0, default **1.2**.
  - **Paragraf aralığı**: any value from 0 to 2em, default **0.65em**.
  Drag the slider or type a number (comma or dot decimals both work) to see the
  change live. A reset button returns each value to its default. Both settings
  are saved per book and used in the reading view as well.
- Pick from six cloth-bound cover themes; the cover preview updates as you type
  the title and author.
- Save with the **Rafa Koy / Kaydet** button or `Ctrl`/`Cmd` + `S`. After the
  first save the URL becomes `/write/<book-id>`, so you can return to it later.
- Clicking the in-app **Kitaplık** back link with unsaved changes opens a
  confirmation dialog, and closing or reloading the tab triggers the browser's
  unsaved-changes prompt. (Browser Back inside the app is not intercepted yet.)
- Your written books appear on the active library's shelf and have their own
  reading view with word count and reading time.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 7, React Router |
| Styling | Hand-written CSS with design tokens (no CSS framework) |
| PDF rendering | PDF.js (`pdfjs-dist`) |
| Writing editor | Tiptap 3 (ProseMirror) |
| Themes | Local TS registry → CSS custom properties; CSS-animated petal, rain, snow, shooting-star, leaf and dandelion layers |
| Pagination | `tiptap-pagination-plus` |
| PDF export | Headless Chromium via `playwright-core` |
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

- For PDF export: a local Chromium or Google Chrome executable. `playwright-core`
  drives it headlessly and common system locations are detected automatically;
  if your browser lives elsewhere, set `KITAPLIK_CHROMIUM_PATH`. On
  Debian/Ubuntu: `sudo apt install chromium`.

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

PDF export opens the app's built print page through the API server. With
`npm run dev`, run `npm run build` once first, or set
`KITAPLIK_APP_URL=http://localhost:5173` while developing so the exporter uses
the Vite dev server.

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
├── library.json      # libraries + book metadata, written HTML, progress, spacing, page size, annotations
├── pdfs/             # uploaded PDF files
└── covers/           # generated cover images
```

These files are created automatically on first start and are git-ignored. Back
up the whole `data/` folder to move your library to another machine.

A `library.json` written by the first version (version 1) is migrated
automatically on startup: a default **Genel** library is created and all
existing books are placed in it, so nothing is lost. The data file is then
saved with the new structure.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | Port for the API/production server |
| `HOST` | `127.0.0.1` | Interface to bind. Set to `0.0.0.0` to expose on your LAN. |
| `KITAPLIK_DATA_DIR` | `<project>/data` | Where the library data lives |
| `KITAPLIK_API_TARGET` | `http://localhost:3001` | Where the Vite dev server proxies `/api` |
| `KITAPLIK_CHROMIUM_PATH` | auto-detected | Chromium/Chrome executable used for PDF export |
| `KITAPLIK_APP_URL` | API server URL | Base URL the headless exporter loads the print page from |

Appearance preferences are browser-local and stored in `localStorage` under
`kitaplik.theme` and `kitaplik.themeMotion`; they are not part of
`library.json`.

There is no login and no encryption at rest. The server binds to localhost by
default; only expose it to a network you trust, and keep the `data/` folder
private.

## How it works

- `POST /api/books/upload` receives PDFs plus a `libraryId` field, checks their
  `%PDF-` signature, reads metadata with `pdfinfo` when available, renders cover
  JPGs with `pdftoppm`, and records the books in `library.json`.
- The browser uploads a cover and page count as a fallback when the server could
  not; no Poppler is required for the app to function.
- Libraries are stored in the same JSON file. Names are compared
  case-insensitively (including Turkish `I` / `ı` variants), so `technical` and
  `TECHNICAL` cannot both exist.
- A library can only be deleted when it is empty and is not the default
  **Genel** library; books are moved between libraries with a normal book update.
- Reading progress is saved with small `PATCH /api/books/:id` requests as the
  current page changes. Progress is stored as the current page; the percentage
  is derived from the page count.
- Written books are stored as sanitized HTML. The server strips scripts and
  unknown tags/styles with `sanitize-html`, and the reading view sanitizes the
  HTML again with DOMPurify before rendering. Line spacing and paragraph spacing
  are stored as numbers on the book and applied in both the editor and the
  reading view.
- Each PDF page renders a PDF.js `TextLayer` above its canvas. This layer is
  invisible until text is selected, keeps copy/paste working in all three view
  modes, and is rebuilt with the page when the zoom changes. Pointer movement
  during a drag, or an active text selection, suppresses spread page turning.
- PDF annotations live on the book record in `library.json` and are managed
  through `POST /api/books/:id/annotations`,
  `PATCH /api/books/:id/annotations/:annotationId` and
  `DELETE /api/books/:id/annotations/:annotationId`. Each annotation stores its
  page, kind (`highlight` or `note`), colour, selected-text excerpt, normalized
  page rectangles, and (for notes) the note text. The original PDF file is never
  modified.
- Writing uses `tiptap-pagination-plus` to measure the ProseMirror content and
  paint page breaks, headers and footers around it. Pagination is decorative,
  so saved HTML never contains page-break markup. The chosen paper size
  (`A4`/`A5`) is stored on the book as `pageSize`; on narrow screens the
  pagination frame is scaled to the available width while the PDF always uses
  the real paper dimensions.
- PDF export is server-side: `POST /api/books/:id/export-pdf` launches headless
  Chromium through `playwright-core`, loads the internal `/print/:id` route,
  and prints it with the paper size and margins matching the writer frame,
  returning the PDF as bytes. A running title/author header and page numbers
  are added with Chromium's print header/footer templates. The browser then
  writes those bytes through the native save picker, or downloads them when the
  File System Access API is unavailable. The server never needs write access to
  the user's chosen folder.
- App themes are defined in `src/lib/themes.ts`. Each theme supplies the full set
  of CSS custom-property tokens (including reader and paper palettes), a
  `colorScheme`, and an optional effect. `ThemeProvider` applies those tokens to
  the root element, remembers the selection and exposes the current theme;
  `ThemeAtmosphere` renders the selected effect (`petals`, `rain`, `snow`,
  `shooting-stars`, `leaves` or `dandelions`) behind page surfaces. Adding a theme that reuses an existing
  effect needs only a new object in `APP_THEMES`; changing colours, density,
  speed, opacity or particle
  colours is all data. A new kind of effect needs a renderer in
  `ThemeAtmosphere` and a new `type` on `ThemeEffect` (the built-in renderers are
  `petals`, `rain`, `snow`, `shooting-stars`, `leaves` and `dandelions`). PDF pages, book covers and
  the exported print document keep their own white/paper colours regardless of
  the app theme.
- Cover art for written books is drawn in CSS from the title, author and one of
  six cover themes, so no image generation is needed.

### Project layout

```text
shared/            Types, spacing defaults/ranges, annotation colours, cover themes and editor fonts
server/
  index.ts         Express app, routes and validation
  store.ts         JSON-backed library store, v1 migration and serializers
  pdf-tools.ts     Optional Poppler wrapper (pdfinfo / pdftoppm)
  pdf-export.ts    Headless Chromium PDF export
  content.ts       Written-content sanitization and text cleanup
  paths.ts         Data and build paths
src/
  pages/           LibraryPage, ReaderPage, WriterPage, PrintPage, NotFoundPage
  components/      LibraryNav, PdfReader, NotesPanel, NoteEditorDialog, ExportDialog, ThemePicker, ThemeAtmosphere, Shelf, BookItem, EditorToolbar, dialogs, ...
  lib/             API client, PDF.js helpers, themes, reader prefs, route helpers, formatting
  hooks/           Toast provider, theme provider, document title, popover dismissal, writer pagination
  styles.css       All application styles and responsive rules
```

### API sketch

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/libraries` | List libraries (default library first) |
| `POST` | `/api/libraries` | Create a library (`name`) |
| `PATCH` | `/api/libraries/:id` | Rename a library (`name`) |
| `DELETE` | `/api/libraries/:id` | Delete an empty, non-default library |
| `GET` | `/api/books` | List books (metadata only, including `libraryId`) |
| `POST` | `/api/books/upload` | Upload one or more PDFs (`files` + optional `libraryId`) |
| `POST` | `/api/books` | Create a written book (`libraryId`, `lineHeight`, `pageSize`, …) |
| `GET` | `/api/books/:id` | Book details, including written content, spacing, page size and PDF annotations |
| `PATCH` | `/api/books/:id` | Update title, author, cover theme, library, content, line/paragraph spacing, page size, progress, page count |
| `DELETE` | `/api/books/:id` | Remove a book and its files |
| `GET` | `/api/books/:id/file` | Stream the PDF (supports range requests) |
| `GET` / `PUT` | `/api/books/:id/cover` | Read or replace a cover image |
| `POST` | `/api/books/:id/annotations` | Create a PDF highlight or note |
| `PATCH` | `/api/books/:id/annotations/:annotationId` | Edit a note's text and/or colour |
| `DELETE` | `/api/books/:id/annotations/:annotationId` | Remove a highlight or note |
| `POST` | `/api/books/:id/export-pdf` | Render a written book and return the PDF bytes |

## Current boundaries and ideas for the next round

- Single user, local-only design: no accounts, sharing, sync or cloud storage.
- Libraries cannot be deleted while they contain books; move the books first.
  The default **Genel** library can be renamed but not deleted.
- PDFs with passwords are rejected with a clear message; there is no unlock
  prompt yet.
- PDF text can be selected and copied, and the reader supports highlights and
  notes. These are app-level annotations stored in `library.json`; the PDF file
  itself is not modified. Highlights and notes can be created from a selection
  within a single page (a selection spanning pages does not produce an
  annotation). In-document full-text search, bookmarks, PDF export of annotations
  and import of existing PDF annotations are not supported yet.
- The PDF reader has no thumbnail sidebar; continuous mode lays out all pages but
  renders them lazily as they approach the viewport.
- Writing uses automatic pagination, but page breaks are not manual yet, and
  there is no chapter manager, table of contents, EPUB export, or spell checker
  beyond the browser's. Both line spacing and paragraph spacing are whole-book
  settings rather than per-paragraph formats. On-screen pages are fit to the
  editor width when the window is narrower than the paper, so their page count
  can differ from the exported PDF in that case; the PDF always uses the true
  A4/A5 sheet.
- PDF export creates body pages with a running title/author header and page
  numbers; it does not yet render a separate cover or title page. Export needs
  Chromium/Chrome installed locally. Choosing a custom folder in the save UI
  requires a browser with the File System Access API (Chromium-based); other
  browsers fall back to a normal download. There is no background export queue.
- Saving is explicit (button or `Ctrl`/`Cmd`+`S`), with an unsaved-changes guard;
  there is no background autosave.
- No PDF metadata editing UI for uploaded books yet (title/author come from the
  PDF or filename).
- Theme choice is a local browser preference rather than part of a synced
  profile; creating a brand-new custom theme still means editing
  `src/lib/themes.ts` (the built-in themes are code, not user data).
