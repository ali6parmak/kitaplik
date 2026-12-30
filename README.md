# Kitaplık

**English** | [Türkçe](README.tr.md)

[![Latest release](https://img.shields.io/github/v/release/ali6parmak/kitaplik?label=release)](https://github.com/ali6parmak/kitaplik/releases/latest)
[![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-4c6ef5)](#desktop-application)
[![Local-first](https://img.shields.io/badge/privacy-local--first%2C%20offline-2f9e44)](#data-and-configuration)

**Kitaplık** is a private, local-first personal library manager and e-book reader for Windows, macOS and Linux — and in the browser. Group your reading into separate libraries, bring in **PDF, EPUB, CBZ comic, Markdown and TXT** files, see them on a real bookshelf, read them in a calm page or scroll view, highlight and annotate them, or write your own books in a book-like editor and export them as PDF. Dress the whole app in one of twelve themes that fits your mood.

[**Download the latest release**](https://github.com/ali6parmak/kitaplik/releases/latest) · [Screenshots](#a-look-inside) · [Features](#whats-inside) · [Requirements](#requirements) · [Getting started](#getting-started) · [Updates and releases](#updates-and-releases) · [How it works](#how-it-works) · [Türkçe](README.tr.md)

**Highlights**

- **One local library** for PDFs, EPUBs, CBZ comics, Markdown and TXT files, plus books you write yourself.
- **Local-first and private** — no accounts, no cloud sync; library data stays in your OS application-data folder (browser mode is self-hosted).
- **Calm reading** with single-page, continuous and two-page views, theme-aware PDF appearance, twelve themes, highlights, notes, bookmarks and full-text search.
- **Clickable PDF links** — external links open in your system browser, internal destinations jump to their page; links in the PDF are never modified.
- **Tracked words** — pin a character name or recurring term to a colour and every whole-word match is highlighted across PDF, EPUB, Markdown, TXT and written books.
- **Writing studio** with a book-like paginated editor, Bionic reading and A4/A5 PDF export.
- **Native desktop shells** — Tauri v2 on Windows/macOS and a small Chromium launcher on Linux; no Electron or bundled Node runtime in the desktop app.

The interface is available in Turkish and English, while the code and primary documentation are in English. A [Turkish README](README.tr.md) is also available.

It runs in two modes:

- **Desktop** — for Windows and macOS it is a Tauri v2 window using the system
  WebView (WebView2 / WKWebView). For Linux it is a small Rust launcher that
  starts a localhost storage bridge and opens the UI in the system Chromium as
  a chromeless app window, because WebKitGTK is not smooth on some NVIDIA +
  Wayland setups. Chromium is not bundled. Both desktop paths use the same
  Node-free TypeScript application core; there is no Electron or Node runtime
  in the installed app. Data is stored in the OS application-data directory.
- **Browser mode** — the original Node/Express server plus the Vite build. It
  remains useful for development, the browser end-to-end suite and self-hosting
  on a local network.

Android is the planned third target. The shared core and the Tauri configuration
are prepared for it, but no Android package is available yet.

## A look inside

The screenshots use temporary demo data.

| The shelf | The writer |
| --- | --- |
| ![The library shelf](docs/screenshots/library.png) | ![Writing a book on A4 pages](docs/screenshots/writer.png) |
| **English interface** | **Language selector** |
| ![The library in English](docs/screenshots/library-en.png) | ![Theme dialog with the language selector](docs/screenshots/theme-en.png) |
| **Library grid view** | **Library list view** |
| ![Clean cover grid without the wooden shelf](docs/screenshots/library-grid.png) | ![Compact list of books with cover thumbnails, titles, authors and progress](docs/screenshots/library-list.png) |
| **Sakura theme** | **Rain theme** |
| ![Sakura theme with one large sakura tree on a grassy hill](docs/screenshots/theme-sakura.png) | ![Rain theme](docs/screenshots/theme-rain.png) |
| **Catppuccin Mocha theme** | **Kış theme** |
| ![Catppuccin Mocha theme](docs/screenshots/theme-mocha.png) | ![Kış theme with snow-laden pines and snowdrifts](docs/screenshots/theme-winter.png) |
| **Yıldızlı Gece theme** | **Sonbahar theme** |
| ![Yıldızlı Gece theme with stars and a shooting star](docs/screenshots/theme-starry-night.png) | ![Sonbahar theme with autumn trees around a footpath](docs/screenshots/theme-autumn.png) |
| **Yaz theme** | **Günbatımı theme** |
| ![Yaz theme with a sun and dandelion field](docs/screenshots/theme-summer.png) | ![Günbatımı theme with setting sun, sea and mountains](docs/screenshots/theme-sunset.png) |
| **Bahar theme** | **Başka Bir Gökyüzünün Altında** |
| ![Bahar theme with green hills, trees and flowers](docs/screenshots/theme-spring.png) | ![Snowy night grove with a bright full moon, sakura tree and child](docs/screenshots/theme-other-sky.png) |
| **Başka Bir Gökyüzünün Altında 2** | **Choosing a theme** |
| ![Snowy night grove with child, girl and blue bird](docs/screenshots/theme-other-sky-2.png) | ![Theme picker with all twelve themes](docs/screenshots/theme-picker.png) |
| **PDF – two-page spread** | **PDF – continuous scroll** |
| ![Two-page PDF spread](docs/screenshots/reader-pdf.png) | ![Continuous PDF scroll](docs/screenshots/reader-continuous.png) |
| **PDF – highlight or add a note** | **PDF – all notes and highlights** |
| ![Selecting PDF text with highlight colours and a note action](docs/screenshots/reader-annotation-toolbar.png) | ![Notes drawer listing highlights and notes for a PDF](docs/screenshots/reader-annotations.png) |
| **PDF – theme-aware document appearance** | **PDF – appearance modes and strength** |
| ![PDF page rendered in the Rain theme's paper and ink colours](docs/screenshots/reader-pdf-theme.png) | ![Document appearance menu with Belge, Temaya uyumlu, Sepya and Gece modes plus theme strength control](docs/screenshots/reader-pdf-appearance.png) |
| **EPUB – chapters, illustration and typography** | **Markdown – highlights, notes and Markdown export** |
| ![EPUB reader showing a chapter with an illustration](docs/screenshots/reader-epub.png) | ![Markdown document with highlights and the notes drawer](docs/screenshots/reader-markdown.png) |
| **Markdown – shared appearance and typography** | **Editing a Markdown/TXT document** |
| ![Markdown appearance menu with paper modes and typography controls](docs/screenshots/reader-markdown-appearance.png) | ![Source editor for an imported Markdown document](docs/screenshots/document-editor.png) |
| **Global search** | **Note filters** |
| ![Global search dialog with book, note and text results](docs/screenshots/global-search.png) | ![Notes drawer with search, kind and colour filters](docs/screenshots/notes-filters.png) |
| **Bionic reading** | **Bionic reading option** |
| ![Markdown text with the opening letters of words bolded](docs/screenshots/bionic-reading.png) | ![Appearance menu with the Bionic reading switch, off by default](docs/screenshots/bionic-menu.png) |
| **Quote card** | **Quote card dialog** |
| ![Cream quote card with excerpt, book title and author](docs/screenshots/quote-card.png) | ![Quote card dialog with style picker, copy and PNG download controls](docs/screenshots/quote-card-dialog.png) |
| **Visual quote** | **Long quote card** |
| ![PDF page with a dimmed crop region and corner handles in the visual quote dialog](docs/screenshots/visual-quote.png) | ![Tall cream quote card for a long excerpt](docs/screenshots/quote-card-long.png) |
| **Selection actions** | **Blank note** |
| ![Text selection toolbar with highlight colours, Alıntı and Not ekle actions](docs/screenshots/selection-toolbar.png) | ![Note editor explaining that leaving the note empty saves a blank note marker](docs/screenshots/blank-note.png) |
| **Markdown – contents and bookmarks** | **CBZ – single page** |
| ![Markdown study drawer with headings and bookmark controls](docs/screenshots/reader-markdown-tools.png) | ![CBZ comic reader showing a single page](docs/screenshots/reader-cbz.png) |
| **CBZ – two-page spread** | |
| ![CBZ comic reader showing pages 1 and 2 side by side](docs/screenshots/reader-cbz-spread.png) | |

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
- File imports and new written books go into the currently selected library.
  Existing books can be moved with **Taşı** in the book menu.
- A visual wooden bookshelf, with covers taken from PDFs, EPUBs and CBZ comics
  — or generated in the browser for PDFs without Poppler — and designed covers
  for Markdown, TXT and books you write yourself.
- The toolbar's **Görünüm** menu switches between **Raf** (the wooden shelf,
  default), **Izgara** (a clean cover grid) and **Liste** (compact rows with
  cover thumbnails, format, progress, author and tags). **Kitap boyutu: Sık /
  Normal / Ferah** changes column count and cover/row size for every view. The
  choice is stored per browser under `kitaplik.libraryView`; search, filters,
  sorting, favorites, selection mode and bulk actions work in all three views.
- Search by title or author (Turkish-aware, case/diacritic-insensitive) and
  filter between **Tümü**, **Kitaplar** (PDF, EPUB and CBZ), **Belgeler**
  (Markdown and TXT), **Yazdıklarım** and **Favoriler**. A search can be
  switched between the active library and **Tüm kütüphaneler**, and tags are
  searchable too. Cross-library results show which library each book belongs
  to.
- **Ara** in the library top bar (or `Ctrl`/`Cmd` + `K`) opens global search across all
  libraries. One query searches book titles, authors and tags, every highlight
  and note, and book text. Text search covers EPUB, Markdown, TXT, your own
  written books and PDF page text extracted locally; results are grouped
  under **Tümü**, **Kitaplar**, **Notlar** and **Metin** tabs. Clicking a book
  opens it; clicking a note opens the reader focused on that annotation;
  clicking a text result jumps to the matching chapter position or PDF page.
- Sort the shelf by newest, title, author or reading progress. Books can be
  marked as favorites (star badge on the cover) and given up to 12 tags from
  the **⋯** menu (**Etiketler**); tags are searchable and suggested from tags
  already used in the library.
- **Seç** enters bulk-selection mode: click books (or **Görünenleri seç** to
  select the current results) and move or delete them together from the
  bottom action bar.
- Reading progress bars on covers (saved pages for PDF/CBZ, saved scroll
  position for EPUB/Markdown/TXT) and a "continue where you left off" resume
  point for every book.
- Delete a book with confirmation, including its source file, extracted
  document, assets/pages, cover, reading progress and annotations.
- Edit an imported book's title, author and cover from its **⋯** menu
  (**Bilgileri düzenle**). The new cover can be a JPEG, PNG or WebP image.
- Duplicate uploads are detected by file content: uploading a PDF, EPUB, CBZ,
  Markdown or TXT file whose bytes already exist anywhere in the library is
  skipped with a message naming the existing book.
- **Yedek** above the libraries downloads the whole library (index, original
  files, extracted documents and assets, CBZ pages and covers) as a single ZIP
  and can restore a previously downloaded ZIP. Before a restore replaces
  anything, a `pre-import-<timestamp>.zip` safety snapshot of the current
  library is written to `data/backups/`.
- Empty, loading and error states, plus a responsive layout for phones, tablets
  and desktops. On touch screens the title, author and reading progress stay
  visible over each cover instead of relying on hover. The header keeps short
  **Yükle / Yaz** buttons on small screens and collapses to icons on the
  narrowest phones.

### Themes

- Twelve built-in themes, selectable from the **Tema** button in the library,
  reader and writer top bars. The choice updates the whole app immediately and
  is remembered in this browser:
  - **Klasik** — the original warm paper, forest green and brass palette; no
    background animation.
  - **Sakura** — a soft pink and plum palette with slow-falling sakura petals
    and one large, spreading sakura tree on a small grassy hill at the right,
    reached by a pale winding footpath. Its tagline, *“Saniyede beş santimetre”*,
    is a small nod to *5 Centimeters per Second*.
  - **Yağmur** — a darker storm-blue palette with fine rain streaks behind the
    interface.
  - **Catppuccin Mocha** — the official [Catppuccin](https://catppuccin.com/palette/)
    Mocha flavor: base, mantle and surface layers with pastel mauve, pink,
    peach, yellow and teal accents. It has no background animation.
  - **Kış** — an icy-blue sky fading to snowy white at the horizon, with white
    snowflakes drifting down and soft snowdrifts settling along the bottom of
    the screen, backed by snow-laden pines.
  - **Yıldızlı Gece** — a deep midnight-navy palette with twinkling stars and
    occasional shooting stars crossing the sky.
  - **Sonbahar** — a warm ochre, cream and rust palette with autumn trees in
    red, amber and gold shedding leaves around a winding footpath.
  - **Yaz** — a warm, sunlit sky fading into soft aqua, with a low golden sun in
    the upper corner, a dandelion field silhouetted along the bottom and seeds
    drifting upward on the breeze.
  - **Günbatımı** — a dark dusk palette framing a landscape with a glowing sun
    sinking into the sea, mountain silhouettes on both sides, wave glints and a
    shimmering reflection on the water. The waves gently drift and bob, the
    sun's halo breathes and its reflection flickers on the sea; the **Arka plan
    animasyonu** switch pauses this movement while keeping the landscape
    visible.
  - **Bahar** — a fresh green palette with rolling grassy hills, a leafy tree, a
    blossoming tree, wild flowers along the bottom and a light drift of blossom
    petals.
  - **Başka Bir Gökyüzünün Altında** — a starry night sky with coloured stars
    that slowly brighten and dim, a large, bright grey-white full moon,
    snow-covered ground and a small hill on the right with a sakura tree; a
    child sits against the trunk looking up while occasional petals drift down.
  - **Başka Bir Gökyüzünün Altında 2** — the same snowy night grove without the
    moon, with more coloured stars, the child joined by a girl under the tree
    and a small blue bird perched on a branch.
- Themes with an effect expose an **Arka plan animasyonu** switch in the theme
  dialog. The preference is remembered separately from the theme. Effects are
  also turned off automatically when the system asks for reduced motion, and the
  switch is disabled in that case. Static scenery remains visible when motion is
  off; in the two night groves the switch pauses both the falling petals and the
  star twinkle while the stars, moon, tree and figures stay in place.
- Palettes, reader colours, surfaces, shadows and effect settings all live in
  `src/lib/themes.ts`. A new theme is one object in `APP_THEMES`; the picker,
  persistence and background layer pick it up automatically. See **How it
  works** below for the extension points.

### Interface language

- The interface is available in **Türkçe** (the default) and **English**. The
  language selector lives at the bottom of the theme/settings dialog, which is
  reachable from the library, reader, writer and document editor headers.
- The choice is stored in this browser under `kitaplik.language`, updates
  `<html lang>` and reloads the page so dates, numbers, dialogs, toolbars,
  notifications and generated labels switch together.
- Book titles, authors, notes, tags and document content are user data and are
  never translated. Theme colours, reader typography, annotations and PDF/CBZ
  rendering behave identically in both languages.
- All client UI strings are keyed by their Turkish source text in
  `src/lib/i18n-en.ts`. Server responses are translated when displayed through
  `errorMessage`/`translateRuntimeMessage`, including the common dynamic error
  templates. Developers can add a new UI string in Turkish and its English
  counterpart without creating separate message identifiers.

### Importing books and documents

- Use **Kitap Yükle** or drop files anywhere on the library page. As many files
  as you like can be imported at once into the active library; there are no
  fixed file-size, page-count or archive-entry caps. Supported types:

  | Format | Extensions | What Kitaplık reads |
  | --- | --- | --- |
  | PDF | `.pdf` | Title, author and page count via Poppler; first page as cover |
  | EPUB | `.epub` | OPF title/author, spine chapters, cover image and inline images; TOC from EPUB 3 nav or EPUB 2 NCX |
  | CBZ | `.cbz` | Image pages sorted naturally; first page becomes the cover |
  | Markdown | `.md`, `.markdown` | Frontmatter title/author, headings and nested TOC, sanitized HTML |
  | TXT | `.txt` | UTF-8/UTF-16 text converted to escaped paragraphs |

- Files are validated before they reach the library: PDFs need a `%PDF-`
  signature, EPUB and CBZ uploads must be readable ZIP archives, and CBZ
  archives must contain at least one supported image page. Unsupported or
  broken files in a mixed batch produce their own error while the rest of the
  batch continues. Uploads are streamed straight to disk and large local files
  are intentionally left uncapped.
- The **Kitap Yükle** picker and drop zone accept all five types; non-matching
  files are filtered out in the browser with a notice. The shared core and the
  server routes enforce the same extension checks and format validation.
- In desktop mode PDF metadata, page count, covers and searchable text come from
  PDF.js locally. Browser mode can optionally use Poppler (`pdfinfo` /
  `pdftoppm`); if Poppler is missing, the browser generates the cover and page
  count as a fallback, so PDF import still works; titles then come from the
  filename and authors stay empty.
- EPUB parsing is local to the shared core (and on the server in browser mode)
  and read-only: the archive is opened without
  arbitrary size caps, the package is resolved through
  `META-INF/container.xml` and the OPF, chapters are read in spine order and
  the document is reduced to sanitized HTML chapters. Scripts, event handlers,
  stylesheets, fonts, remote images and other active content are dropped;
  local images are extracted into per-book assets and rewritten to internal
  URLs, internal links jump to the target chapter/anchor, and external links
  open in a new tab. SVG image assets are sanitized and served with a sandboxing
  Content-Security-Policy. EPUB 3 navigation documents and EPUB 2 NCX files are
  both supported; a book without a TOC falls back to its chapter list.
  DRM-protected EPUBs (`META-INF/rights.xml`, or encrypted non-font resources in
  `META-INF/encryption.xml`) are rejected with a clear message.
- Markdown is rendered with `markdown-it` with raw HTML disabled, then sanitized
  again with `sanitize-html`. YAML-style frontmatter `title` and `author` are
  recognised; headings receive stable anchors and become a nested table of
  contents. Markdown images are shown as `[Görsel: alt]` placeholders instead
  of fetching files or remote URLs. External links get
  `target="_blank" rel="noopener noreferrer"`, same-document `#anchor` links
  jump inside the reader, and relative file links are displayed as plain text.
- TXT files are decoded as UTF-8 (with optional BOM) or UTF-16 with BOM, split on
  blank lines into paragraphs, and HTML-escaped so markup in the file is shown
  literally. The title comes from the filename; Markdown/TXT can be renamed and
  given an author from **Bilgileri düzenle**.
- CBZ archives are scanned for `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif` and
  `.avif` entries. Non-image files, hidden files and `__MACOSX/` entries are
  ignored; page names are sorted with numeric-aware, Turkish-aware collation so
  `2.jpg` comes before `10.jpg`. Pages are extracted to generated files (never
  under archive-supplied paths), the first page becomes the cover, and
  `pageCount` is recorded. Extraction streams each page to disk, so large
  archives are bounded only by available disk space.
- The original upload is kept for download, and every imported file is hashed
  with SHA-256. Uploading a file whose content hash already exists anywhere in
  the library is rejected with the existing book's title, regardless of the
  filename.
- Covers come from the PDF first page, the EPUB cover image or the first CBZ
  page. Markdown, TXT and imported books without a cover use the designed cover
  with a format label (`MD`, `TXT`, `EPUB`, …), and **Bilgileri düzenle** lets
  you upload a JPEG/PNG/WebP cover for any imported book.

### PDF reading

- Three PDF view modes, chosen from a single dropdown in the reader's top bar
  and remembered between visits:
  - **Tek sayfa** – one page at a time with previous/next and a page number box.
  - **Kaydır** – continuous scroll: every page is laid out in one tall strip and
    pages are rendered as they approach the viewport, so long PDFs stay light.
  - **Çift sayfa** – a two-page spread with a book-like feel. Clicking a page
    does not turn it; use the side arrows, page controls, page-number box or
    arrow keys to move between spreads.
- **Görünüm** (document appearance) in the reader top bar is an optional visual
  treatment for PDF pages; **Belge** is the default and shows the original white
  page. The same mode choice is shared with EPUB, Markdown and TXT readers,
  where it styles the paper and ink instead of repainting pixels. The other
  modes never change the page layout or the file:
  - **Temaya uyumlu** uses the active app theme's `--paper` and `--ink` colours,
    and updates automatically when you switch themes.
  - **Sepya** uses a warm parchment paper and dark brown ink.
  - **Gece** uses a deep charcoal paper and light type, even on a light app
    theme.
  - **Tema yoğunluğu** offers **Yumuşak / Dengeli / Tam**. On light palettes it
    softens how much tint is applied; on dark palettes it keeps paper darker
    than ink while reducing contrast instead of collapsing the page into
    unreadable middle grey.
- The appearance pass remaps neutral paper, ink and grayscale pixels while
  leaving saturated illustrations and covers untouched. Coloured text keeps its
  hue while its luminance follows the theme: transparent-page PDFs blend it
  through canvas alpha, and pages whose content paints an opaque white paper
  background map it through the theme tone curve, so links and coloured
  citations stay readable with clean antialiasing in dark themes. Pages
  dominated by colour (photo/illustration covers) keep their original palette,
  and strongly coloured regions protect light text printed over them, so white
  lettering on a coloured callout stays readable. Search, text selection,
  highlights, notes, page layout, zoom and fullscreen all keep working
  unchanged; the original PDF is never modified.
- Text on a page is selectable and copyable in every mode, through PDF.js's
  invisible text layer over the rendered canvas. Dragging over text selects it
  and double-click selects a word without changing pages or spreads.
- **Kelimeler** in the reader top bar opens the tracked-words panel. Add a
  character name or recurring term, choose one of the four highlight colours,
  and every whole-word match is painted throughout the book — in PDF pages,
  reflowable EPUB/Markdown/TXT documents and written books. Matching is
  Turkish-aware and case-insensitive, longer names win over overlapping shorter
  ones, and the selection toolbar's **Kelimeyi izle** action prefills the
  selected text. Terms are stored per book in `library.json` (outside the notes
  list) and travel with backups; the original files are never modified.
- PDF link annotations are clickable: `http`, `https`, `mailto` and `tel` links
  open in the system browser (Tauri's opener plugin on Windows/macOS, an
  `xdg-open` bridge in the Linux launcher, or a new tab in browser mode), while
  internal destinations jump to their target page. The link boxes are rendered
  as a transparent layer above the page; the PDF is never modified.
- Highlights and notes: select text inside a page and a floating toolbar offering
  four highlight colours, **Alıntı** and **Not ekle** appears. A colour click
  saves a highlight immediately without requiring note text; **Alıntı** opens a
  quote card for the selection without saving an annotation; **Not ekle** opens
  a small editor for note text and anchor colour. Leaving the note text empty
  saves a blank note marker. Notes get a small marker on the page. Highlight and
  note anchors are stored as page-relative rectangles, so they stay aligned
  when the zoom or view mode changes.
- The selection toolbar survives scrolling and touch-swiping: it follows the
  selected passage, pins to the top or bottom of the reader when the passage
  scrolls out of view, and clears when you click elsewhere, press `Escape`,
  pick an action, or leave the current page/view mode. On touch-first screens
  it sits below the selection so it does not collide with the browser's own
  selection menu above it.
- **Notlar** in the reader top bar (with a count badge) opens a drawer grouped by
  page. It lists every highlight and note with its selected-text excerpt and
  full note text; clicking an entry jumps to that page and briefly flashes the
  passage. Every entry — highlight or note — can be edited in place: change its
  colour, add note text to a highlight (it becomes a note and gets a page
  marker), or clear a note's text to turn it back into a plain highlight. Any
  entry can be deleted from the drawer. The download button exports every
  highlight and note for the book as a Markdown file. Clicking a note marker on
  the page opens the drawer focused on that note.
- The notes drawer has its own quick filters: free-text search across selected
  excerpts and note text, a **Tümü / Notlar / Vurgular** kind switch and
  per-highlight colour filters. They can be combined, show the filtered/total
  count, and clear back to the full list; edits and deletions immediately update
  the filtered view.
- Zoom, fit-to-width, fullscreen and reading progress that is saved
  automatically in every mode.
- The search button immediately left of **Tema** in the PDF reader top bar
  expands into an inline search field. Type a query and press `Enter`: a panel
  below shows scan progress and up to 80 results (at most 3 per page) with
  snippets; clicking a result jumps to that page and closes the search.
- **Araçlar** in the PDF reader top bar opens the study drawer with two tabs:
  - **İçindekiler** – the PDF's own outline tree (when it has one); click an
    entry to jump to its page.
  - **Yer imleri** – bookmark the current page and jump back to bookmarked
    pages later. Bookmarks are stored on the book record and survive reloads.
- Keyboard shortcuts: `←` / `→` and `PageUp` / `PageDown` turn pages or spreads;
  in continuous mode the arrow keys, `PageUp` / `PageDown` and `Space` scroll the
  strip. `+` / `-` zoom, `0` fits the width, `Home` / `End` jump to the ends.

### EPUB, Markdown and TXT reading

- EPUB, Markdown and TXT books share a reflowable reader: chapters flow into a
  single centered paper sheet with responsive images, block quotes, lists,
  links, tables and code blocks. EPUB stylesheets and fonts are intentionally
  dropped so every book stays consistent and safe to read.
- The shared **Görünüm** menu chooses the paper and ink independently of the
  app theme: **Belge** (the default) gives a plain white page with dark type,
  **Temaya uyumlu** follows the active theme's `--paper`/`--ink`, **Sepya**
  warms the page like parchment and **Gece** uses dark paper with light type.
  The same menu also personalises reading typography:
  - **Yazı tipi:** Serif (Lora), Sans (Manrope) or Editoryal (Fraunces).
  - **Yazı boyutu:** Küçük, Normal, Büyük or Çok büyük.
  - **Satır aralığı:** Sık, Normal or Geniş.
  - **Sayfa genişliği:** Dar (620 px), Normal (780 px) or Geniş (940 px).
  - **Bionic okuma:** off by default. It bolds the opening grapheme share of
    each prose word (about 45% of the word, kept with its combining marks) to
    make the eye follow the line more easily. Code blocks, preformatted text
    and already-bold runs are left alone. The text content is unchanged, so
    highlights, notes, search and copying keep working; enabling it never
    writes to the book file. PDF and CBZ do not offer this option.
  - **Varsayılana dön** resets all five typography choices. The theme mode and
    typography are working independently: changing the app theme only affects
    the page when **Temaya uyumlu** is selected, while typography always
    applies.
- **Araçlar** opens the study drawer with two tabs:
  - **İçindekiler** — EPUB 3 nav / EPUB 2 NCX entries (including nested
    sections, or the chapter list as a fallback), or Markdown headings with
    nested levels. Clicking an entry scrolls to that chapter and anchor.
  - **Yer imleri** — bookmark the current reading position; the stored label is
    the nearest heading above the reading line. Bookmarks list their heading
    and chapter number, can be jumped to, and can be removed. They are stored in
    `library.json` as chapter index, character offset and label.
- Text selection shows the same floating toolbar as PDFs: four colour swatches
  for highlights, **Alıntı** for a direct quote card without saving anything,
  and **Not ekle** for notes (which may also be saved with empty text as a blank
  note marker). Highlights and notes are stored as chapter index plus character
  offsets — not screen rectangles — so they stay attached when the window, font
  rendering or theme changes. They are painted with the CSS Custom Highlight
  API, including a temporary flash when jumping to an entry from **Notlar** or
  search results.
- **Notlar** groups highlights and notes by chapter (using chapter titles when
  available), supports jumping, editing every highlight/note (colour, note text,
  adding a note to a highlight or clearing a note back to a highlight), deleting
  entries, filtering by search text, kind and highlight colour, and downloading
  all annotations as Markdown.
- The header search button (**Belge içinde ara**) expands into an inline search
  field just like PDF search. It folds Turkish case and diacritics, scans the
  chapters' text, shows progress and snippets with up to 3 matches per chapter
  and at most 80 results, and jumps to the matching location (with a brief
  highlight flash) when a result is clicked. Closing the search panel or
  changing it cancels a running scan.
- Reading progress is the scroll fraction of the document, saved after a short
  pause and flushed when leaving the reader. Reopening the book restores the
  saved position after fonts and images settle; the percentage is shown on the
  shelf cover. Because the reader is scroll-based, resizing a window or changing
  theme may move the exact line slightly while preserving the reading fraction.
- EPUB internal links work between chapters and to anchors inside a chapter;
  external links open a new tab. Markdown heading anchors and `#anchor` links
  jump within the document. A selection that crosses a chapter boundary does
  not create an annotation; notes and highlights are always kept within one
  chapter.
- On narrow screens the paper margins and typography tighten, the top-bar tool
  labels collapse to icons, and the study/notes drawers become an overlay sheet
  that takes the available width without pushing the text.

### Editing Markdown and TXT documents

- Imported Markdown and TXT books get a **Düzenle** button in the reader top
  bar that opens a dedicated source editor at `/edit/:id`. It loads the stored
  source text into a full-height, theme-aware monospace editor with word, line
  and character counts; **Kaydet** or `Ctrl`/`Cmd` + `S` saves.
- The editor guards unsaved edits the same way the writer does: leaving through
  a link, browser Back/Forward, reload or tab close opens the
  **Kaydedilmemiş değişiklikler var** dialog with **Yazmaya devam et**,
  **Kaydetmeden çık** and **Kaydet ve çık**.
- Saving sends the text to `PUT /api/books/:id/source`, rewrites the source file
  in `data/files/` as UTF-8, and regenerates `data/documents/<id>.json` through
  the same Markdown/TXT parser used on import. The source file, document JSON
  and book record are written with a temporary-file/rename flow and rollback
  if a write fails; the book's SHA-256 file hash is refreshed, and saving
  content identical to another book is rejected as a duplicate.
- Existing highlights and notes are relocated by their selected excerpt: a
  quote that still occurs in the new text keeps its annotation at the new
  character offsets (choosing the occurrence nearest its old position, with
  overlapping annotations allowed to share a relocated quote). A quote that
  was edited away is removed rather than left pointing at the wrong words, and
  the save notification reports how many annotations were dropped. Document
  bookmarks are cleared and reading progress returns to the beginning; the
  editor warns about the current counts before saving.
- Book title/author metadata is not overwritten from Markdown frontmatter by a
  source edit; use **Bilgileri düzenle** in the library for metadata. EPUB, PDF
  and CBZ books stay read-only.
- The editor works on desktop and narrow screens, keeps the app theme picker
  available, and returns to the reader with **Okuyucuya dön**.

### Quote cards and visual quotes

- Every highlight and note card in **Notlar** has an **Alıntı kartı oluştur**
  action, and the text-selection toolbar in PDFs and reflowable books has an
  **Alıntı** action for creating a card directly from the current selection
  without saving a note or highlight. Both open a dialog with a live preview of
  the selected excerpt with its book title and author.
- Four card styles are available: **Krem**, **Gece**, **Sakura** and **Orman**.
  Excerpts are whitespace-normalised and support up to 1600 characters. Short
  quotes stay on the 1080 × 1350 card; longer quotes automatically use a taller
  1080 × 1920 card and a smaller fitted font, so most passages stay readable
  instead of being cut off. The layout includes a quote mark, an attribution
  rule and a subtle **✦ Kitaplık** mark.
- The card is rendered entirely in the browser on a canvas; **PNG indir**
  downloads `<kitap-adı>-alinti.png` and **Kopyala** copies the PNG to the
  clipboard where the browser supports image clipboard writes. Nothing is
  uploaded and no server route is involved.
- PDF and CBZ readers also show **Görsel alıntı** in the top bar. It snapshots
  the current page and opens a region selector: drag a rectangle over the page,
  drag its corner handles to fine-tune it, or reset to **Tüm sayfayı seç**.
  **Kitap adı ve yazarı ekle** (off by default) optionally adds a small footer
  strip with the title, author and **✦ Kitaplık** mark. **PNG indir** /
  **Kopyala** export the cropped region; nothing is saved to the library and no
  OCR or text extraction is attempted. Visual quotes are especially useful for
  CBZ comics and illustrated pages where there is no selectable text.

### CBZ reading

- CBZ comics use the same three view modes as PDFs, selected from the header
  dropdown and remembered between visits: **Tek sayfa**, **Kesintisiz kaydırma**
  (continuous scroll with lazy-loaded images) and **Çift sayfa** (two-page
  spreads, starting on odd pages; clicking a page does not turn it).
- Zoom is fit-to-width based (`− / % / +`, `0` resets), the bottom control pill
  repeats previous/next, page number entry and fullscreen, and the side arrows
  and keyboard shortcuts (`←`/`→`, `PageUp`/`PageDown`, `Home`/`End`, `+`/`-`,
  `0`) navigate and zoom just like the PDF reader.
- **Yer imleri** in the top bar opens a page-bookmark drawer. Bookmark the
  current page, jump to saved pages or remove them; bookmarks are stored on the
  book record as page numbers. The current page is saved as reading progress
  and restored on the next visit, and the shelf cover shows the percentage
  once you move past page 1.
- Page images are served from generated, sequential files rather than the
  original archive paths. Continuous mode reserves each page's aspect ratio
  from the first loaded page so lazy images do not jump the scroll position,
  and a failed page shows a **Tekrar dene** retry control.
- CBZ is image-only: there is no text search, text selection, highlighting or
  notes, but **Görsel alıntı** can crop any region of the current comic page and
  export it as PNG with an optional title/author footer. Spread mode pairs
  pages 1–2, 3–4 and so on rather than accounting for
  right-to-left comic binding or cover-only first pages.

### Writing your own books

- Write books, diaries, stories or notes in a rich-text editor built on Tiptap.
- Formatting: font family, font size, text color, highlight color, bold, italic,
  underline, strikethrough, paragraph / heading / subheading, left / center /
  right alignment, bullet list, numbered list, blockquote, undo and redo.
- Automatic pagination in the editor: content flows onto discrete A4 or A5
  pages with page footers, instead of one long block. The **Sayfa boyutu**
  panel stores the chosen paper size with the book, and a floating page
  navigator shows the current and total pages and accepts a page number to jump
  directly. Pages always keep their real A4/A5 geometry and are visually scaled
  down on narrow screens, so the page layout and page count stay the same on a
  phone, on a desktop and in the exported PDF.
- The floating page navigator also has zoom controls (**− / % / +**). The zoom
  level starts at fit-to-screen, goes up to 2.5× the fit size, and the page
  navigator's percentage resets to fit. The layout and page count never change
  while zooming.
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
- Edits autosave shortly after you pause typing; the top bar shows
  **Kaydedilmedi / Kaydediliyor… / Kaydedildi** (or **Kaydedilemedi** if a save
  fails). You can still save immediately with **Rafa Koy / Kaydet** or
  `Ctrl`/`Cmd` + `S`. After the first save the URL becomes `/write/<book-id>`,
  so you can return to it later.
- Leaving with unsaved changes — through the in-app **Kitaplık** link, browser
  Back/Forward, or closing/reloading the tab — asks first. The dialog offers
  **Kaydet ve çık**, **Kaydetmeden çık** and **Yazmaya devam et**.
- A new book that does not have a title yet keeps a local draft in the browser,
  so reloading or reopening the page restores the text until it can be saved on
  the server.
- Your written books appear on the active library's shelf and open in a
  **paginated reading view** that uses the same A4/A5 layout engine as the
  editor and PDF export. It has a page navigator, zoom controls, keyboard page
  turning (`←`/`→`, `PageUp`/`PageDown`, `Home`/`End`), a **Bionic** toggle in
  the reader top bar and word count, reading time and last edit date. Bionic
  mode re-renders the read-only view with bold word openings; it never saves
  that emphasis into the book.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 7, React Router |
| Styling | Hand-written CSS with design tokens (no CSS framework) |
| PDF rendering | PDF.js (`pdfjs-dist`) |
| PDF appearance & links | Canvas pixel tone mapping with colour/region protection, opaque-paper colour adaptation and subpixel-antialiasing fringe filtering; alpha-enabled PDF canvases keep Chromium/WebView2 on grayscale text; clickable link annotations open external URLs or jump to internal pages; no extra dependency |
| Desktop shell | Windows/macOS: Tauri v2 (Rust), system WebView, minimal Rust commands, app data via `@tauri-apps/plugin-fs`. Linux: small Rust launcher embedding the built UI, localhost storage/range bridge, system Chromium `--app` window |
| Local application core | Browser-compatible TypeScript in `src/core`: storage adapter, library store, importers, backup, search, local API, document editing, sanitization |
| EPUB/CBZ import | Shared core uses `fflate`, `fast-xml-parser`, `cheerio` and `sanitize-html`; browser mode keeps a `yauzl`-based server mirror of the importers |
| Markdown import | `markdown-it` |
| Reflowable annotations | CSS Custom Highlight API (`CSS.highlights`) with DOMPurify-sanitized chapter HTML |
| Writing editor | Tiptap 3 (ProseMirror) |
| Themes | Local TS registry → CSS custom properties; CSS-animated particles and illustrated scenery layers (Sakura, Autumn, Sunset, Spring, Winter, Summer and night groves) |
| Pagination | `tiptap-pagination-plus` |
| PDF export | Desktop: a print window and the system print/PDF dialog (no Chromium bundled). Browser: headless Chromium via `playwright-core` |
| Library backup | Desktop: `fflate` ZIP in the local core. Browser: streaming ZIP via `yazl` and `yauzl`, with nested data directories |
| Backend | Desktop: no application server; UI calls the local TypeScript core. The Linux launcher only exposes a token-protected localhost storage/asset bridge. Browser: Node.js, Express 5, Multer, TypeScript (run with `tsx`) |
| Data | A JSON index plus files on disk — no database or external service |
| Fonts | Self-hosted via Fontsource (Fraunces, Manrope, Lora, Caveat, JetBrains Mono) |

The client is a single-page app. On Windows/macOS Tauri embeds the built client
and the UI calls `LocalCore` through Tauri IPC; on Linux the launcher serves the
same client from its embedded `dist/` and the UI calls `LocalCore` through a
small HTTP storage bridge. In browser mode the API and (in production) the built
client are served by the same Express process.

## Requirements

- **Node.js 20.19 or newer** (developed and tested on Node 24) and npm.
- For the **desktop build** only: Rust 1.94+ with Cargo. Windows/macOS Tauri
  builds also need the usual Tauri v2 platform prerequisites. On Debian/Ubuntu install `libwebkit2gtk-4.1-dev`,
  `build-essential`, `curl`, `wget`, `file`, `libxdo-dev`, `libssl-dev`,
  `libayatana-appindicator3-dev` and `librsvg2-dev`; Windows needs the
  WebView2 runtime (already present on Windows 10/11 in practice) and the
  Visual Studio C++ build tools, macOS needs Xcode command-line tools.
  Installed Windows/macOS releases do not need Node, Rust, Chromium, Poppler
  or a separate WebView install on most systems.
- **Linux desktop launcher runtime:** a Chromium-family browser (`chromium`,
  `chromium-browser`, Google Chrome, Brave or Microsoft Edge). The launcher
  finds it automatically, or uses `KITAPLIK_CHROMIUM_PATH`; if none is
  installed it falls back to opening the app in the default browser with
  `xdg-open`. Chromium is not bundled, so the Linux launcher itself stays small.
- **Browser mode only, optional:** [Poppler](https://poppler.freedesktop.org/)
  utilities `pdfinfo` and
  `pdftoppm`. On Debian/Ubuntu: `sudo apt install poppler-utils`. Without them
  the browser fallback is used for PDF covers and page counts; titles then come
  from the filename and authors stay empty.
- **Browser mode PDF export:** a local Chromium or Google Chrome executable. `playwright-core`
  drives it headlessly and common system locations are detected automatically;
  if your browser lives elsewhere, set `KITAPLIK_CHROMIUM_PATH`. On
  Debian/Ubuntu: `sudo apt install chromium`.
- For the browser end-to-end suite (`npm run test:e2e`): a built `dist/`, a
  local Chromium/Chrome executable (same detection as PDF export), and the
  local `pdfinfo`/`pdftoppm` tools are optional helpers.
- A modern browser for the UI. Reflowable highlights paint with the CSS Custom
  Highlight API (Chromium 105+, Safari 17.2+, Firefox 140+); in older browsers
  highlights and notes still save, list, edit and export, but the inline
  highlight colour is not painted.

Windows/macOS desktop builds use the operating system's WebView. The Linux
launcher uses the system Chromium as a chromeless app window; this avoids the
WebKitGTK performance problems seen on some NVIDIA + Wayland machines. The
Tauri Linux build remains available for development and fallback testing, but
WebKitGTK should be reasonably current (2.40+).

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

### Desktop application

The desktop app has no Node server, no bundled Chromium and no Electron. The
UI and the Node-free TypeScript core (`src/core`) are shared by two small
platform shells:

#### Windows and macOS (Tauri v2)

```bash
# Development: Vite dev server + Tauri window (no Express server is started)
npm run desktop:dev

# Compile a release binary and platform bundles
npm run desktop:build
```

`npm run desktop:dev` runs Tauri with the same UI, but the frontend detects the
Tauri runtime and calls the local TypeScript core instead of `/api`. The app
stores its data under the platform application-data directory, uses Tauri's
asset protocol for covers/EPUB images/CBZ pages, native system dialogs for
upload/backup/export, and hash-based routes so reloading on a reader or editor
page keeps working. PDF export opens a dedicated print window and the operating
system's print dialog; choose **Print to File / Save as PDF** (the exact label
depends on the platform) to save the PDF.

Tauri Linux builds (`npm run desktop:build`) still work and receive the NVIDIA
WebKitGTK environment tuning and reduced-effects CSS profile described in
`src-tauri/src/lib.rs` and `src/styles.css`, including
`KITAPLIK_LINUX_WEBVIEW_TUNING=0` as an opt-out. They are no longer the
recommended Linux app because WebKitGTK can remain sluggish on NVIDIA + Wayland
even with those workarounds.

#### Linux (system Chromium launcher)

The Linux shell is a small Rust binary that embeds the built UI, starts a
token-protected localhost bridge for file storage and assets, and opens a
chromeless Chromium `--app` window using a dedicated browser profile under the
app data directory. The application logic still runs as the same local
TypeScript core, so library data, backups and features are identical. This
uses the system's Chromium renderer instead of WebKitGTK and therefore matches
the browser build's scrolling and typing responsiveness.

```bash
# Build the frontend and the Linux launcher (requires Rust/Cargo)
npm run linux:build

# Run it
./linux-launcher/target/release/kitaplik-linux
```

The launcher looks for `chromium`, `chromium-browser`, Google Chrome, Brave or
Microsoft Edge. Set `KITAPLIK_CHROMIUM_PATH` to use a specific executable. If
no Chromium-family browser is found it falls back to opening the app in the
default browser with `xdg-open`. The bridge listens on `127.0.0.1:47321` by
default (override with `KITAPLIK_LOCAL_PORT`) and stores data in the same
`~/.local/share/com.kitaplik.reader/data/` folder as the Tauri build. Chromium
keeps its profile at `~/.local/share/com.kitaplik.reader/chromium-profile/`, so
theme, language and window preferences survive restarts. Launching the
launcher while another instance is running exits with a message instead of
opening a second window.

To make it appear in the application menu, run the local installer once after
building:

```bash
./linux-launcher/install.sh              # installs for the current user
sudo ./linux-launcher/install.sh --system # installs under /usr/local
./linux-launcher/install.sh --uninstall   # removes the installed files
```

The user install places the binary in `~/.local/bin`, a desktop entry in
`~/.local/share/applications`, and icons in the hicolor theme. No root access
is needed. A portable AppImage can be produced as well:

```bash
npm run linux:appimage
./linux-launcher/dist/Kitaplik-<version>-x86_64.AppImage
```

The AppImage contains only the launcher (about 6 MB) and still uses the
system Chromium; it does not bundle a browser. If FUSE is unavailable, run it
with `--appimage-extract-and-run`.

The browser/server mode below remains supported for development, tests and
self-hosting. `npm run dev` and `npm start` do not start Tauri.

### Updates and releases

Updates are distributed through GitHub Releases. Both desktop shells check for
a newer published release automatically:

- **Linux (Chromium launcher):** the launcher reads the latest GitHub release
  after startup and again every six hours. A newer AppImage is downloaded,
  checked against the SHA-256 digest GitHub reports for the release asset, and
  swapped into the same path; the next launch uses it. A binary installed with
  `install.sh` is updated the same way from the matching
  `kitaplik-linux-<arch>` release asset. A small banner tells you when the
  update is ready; close and reopen the app to apply it. Launchers updated this
  way need write access to the AppImage/binary location, so the AppImage or a
  user-local install is the smoothest option (a `/usr/local` install may need
  root). Set `KITAPLIK_AUTO_UPDATE=0` to skip the check. Only x86_64 Linux
  assets are built today.
- **Windows and macOS (Tauri):** the official Tauri updater checks
  `releases/latest/download/latest.json`, downloads the signed update package
  in the background, and shows a banner with a **Restart** button. The Linux
  Tauri build is not part of the release and does not use this path.
- **Browser mode:** there is no in-app updater; redeploy the server and update
  the static client yourself.

The repository slug is currently `ali6parmak/kitaplik` in both
`src-tauri/tauri.conf.json` (Tauri endpoint) and
`linux-launcher/src/updater.rs` (Linux GitHub API call); change both if you
fork the project. For local testing or a mirror,
`KITAPLIK_UPDATE_API_URL` overrides the GitHub release API used by the Linux
launcher.

Tauri update packages are signed. The public key is in
`src-tauri/tauri.conf.json`. The matching private key and its password were
generated into the git-ignored `.tauri-signing/` folder; add them to the
repository's Actions secrets before the first release:

```bash
gh secret set TAURI_SIGNING_PRIVATE_KEY < .tauri-signing/kitaplik.key
gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD < .tauri-signing/password.txt
```

(You can also paste the file contents into **Settings → Secrets and variables →
Actions**.) Keep these files safe and never commit them. Losing the private
key or password means future updates cannot be signed for the current public
key; you would have to generate a new key pair, replace `pubkey` in
`src-tauri/tauri.conf.json`, publish a release, and have users reinstall once.
Windows code-signing certificates and Apple Developer ID/notarization are not
configured yet, so the first install may show SmartScreen/Gatekeeper warnings
even though Tauri's update packages are signed.

To publish a release:

```bash
npm run version:bump -- 0.2.0
git add -A
git commit -m "Release v0.2.0"
git tag v0.2.0
git push origin main --tags
```

Pushing the tag runs `.github/workflows/release.yml`. It validates that the tag
version matches `package.json`, Tauri and both Cargo manifests, creates a
**draft** release, builds Windows and macOS Tauri bundles (with `latest.json`
for the updater) and the Linux AppImage plus bare launcher, and uploads them to
the draft. Once every build and upload has succeeded, a final job publishes the
release automatically with the latest release flag. If any build fails, the
release stays a draft and is not offered to the updater; fix the failure and
re-run the workflow. Only a published release that is not a prerelease is
visible to `releases/latest`, so apps start updating after the workflow
finishes.

Other scripts:

| Script | What it does |
| --- | --- |
| `npm run dev` | API with reload + Vite dev server |
| `npm run build` | Type-check both projects and build the frontend into `dist/` |
| `npm start` | Start the production server (expects `dist/` for the UI) |
| `npm test` | Run the Node test suite for the store, migrations, format importers, backups and sanitizer |
| `npm run test:e2e` | Run the browser end-to-end suite against a production build |
| `npm run typecheck` | Type-check client, server, unit tests and E2E tests without emitting files |
| `npm run desktop:dev` | Run the Tauri desktop window against the Vite dev server and local core |
| `npm run desktop:build` | Build the release desktop binary and platform bundles with Tauri |
| `npm run desktop:check` | Compile the Tauri debug binary without creating bundles |
| `npm run linux:build` | Build the frontend, then the Linux Chromium launcher binary |
| `npm run linux:appimage` | Build the launcher and package it as a portable AppImage |
| `npm run version:bump -- 0.2.0` | Update the version in npm, Tauri, both Cargo manifests and their lockfiles |

## Data and configuration

Everything you upload or write stays on this machine. Browser mode stores the
same layout under `data/` (the project folder or `KITAPLIK_DATA_DIR`); desktop
mode stores it under the OS application-data directory for the identifier
`com.kitaplik.reader`:

- Linux: `~/.local/share/com.kitaplik.reader/data/`
- macOS: `~/Library/Application Support/com.kitaplik.reader/data/`
- Windows: `%APPDATA%\com.kitaplik.reader\data\`

The Linux Chromium launcher also keeps its isolated browser profile at
`~/.local/share/com.kitaplik.reader/chromium-profile/` for localStorage (theme,
language, view settings) and browser session data. That profile is separate
from `data/` and is not included in library backups.

Both modes use the same on-disk layout, so backups are interchangeable:

```text
data/
├── library.json      # libraries + book metadata, written HTML, progress, spacing, page size, annotations, document bookmarks
├── pdfs/             # uploaded PDF source files
├── files/            # original EPUB, CBZ, Markdown and TXT uploads (<book-id>.<ext>)
├── documents/        # extracted reflowable chapters/TOC as <book-id>.json
├── assets/           # EPUB images in per-book folders (<book-id>/asset-0001.png …)
├── cbz/              # extracted CBZ pages in per-book folders (<book-id>/page-0001.jpg …)
├── covers/           # generated or uploaded cover images
├── backups/          # library.json snapshots, preserved corrupt files, pre-import ZIP snapshots
└── .uploads/         # temporary Multer upload files (not included in backups)
```

These files are created automatically on first start and are git-ignored. Back
up the whole `data/` folder to move your library to another machine.

On writes, the store snapshots the previous `library.json` into `backups/` at
most every 10 minutes and keeps the newest 20 snapshots. If `library.json`
becomes unreadable, startup restores the newest valid snapshot and preserves the
unreadable file in `backups/corrupt-library-<timestamp>.json`. Source files,
extracted documents, assets, CBZ pages and covers are not copied into those
snapshots, so keep the whole `data/` folder in your own backups.

The **Yedek** menu creates a full ZIP archive (`library.json`, `pdfs/`,
`files/`, `covers/`, `documents/`, `assets/` and `cbz/`) on demand. Restoring
one validates the archive first, takes a `backups/pre-import-<timestamp>.zip`
snapshot (the newest 5 are kept), swaps the data in place and rolls back to the
previous library if the swap fails. Extracted ZIP restores create empty folders
for any of these directories that the backup does not contain.

`library.json` is written in schema version 3. Older files are migrated
automatically on startup: version 1 books get the default **Genel** library;
version 1/2 `kind: "pdf" | "written"` becomes `format` (with `epub`, `cbz`,
`markdown` and `txt` added for new imports), and old `pdfHash` fields become
`fileHash`. The migrated file is saved immediately, and the previous file is
kept in `backups/` when the regular snapshot interval allows.

| Environment variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | Port for the API/production server |
| `HOST` | `127.0.0.1` | Interface to bind. Set to `0.0.0.0` to expose on your LAN. |
| `KITAPLIK_DATA_DIR` | `<project>/data` | Where the library data lives |
| `KITAPLIK_API_TARGET` | `http://localhost:3001` | Where the Vite dev server proxies `/api` |
| `KITAPLIK_CHROMIUM_PATH` | auto-detected | Chromium/Chrome executable used for PDF export |
| `KITAPLIK_APP_URL` | API server URL | Base URL the headless exporter loads the print page from |

These variables configure browser/server mode. The desktop app has no API
server or port; its data location follows the OS conventions above.

Appearance preferences are browser-local and stored in `localStorage` under
`kitaplik.theme` and `kitaplik.themeMotion`; the shared reader appearance mode
and PDF theme strength are stored under `kitaplik.readerAppearance` and
`kitaplik.readerAppearanceStrength` (older `kitaplik.pdfAppearance*` values are
read once as a fallback). Reflowable typography is stored under
`kitaplik.readerTypography`, and the interface language is stored under
`kitaplik.language`. The library view mode and density are stored under
`kitaplik.libraryView`. They are not part of `library.json`, which keeps
documents and their metadata on disk. An unsaved new-book draft is kept under
`kitaplik.newBookDraft.v1` and removed after saving or discarding.

There is no login and no encryption at rest. Browser mode binds its server to
localhost by default; only expose it to a network you trust, and keep the
`data/` folder private. The desktop app has no network listener and keeps its
data in the application-data folder.

## How it works

- **Desktop runtime:** `src/lib/api.ts` checks for Tauri's
  `__TAURI_INTERNALS__` marker or the Linux launcher's injected
  `window.__KITAPLIK_LOCAL__` marker and routes every operation to
  `src/core/localApi.ts` (`LocalCore`) instead of the Node `/api` server.
  `TauriStorage` wraps
  `@tauri-apps/plugin-fs` with `BaseDirectory.AppData` and maps the same
  `data/` layout used by the server. `LocalCore` reuses the Node-free modules
  for the library store, importers, backup, search, document edits and content
  sanitization, and emits Tauri asset URLs for covers, source files, EPUB
  images and CBZ pages. The Tauri shell (`src-tauri`) only supplies files, the
  native save dialog bridge and a print window; the UI stays React and
  TypeScript.
- **Linux Chromium bridge:** `linux-launcher/src/main.rs` embeds the built
  `dist/` and listens on `127.0.0.1:47321` (overridable). It sets an HttpOnly
  session cookie when serving `index.html`, injects the
  `window.__KITAPLIK_LOCAL__` marker, and exposes token-protected `/storage/*`
  operations (read/write text and bytes, list, mkdir, remove, rename, copy,
  stat) plus `/files/*` with HTTP range support for PDFs, covers, EPUB assets
  and CBZ pages. `HttpStorage` is the matching browser-side `AppStorage`
  implementation. The launcher then asks Chromium-family browsers to open the
  bridge URL with `--app` and a dedicated profile; no WebKitGTK, Node or
  embedded Chromium is involved.
- `POST /api/books/upload` accepts any number of files plus a `libraryId` field.
  Multer streams uploads into `data/.uploads/` under generated names; each file
  is classified by extension (`.pdf`, `.epub`, `.cbz`, `.md`/`.markdown`,
  `.txt`) and hashed with SHA-256 before any metadata is written. There are no
  Multer file-size/count limits and no per-format upload caps. A hash already
  present on any imported book rejects that file. Accepted files are copied
  into `data/pdfs/` or `data/files/` as `<book-id>.<ext>`, and per-file errors
  are returned in `UploadResult.errors` without aborting the rest of the batch.
  If an importer throws after creating files, `cleanupNewBookArtifacts(bookId)`
  removes only artifacts belonging to the freshly generated id.
- PDF import checks the `%PDF-` signature, reads metadata with `pdfinfo` when
  available, renders a cover JPG with `pdftoppm`, then records the book. The
  browser uploads a cover and page count as a fallback when the server could
  not; no Poppler is required for the app to function.
- EPUB import uses `yauzl` to read selected text/XML/image entries into memory,
  `fast-xml-parser` for `container.xml`/OPF/NCX, and `cheerio` to read spine
  XHTML. It extracts the
  cover and inline images to generated names under `data/assets/<book-id>/`,
  rewrites images and internal links, strips active/remote content, sanitizes
  each chapter with `sanitize-html`, and writes the chapters, TOC and word count
  to `data/documents/<book-id>.json`. SVG assets are sanitized and served with
  a restrictive CSP header. DRM checks look for `META-INF/rights.xml` and for
  encrypted non-font resources in `META-INF/encryption.xml`.
- Markdown and TXT import decode UTF-8/UTF-16 input, build one sanitized HTML
  chapter (Markdown via `markdown-it` with raw HTML disabled; TXT via escaped
  blank-line paragraphs), and write the same document JSON. Markdown headings
  receive unique IDs and a nested TOC with chapter `0` and anchors; frontmatter
  `title`/`author` are read when present.
- `GET /api/books/:id/source` returns the stored Markdown/TXT text for the
  editor. `PUT /api/books/:id/source` accepts raw UTF-8 text, rebuilds the
  document with the same importer, relocates highlights/notes whose quoted
  excerpt still occurs in the new text (`server/document-edit.ts` resets
  character offsets and picks the nearest occurrence), drops quotes that no
  longer exist, clears document bookmarks and reading progress, refreshes the
  book's file hash, and atomically replaces the source and document JSON files
  with rollback on failure. Only Markdown and TXT books expose these routes.
- `GET /api/search?q=…` searches the whole library in one request. It matches
  titles, authors and tags; annotation excerpts and note text; and book text
  extracted from Markdown/TXT/EPUB documents, written books and PDF pages via
  PDF.js. Text is whitespace-normalised and folded for Turkish case and
  diacritics while retaining offsets for snippets. Extracted content is cached
  per book until its update key changes, and results are capped per category
  (with at most four text hits per book) for responsive typing. Globally,
  queries shorter than two characters return no results.
- Quote cards use the browser canvas directly with the self-hosted Lora,
  Fraunces and Manrope fonts. `src/lib/quoteCard.ts` normalises and truncates
  excerpts beyond 1600 characters, wraps words/long tokens to fit the card
  width, steps the font size down and switches from the 1080 × 1350 card to a
  1080 × 1920 tall card when the text no longer fits comfortably. The dialog's
  `toBlob` output is either downloaded or written with
  `navigator.clipboard.write` and `ClipboardItem`.
- Visual quotes snapshot the current PDF page canvas or CBZ page image, show it
  in a modal with a normalized crop rectangle, and crop the original pixels with
  `cropPixelRect` in `src/lib/visualQuote.ts`. The optional attribution footer is
  drawn onto a fresh output canvas with the same self-hosted fonts, then
  downloaded or copied; the source page is never modified and no file upload or
  server round-trip is involved.
- Bionic reading lives in `src/lib/bionic.ts` (grapheme-aware splitting) and
  `src/lib/bionicDom.ts` (reversible wrapping of prose text nodes in
  `.bionic-lead` spans, or `<strong>` tags before Tiptap loads the written-book
  reader). The reflowable reader unwraps the spans when the preference is
  disabled, and both reflowable and written readers keep the original text
  content, so search, highlights, selection and copy are unaffected. The
  preference shares the `kitaplik.readerTypography` localStorage entry with
  typography settings.
- Interface localisation uses Turkish source strings as keys in
  `src/lib/i18n.ts` and an English dictionary in `src/lib/i18n-en.ts`.
  `t(key, values)` interpolates positional placeholders in the active
  language, while `translateRuntimeMessage` also matches dynamic server
  messages against translated templates. Changing language stores
  `kitaplik.language` and reloads once so module-level labels, dates and
  numbers are all re-evaluated consistently.
- The library view switcher reuses the same `BookItem` cards in all modes:
  `Shelf` chunks them into wooden rows, `Grid` places them in a responsive CSS
  grid, and `List` styles the same cards as compact rows. Column counts come
  from `columnsForWidth(width, viewMode, density)` in
  `src/lib/libraryView.ts`, measured from the active library container;
  preferences are normalised on load and saved to localStorage.
- CBZ import scans the archive twice with `yauzl`: the first pass collects
  metadata for supported image entries and sorts them; the second pass streams
  page bytes to `data/cbz/<book-id>/page-0001.<ext>` and copies the first page
  to the cover directory. There is no page-count or archive-size cap and
  archive paths are never used as destination paths.
- The API serves original files at `GET /api/books/:id/file`, extracted
  reflowable documents at `GET /api/books/:id/document`, EPUB images at
  `GET /api/books/:id/assets/:assetName`, and CBZ pages at
  `GET /api/books/:id/pages/:pageNumber`. Original files and CBZ pages are
  served through `res.sendFile`; EPUB assets carry `nosniff`, private caching
  and a CSP sandbox for SVG.
- Libraries are stored in the same JSON file. Names are compared
  case-insensitively (including Turkish `I` / `ı` variants), so `technical` and
  `TECHNICAL` cannot both exist.
- A library can only be deleted when it is empty and is not the default
  **Genel** library; books are moved between libraries with a normal book update.
- Paginated books (PDF/CBZ) save `currentPage` with `PATCH /api/books/:id` after
  a short pause, coalescing quick page turns into one write and flushing on
  leave with `fetch(..., { keepalive: true })`. Reflowable books (EPUB, Markdown,
  TXT) save a `readingProgress` fraction (0–1) from the reader's scroll position
  on the same debounce, and restore that fraction on reload. For paginated
  books the shelf percentage is derived from `currentPage / pageCount`; for
  reflowable books it is the stored fraction.
- Each book record also stores a `favorite` flag and normalized `tags` (trimmed,
  deduplicated case-insensitively, at most 12 tags of 24 characters). PDF and
  CBZ books store sorted `bookmarks` page numbers; reflowable books store
  `documentBookmarks` objects with an id, chapter, character offset, heading
  label and timestamp. Library sorting, favorites, tag search, cross-library
  search and bulk move/delete all work from this metadata and the existing
  `PATCH /api/books/:id` / `DELETE /api/books/:id` routes. `PATCH` validates
  each field against the book's `format`, so page values cannot be written to a
  reflowable book or scroll fractions to a paginated one.
- Written books are stored as sanitized HTML. The server strips scripts and
  unknown tags/styles with `sanitize-html`, and the reading view sanitizes the
  HTML again with DOMPurify before rendering. Line spacing and paragraph spacing
  are stored as numbers on the book and applied in both the editor and the
  reading view.
- Each PDF page renders a PDF.js `TextLayer` above its canvas. This layer is
  invisible until text is selected, keeps copy/paste working in all three view
  modes, and is rebuilt with the page when the zoom changes. Pointer movement
  during a drag, or an active text selection, suppresses spread page turning.
- Annotations live on the book record in `library.json` and are managed through
  `POST /api/books/:id/annotations`,
  `PATCH /api/books/:id/annotations/:annotationId` and
  `DELETE /api/books/:id/annotations/:annotationId`. A PDF annotation stores
  page, kind (`highlight` or `note`), colour, selected-text excerpt, normalized
  page rectangles and (for notes) note text. A reflowable annotation stores
  chapter, start/end character offsets, kind, colour, excerpt and note text
  instead. The server checks the shape against the book's `format` (PDF and
  reflowable books accept annotations; CBZ and written books reject them), and
  `PATCH` only edits colour and note. Source files are never modified.
- The notes drawer's download button builds a Markdown file in the browser from
  the annotations; nothing extra is stored on disk.
- The PDF study drawer reads the document outline with PDF.js `getOutline()` and
  resolves destinations (named destinations and page references) to page
  numbers. Bookmarks are saved on the book record through the normal book
  `PATCH` route. The inline header search extracts each page's text layer on
  demand and folds Turkish characters for case/diacritic-insensitive matching
  while keeping source indexes for snippets.
- Reflowable chapters are re-sanitized with DOMPurify in the reader. Selection
  offsets are computed from DOM `Range` text lengths inside a chapter body;
  highlights are rebuilt into one `Highlight` per colour in
  `CSS.highlights` from stored character offsets, and a temporary active
  highlight flashes the target of a notes/search jump for a few seconds. The
  document search scans each chapter's DOM text with Turkish folding, returns
  snippets and character offsets, and asks the reader to scroll to that range.
  TOC and bookmark jumps use the same offset/anchor path. The chapter reader,
  document study panel and inline search are lazy-loaded with the route so
  library and PDF browsing do not pay for them until a document is opened.
- The CBZ reader uses generated page URLs, lays out pages with CSS `aspect-ratio`
  reserved from the first loaded page, and listens to the stage scroll only in
  continuous mode. Page mode switches and bookmark jumps share the same page
  state as the PDF reader's persisted view preference; page number input,
  side arrows and keyboard shortcuts all go through one clamped `jumpToPage`.
- Writing uses `tiptap-pagination-plus` to measure the ProseMirror content and
  paint page breaks, headers and footers around it. Pagination is decorative,
  so saved HTML never contains page-break markup. The chosen paper size
  (`A4`/`A5`) is stored on the book as `pageSize`. The editor always lays out at
  the real paper dimensions and applies a visual CSS scale to the whole page
  stack when the available width is narrower, so line wrapping and page count
  do not change across screen sizes.
- The writer autosaves dirty books after a 1.4-second pause, clears the local
  new-book draft after a successful save, and uses React Router's blocker for
  all in-app navigation plus `beforeunload` for tab close/reload.
- The writer and the paginated written-book reader share the same Tiptap text
  extensions, paper frames and `tiptap-pagination-plus` setup. Both scale the
  real paper sheet with a CSS transform; zoom only changes that visual scale,
  never the layout or page count. The reader is lazy-loaded only when a written
  book is opened.
- `GET /api/backup/export` streams `library.json`, `pdfs/*`, `files/*`,
  `covers/*`, `documents/*`, and the nested `assets/**/*` and `cbz/**/*` trees
  as a ZIP with `yazl`. `POST /api/backup/import` streams the upload to disk
  with Multer, validates entry names and sizes (top-level files only for
  `pdfs`/`files`/`covers`/`documents`; safely segmented nested paths for
  `assets`/`cbz`), extracts only that allowlist into a staging directory,
  checks that referenced source, cover, document and CBZ page files exist,
  writes a pre-import safety ZIP, then swaps all data directories and
  `library.json` with rollback on failure. Other API requests are rejected with
  `503` while a restore is in progress.
- **PDF export in browser mode** is server-side:
  `POST /api/books/:id/export-pdf` launches headless Chromium through
  `playwright-core`, loads the internal `/print/:id` route, and prints it with
  the paper size and margins matching the writer frame, returning the PDF as
  bytes. A running title/author header and page numbers are added with
  Chromium's print header/footer templates. The browser then writes those bytes
  through the native save picker, or downloads them when the File System Access
  API is unavailable. The server never needs write access to the user's chosen
  folder.
- **PDF export in desktop mode** opens a dedicated Tauri print window for the
  same `/print/:id` document, adds the title and waits for fonts, then calls
  the WebView's `window.print()`. The print page emits an `@page` size and
  margins matching the book's selected A4/A5 geometry, so the OS print dialog's
  default paper size follows that selection. The user saves the PDF through the
  OS print dialog; no Chromium is bundled or launched. Other downloads (library
  backup, notes Markdown, quote-card PNGs) use the Tauri save dialog and a small
  Rust `write_user_file` command, while browser mode keeps its original
  download flow.
- App themes are defined in `src/lib/themes.ts`. Each theme supplies the full set
  of CSS custom-property tokens (including reader and paper palettes), a
  `colorScheme`, an optional effect and an optional static scenery. `ThemeProvider`
  applies those tokens to the root element, remembers the selection and exposes
  the current theme. `ThemeAtmosphere` renders the selected effect particles
  (`petals`, `rain`, `snow`, `shooting-stars`, `leaves` or `dandelions`) — or,
  for `sunset-glints`, starts the waves and sun shimmer in the sunset scene —
  and, when a theme names a scenery, its illustrated landscape: one large sakura tree
  on a hill, autumn trees around a footpath, a sunset over the sea and
  mountains, spring hills with flowers, winter pines behind snowdrifts, the
  summer sun and dandelion field, or the two night groves with their young
  stargazers and bird. Adding a theme that reuses an effect or scenery needs
  only a new object in `APP_THEMES`; changing colours, density, speed, opacity,
  particle colours or scenery choice is all data. A new kind of effect needs a
  renderer in `ThemeAtmosphere` and a new `type` on `ThemeEffect`; a new kind of
  landscape needs a component in `ThemeScenery` and a new value on
  `ThemeScenery`. Book
  covers and the exported print document keep their own colours regardless of
  the app theme; PDF pages keep their original white paper unless **Görünüm**
  is set to **Temaya uyumlu**, **Sepya** or **Gece**.
- Each PDF page is drawn by PDF.js exactly as before, then the rendered canvas
  is post-processed for a chosen document appearance. `shared/readerAppearance.ts`
  builds a tone curve from the target paper/ink colours and remaps neutral
  pixels; strongly saturated pixels are preserved, colour-dominated pages are
  skipped entirely, and a summed-area neighbourhood check protects white/dark
  text over coloured regions. The preferences live in `localStorage`, the
  renderer re-runs on theme or preference changes, and no server route or file
  on disk changes. Reflowable readers use the same appearance mode and palette
  as CSS variables on their paper element; typography choices become
  `--reflow-font-family`, `--reflow-font-scale`, `--reflow-line-height` and
  `--reflow-measure` custom properties.
- Cover art for written books is drawn in CSS from the title, author and one of
  six cover themes, so no image generation is needed.

### Project layout

```text
shared/            Types, spacing defaults/ranges, annotation colours, reader appearance/typography defaults and PDF tone mapping, cover themes and editor fonts
server/
  index.ts         Express app, routes and validation
  store.ts         JSON-backed library store, v1/v2→v3 migration, backups and format-specific serializers
  backup.ts        ZIP export/validated extraction (including nested assets/pages) and pre-import safety snapshots
  import-utils.ts  Shared import errors, text decoding, archive path resolution and ZIP entry reading
  import-epub.ts   EPUB package parsing, chapters, TOC, cover and asset extraction
  import-document.ts Markdown/TXT conversion into reflowable document JSON
  import-cbz.ts    CBZ image discovery, natural sorting, extraction and cover creation
  book-storage.ts  Book file/artifact cleanup helpers
  pdf-tools.ts     Optional Poppler wrapper (pdfinfo / pdftoppm)
  pdf-export.ts    Headless Chromium PDF export
  document-edit.ts Relocates annotations across Markdown/TXT source edits
  search.ts        Global search across metadata, annotations and book text (including PDF.js extraction)
  content.ts       Written-content sanitization and text cleanup
  paths.ts         Data and build paths
src/core/          Node-free application core used by the desktop shells:
  storage.ts       AppStorage interface used by the local core and tests
  tauriStorage.ts  Tauri plugin-fs adapter, data directory setup and asset URL resolver
  httpStorage.ts   Browser-side storage adapter for the Linux launcher's localhost bridge
  store.ts         Async version of the JSON library store with migrations and backup recovery
  import-document.ts / import-epub.ts / import-cbz.ts  Browser-compatible importers
  import-utils.ts  ZIP reading via fflate, path resolution and text decoding
  backup.ts        ZIP export/import, staging validation and safety snapshots
  search.ts        Global search using storage + an injected PDF text extractor
  localApi.ts      LocalCore operations mirroring the browser API (books, libraries, annotations, documents, backups, uploads)
  content.ts / document-edit.ts / errors.ts  Sanitization, annotation remapping and local API errors
src-tauri/         Tauri v2 desktop shell for Windows/macOS (and optional Linux builds)
  src/lib.rs       Plugins, write_user_file command and mobile entry point
  src/main.rs      Desktop entry point
  tauri.conf.json  App identifier, window, asset protocol, bundle settings
  capabilities/default.json  Permissions for the main and print windows
  icons/           Desktop, Android and iOS icons generated from the brand mark
linux-launcher/    Linux Chromium launcher (standalone Rust 1.92+ crate)
  src/main.rs      Embedded UI server, token-protected storage/range bridge, Chromium discovery and --app launch
  src/updater.rs   GitHub Releases check, SHA-256 verification and AppImage/binary swap
  Cargo.toml       Minimal dependencies (tiny_http, include_dir, serde, fs2, uuid, mime_guess, dirs)
  install.sh       User/system installation, desktop entry and hicolor icons; supports --uninstall
  package-appimage.sh  Reproducible AppImage packaging (downloads appimagetool into the user cache)
  kitaplik.desktop.in  Desktop-entry template with @EXEC@ substitution
src/
  pages/           LibraryPage, ReaderPage, DocumentEditorPage, WriterPage, PrintPage, NotFoundPage
  components/      LibraryNav, LibraryViewMenu, GlobalSearchDialog, PdfReader, ReaderAppearanceMenu, ReflowableReader, CbzReader, ReaderSearchBox, PdfSearchBox, DocumentSearchBox, PdfStudyPanel, DocumentStudyPanel, PageBookmarksPanel, NotesPanel, NoteEditorDialog, QuoteCardDialog, VisualQuoteDialog, ReaderModeMenu, ExportDialog, BookInfoDialog, TagsDialog, BulkMoveDialog, UnsavedChangesDialog, WrittenBookReader, PageZoomControls, AppErrorBoundary, UpdateBanner, ThemePicker, ThemeAtmosphere, Shelf, BookItem, EditorToolbar, dialogs, ...
  lib/             API client (local/HTTP switch), localStorage-backed core adapter, local PDF helper, Tauri save/print helpers, update service (Tauri updater + Linux bridge), i18n message dictionary/runtime helpers, PDF.js helpers, reader appearance preferences/canvas pass, library view preferences/column layout, text search/folding, bionic text/DOM helpers, quote card layout, visual quote crop helpers, CSS Custom Highlight helpers, themes, reader prefs, writer draft/layout/extensions, route helpers, formatting
  hooks/           Toast provider, theme provider, document title, popover dismissal, writer pagination
  styles.css       All application styles and responsive rules
tests/             Unit tests for the server store and the browser-compatible core store/API, migrations, format importers, backups, sanitizer, appearance mapping, document-edit remapping, global search, quote-card layout, visual-quote cropping, bionic word splitting, library view settings/columns and i18n interpolation/runtime messages
  e2e/             Browser end-to-end suite (Playwright against a production build)
scripts/           Version bump, release-tag validation and packaging helpers
.github/workflows/ CI workflow (unit tests, build, E2E and Tauri check) and tag-triggered release workflow
```

### API sketch

The HTTP routes below belong to browser/server mode. The Tauri desktop app calls
`LocalCore` directly with the same operations and shared data types. The Linux
launcher also calls `LocalCore`, but through its small localhost storage/asset
bridge; the routes and request shapes below are separate from that bridge.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/libraries` | List libraries (default library first) |
| `POST` | `/api/libraries` | Create a library (`name`) |
| `PATCH` | `/api/libraries/:id` | Rename a library (`name`) |
| `DELETE` | `/api/libraries/:id` | Delete an empty, non-default library |
| `GET` | `/api/books` | List books (metadata only, including `format`, `libraryId`, favorite, tags) |
| `GET` | `/api/search?q=…` | Global search across book metadata, annotations and book text; returns grouped results, snippets and totals |
| `POST` | `/api/books/upload` | Upload one or more PDF/EPUB/CBZ/Markdown/TXT files (`files` + optional `libraryId`) |
| `POST` | `/api/books` | Create a written book (`libraryId`, `lineHeight`, `pageSize`, …) |
| `GET` | `/api/books/:id` | Book details, including written content, spacing, page size, annotations, page bookmarks and `documentBookmarks` |
| `PATCH` | `/api/books/:id` | Update metadata; written content/spacing/page size; PDF/CBZ `currentPage`, `pageCount` (PDF) and page bookmarks; reflowable `readingProgress` and `documentBookmarks` |
| `DELETE` | `/api/books/:id` | Remove a book and its files |
| `GET` | `/api/books/:id/file` | Stream the original PDF/EPUB/CBZ/Markdown/TXT source file (supports range requests) |
| `GET` | `/api/books/:id/document` | Fetch extracted chapters, TOC and word count for a reflowable book |
| `GET` | `/api/books/:id/source` | Read the raw Markdown/TXT source for editing |
| `PUT` | `/api/books/:id/source` | Replace Markdown/TXT source text, rebuild the document and remap/drop annotations (`removedAnnotations`, `removedBookmarks` reported) |
| `GET` | `/api/books/:id/assets/:assetName` | Serve an extracted, sanitized EPUB image asset |
| `GET` | `/api/books/:id/pages/:pageNumber` | Serve one extracted CBZ page image |
| `GET` / `PUT` | `/api/books/:id/cover` | Read or replace a cover image |
| `POST` | `/api/books/:id/annotations` | Create a highlight or note for a PDF (`page`, `rects`) or reflowable book (`chapter`, `start`, `end`) |
| `PATCH` | `/api/books/:id/annotations/:annotationId` | Edit colour and/or note text; a non-empty note makes the entry a note, an empty/null note turns it back into a highlight |
| `DELETE` | `/api/books/:id/annotations/:annotationId` | Remove a highlight or note |
| `POST` | `/api/books/:id/export-pdf` | Render a written book and return the PDF bytes |
| `GET` | `/api/backup/export` | Download the whole library as a ZIP (`library.json`, `pdfs/`, `files/`, `covers/`, `documents/`, `assets/`, `cbz/`) |
| `POST` | `/api/backup/import` | Validate and restore a backup ZIP after taking a safety snapshot |

## Current boundaries and ideas for the next round

- Single user, local-only design: no accounts, sharing, sync or cloud storage.
- The desktop app has two shells: Tauri v2 for Windows/macOS and the Chromium
  launcher for Linux. Automatic in-app updates are set up, but Windows code
  signing, Apple notarization and store distribution are not configured yet.
  The Linux launcher needs a Chromium-family
  browser for the chromeless window; without one it falls back to the default
  browser and remains functional but less integrated. Its fixed localhost port
  and single-instance lock keep browser storage preferences stable; a second
  launch prints a message and exits. Android is not packaged yet; the Tauri
  mobile build will need Android SDK/NDK setup, a SAF/file-picker bridge for
  uploads and backups, and a mobile-specific print/share flow instead of the
  desktop print window and `std::fs` save bridge.
- Linux distribution currently consists of the local install script (application
  menu entry plus hicolor icons) and an optional portable AppImage, neither of
  which bundles Chromium. Native repository packages and a desktop-store
  submission are future work; the launcher already updates itself from GitHub
  Releases.
- Desktop PDF export uses the OS print dialog (choose the Print-to-File /
  Save-as-PDF option) rather than producing PDF bytes silently in-process. The
  app deliberately does not bundle Chromium. Browser mode keeps its silent
  Chromium-based export. The Linux launcher's export opens a second Chromium
  window and uses the browser print dialog.
- In desktop mode there is no compatibility layer for an existing browser
  server's `data/` directory: move the library with the **Yedek** ZIP export
  and import it in the desktop app. Both modes use the same backup format.
- The Node/Express server and its route modules remain in the repository for
  browser mode, E2E tests and server deployments; the installed desktop app
  does not start Node or load Express.
- Libraries cannot be deleted while they contain books; move the books first.
  The default **Genel** library can be renamed but not deleted.
- PDFs with passwords are rejected with a clear message; there is no unlock
  prompt yet.
- EPUBs with DRM/encryption protection are rejected rather than decrypted.
  Fixed-layout EPUBs are reflowed like ordinary chapters; embedded styles,
  fonts, scripts and inline SVG are dropped, and remote resources are never
  fetched. Images referenced as raster files or sanitized SVG files are
  extracted locally. EPUB embedded font obfuscation is tolerated because it
  only affects fonts that are not used.
- Markdown/TXT documents are shown as a single chapter: TOC and internal anchor
  jumps use heading anchors, while annotations and bookmarks store positions
  within that chapter. Frontmatter reads `title` and `author` only; Markdown
  images become `[Görsel: alt]` placeholder text instead of being fetched, and
  code blocks are styled without syntax highlighting. There is no DOCX, MOBI,
  AZW3 or FB2 importer.
- Source editing is limited to imported Markdown and TXT books (EPUB/PDF/CBZ are
  read-only). Saving rewrites the source as UTF-8 and offers no revision history
  or live rendered preview. Annotation preservation is quote-based and
  best-effort: quotes edited away are dropped and reported, document bookmarks
  are removed and reading progress returns to the start. Frontmatter title or
  author edits do not automatically overwrite library metadata; use
  **Bilgileri düzenle** for that.
- Reflowable highlights depend on the browser's CSS Custom Highlight API for
  inline painting; in older browsers they remain saved, listed and exportable
  but are not painted on the page. A selection spanning two chapters is
  ignored for annotations. Bookmarks remember chapter/offset and a heading
  label, so they stay meaningful across themes and window sizes, while the
  exact line of a scroll-based resume point can shift slightly with layout
  changes.
- CBZ is image-only: no text search, selection, annotations or metadata
  extraction from ComicInfo.xml (visual quotes can still crop page regions).
  Spreads always pair pages 1–2, 3–4, … (no
  right-to-left reading mode or cover-only pairing), and page images are
  limited to JPEG/PNG/WebP/GIF/AVIF. There are no file-size or page-count caps;
  CBZ extraction streams to disk, while the continuous view lays out every
  page (very large page counts can use noticeable memory). EPUB import keeps
  selected entries in memory, so very large image-heavy EPUBs need enough RAM.
- PDF text can be selected and copied, and the reader supports highlights and
  notes. These are app-level annotations stored in `library.json`; the PDF file
  itself is not modified. Highlights and notes can be created from a selection
  within a single page (a selection spanning pages does not produce an
  annotation) and can be exported as Markdown from the notes drawer. In-document
  search is available from the header search button and page bookmarks from
  **Araçlar**; link annotations are navigable, but importing PDF highlights and
  notes or writing annotations back into the PDF are not supported yet. Tracked
  words rely on the PDF text layer, so scanned/image-only PDFs without text
  cannot be highlighted.
- **Görünüm** is a reading overlay, not a PDF conversion: it neither reflows nor
  OCRs the document, and the original pages, annotations and downloaded file
  stay untouched. Colour-dominated pages (covers, full-page illustrations) keep
  their original palette by design, and strongly coloured regions protect the
  text printed over them. Grayscale photos/illustrations on text pages may
  become duotone; **Belge** or a softer **Tema yoğunluğu** keeps more of their
  original tones. CBZ/comic pages are not recoloured, and the appearance menu
  is shown for PDFs and for reflowable EPUB/Markdown/TXT documents; CBZ/comic
  pages use their own original artwork.
- The PDF reader has no thumbnail sidebar; continuous mode lays out all pages but
  renders them lazily as they approach the viewport.
- Writing uses automatic pagination, but page breaks are not manual yet, and
  there is no chapter manager, table of contents, EPUB export, or spell checker
  beyond the browser's. Both line spacing and paragraph spacing are whole-book
  settings rather than per-paragraph formats. Narrow screens scale the real
  paper sheet down visually; use the zoom controls in the page navigator to
  enlarge it for editing.
- PDF export creates body pages with a running title/author header and page
  numbers; it does not yet render a separate cover or title page. Export needs
  Chromium/Chrome installed locally. Choosing a custom folder in the save UI
  requires a browser with the File System Access API (Chromium-based); other
  browsers fall back to a normal download. There is no background export queue.
- Automatic in-place snapshots only copy `library.json`; use the **Yedek**
  menu for a full ZIP including source files, extracted documents, assets, CBZ
  pages and covers, or back up the whole `data/` folder yourself. Restoring a
  ZIP replaces the entire library rather than merging it.
- Theme choice is a local browser preference rather than part of a synced
  profile; creating a brand-new custom theme still means editing
  `src/lib/themes.ts` (the built-in themes are code, not user data).

## Keywords

local-first library, offline personal library, library management, e-book reader, PDF reader, EPUB reader, CBZ comic reader, Markdown reader, TXT reader, notes, highlights, annotations, tracked words, character tracking, book writing, PDF export, themed reader, desktop app, Windows, macOS, Linux, Tauri v2, React, TypeScript, Rust, self-hosted browser mode.
