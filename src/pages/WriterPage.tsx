import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { Placeholder } from '@tiptap/extensions';
import { PaginationPlus } from 'tiptap-pagination-plus';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleDot,
  Feather,
  FileDown,
  LoaderCircle,
  PenLine,
  Save,
} from 'lucide-react';
import {
  BOOK_PAGE_SIZES,
  COVER_THEMES,
  WRITER_PAGE_LAYOUT,
  DEFAULT_BOOK_PAGE_SIZE,
  DEFAULT_COVER_COLOR,
  DEFAULT_LINE_HEIGHT,
  DEFAULT_PARAGRAPH_SPACING,
  MAX_LINE_HEIGHT,
  MAX_PARAGRAPH_SPACING,
  MIN_LINE_HEIGHT,
  MIN_PARAGRAPH_SPACING,
  type BookDetail,
  type BookPageSize,
  type CoverColor,
  type LineHeightValue,
  type ParagraphSpacingValue,
} from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { countWords, formatNumber, readingMinutes } from '../lib/format';
import { libraryHref } from '../lib/libraryRoutes';
import { loadWriterAnimations, saveWriterAnimations } from '../lib/writerPrefs';
import { useToast } from '../hooks/useToast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useWriterPagination } from '../hooks/useWriterPagination';
import { BookCover, type CoverBook } from '../components/BookCover';
import { EditorToolbar } from '../components/EditorToolbar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SpacingControl } from '../components/SpacingControl';
import { ExportDialog } from '../components/ExportDialog';

export default function WriterPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const initialLibraryId = searchParams.get('library');
  const gateLibraryHref = libraryHref(initialLibraryId);
  const [initialBook, setInitialBook] = useState<BookDetail | null | undefined>(
    id ? undefined : null,
  );
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;

    if (!id) {
      setInitialBook(null);
      setLoadError('');
      return;
    }

    setInitialBook(undefined);
    setLoadError('');

    void api
      .getBook(id)
      .then((book) => {
        if (!active) return;
        if (book.kind !== 'written') {
          setLoadError('Bu bir PDF kitap. Burada yalnızca kendi yazdıklarını düzenleyebilirsin.');
          setInitialBook(null);
          return;
        }
        setInitialBook(book);
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(errorMessage(error));
        setInitialBook(null);
      });

    return () => {
      active = false;
    };
  }, [id]);

  useDocumentTitle(
    initialBook?.title ? `${initialBook.title} — Kitaplık` : 'Yeni kitap — Kitaplık',
  );

  if (initialBook === undefined) {
    return (
      <div className="writer-gate">
        <div className="writer-gate__card" role="status" aria-live="polite">
          <LoaderCircle size={30} className="spin" aria-hidden="true" />
          <h1>Kitabın hazırlanıyor…</h1>
          <p>Sayfalar senin için hazırlanıyor.</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="writer-gate">
        <div className="writer-gate__card" role="alert">
          <span className="writer-gate__icon">
            <CircleAlert size={28} aria-hidden="true" />
          </span>
          <h1>Bu kitap düzenlenemedi</h1>
          <p>{loadError}</p>
          <div className="writer-gate__actions">
            <Link to={gateLibraryHref} className="btn btn--primary">
              <ArrowLeft size={16} aria-hidden="true" />
              Kitaplığa dön
            </Link>
            <Link to="/write" className="btn btn--soft">
              <PenLine size={16} aria-hidden="true" />
              Yeni kitap yaz
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <WriterWorkspace
      key={initialBook?.id ?? 'new'}
      initialBook={initialBook}
      initialLibraryId={initialLibraryId}
    />
  );
}

interface WriterPageFrame {
  pageWidth: number;
  pageHeight: number;
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  contentMarginTop: number;
  contentMarginBottom: number;
  fitted: boolean;
}

function getWriterPageFrame(pageSize: BookPageSize, availableWidth: number): WriterPageFrame {
  const page = BOOK_PAGE_SIZES[pageSize];
  const width =
    availableWidth > 0
      ? Math.min(page.pageWidth, Math.max(240, Math.floor(availableWidth - 8)))
      : page.pageWidth;
  const scale = width / page.pageWidth;
  const scaled = (value: number) => Math.round(value * scale);

  return {
    pageWidth: width,
    pageHeight: scaled(page.pageHeight),
    marginTop: scaled(page.marginTop),
    marginBottom: scaled(page.marginBottom),
    marginLeft: scaled(page.marginLeft),
    marginRight: scaled(page.marginRight),
    contentMarginTop: Math.max(4, scaled(WRITER_PAGE_LAYOUT.contentMarginTop)),
    contentMarginBottom: Math.max(4, scaled(WRITER_PAGE_LAYOUT.contentMarginBottom)),
    fitted: width < page.pageWidth,
  };
}

function writerFrameKey(frame: WriterPageFrame): string {
  return [
    frame.pageWidth,
    frame.pageHeight,
    frame.marginTop,
    frame.marginBottom,
    frame.marginLeft,
    frame.marginRight,
    frame.contentMarginTop,
    frame.contentMarginBottom,
  ].join(':');
}

function WriterWorkspace({
  initialBook,
  initialLibraryId,
}: {
  initialBook: BookDetail | null;
  initialLibraryId: string | null;
}) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const titleRef = useRef<HTMLInputElement>(null);
  const pagesStageRef = useRef<HTMLDivElement>(null);
  const revisionRef = useRef(0);
  const appliedFrameRef = useRef(
    writerFrameKey(getWriterPageFrame(initialBook?.pageSize ?? DEFAULT_BOOK_PAGE_SIZE, 0)),
  );

  const [bookId, setBookId] = useState<string | null>(initialBook?.id ?? null);
  const [libraryId, setLibraryId] = useState<string | null>(
    initialBook?.libraryId ?? initialLibraryId,
  );
  const [title, setTitle] = useState(initialBook?.title ?? '');
  const [author, setAuthor] = useState(initialBook?.author ?? '');
  const [coverColor, setCoverColor] = useState<CoverColor>(
    initialBook?.coverColor ?? DEFAULT_COVER_COLOR,
  );
  const [lineHeight, setLineHeight] = useState<LineHeightValue>(
    initialBook?.lineHeight ?? DEFAULT_LINE_HEIGHT,
  );
  const [paragraphSpacing, setParagraphSpacing] = useState<ParagraphSpacingValue>(
    initialBook?.paragraphSpacing ?? DEFAULT_PARAGRAPH_SPACING,
  );
  const [pageSize, setPageSize] = useState<BookPageSize>(
    initialBook?.pageSize ?? DEFAULT_BOOK_PAGE_SIZE,
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(
    initialBook ? new Date(initialBook.updatedAt) : null,
  );
  const [titleError, setTitleError] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportBookId, setExportBookId] = useState<string | null>(null);
  const [animationsEnabled, setAnimationsEnabled] = useState<boolean>(() =>
    loadWriterAnimations(),
  );
  const [editorFocused, setEditorFocused] = useState(false);
  const [revealPages, setRevealPages] = useState(true);
  const [stageWidth, setStageWidth] = useState(0);

  const pageFrame = useMemo(() => getWriterPageFrame(pageSize, stageWidth), [pageSize, stageWidth]);

  const touch = useCallback(() => {
    revisionRef.current += 1;
    setDirty(true);
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: false,
        code: false,
        codeBlock: false,
      }),
      TextStyle,
      Color.configure({ types: ['textStyle'] }),
      FontFamily.configure({ types: ['textStyle'] }),
      FontSize,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Highlight.configure({ multicolor: true }),
      Placeholder.configure({ placeholder: 'İlk cümleni buraya yaz…' }),
      PaginationPlus.configure({
        ...BOOK_PAGE_SIZES[initialBook?.pageSize ?? DEFAULT_BOOK_PAGE_SIZE],
        pageGap: WRITER_PAGE_LAYOUT.pageGap,
        contentMarginTop: WRITER_PAGE_LAYOUT.contentMarginTop,
        contentMarginBottom: WRITER_PAGE_LAYOUT.contentMarginBottom,
        pageBreakBackground: WRITER_PAGE_LAYOUT.gapBackground,
        pageGapBorderColor: 'rgba(63, 45, 28, 0.12)',
        footerRight: 'Sayfa {page}',
      }),
    ],
    content: initialBook?.content ?? '',
    editorProps: {
      attributes: {
        class: 'prose writer-editor',
        spellcheck: 'true',
        'aria-label': 'Kitap metni',
      },
    },
    onUpdate: () => touch(),
    onFocus: () => setEditorFocused(true),
    onBlur: () => setEditorFocused(false),
  });

  const {
    pageCount,
    currentPage,
    pageField,
    setPageField,
    pageInputRef,
    jumpToPage,
    commitPageField,
  } = useWriterPagination(editor);

  useEffect(() => {
    if (!initialBook) titleRef.current?.focus();
  }, [initialBook]);

  useEffect(() => {
    if (!revealPages) return;
    const timer = window.setTimeout(() => setRevealPages(false), 760);
    return () => window.clearTimeout(timer);
  }, [revealPages]);

  useEffect(() => {
    setRevealPages(true);
  }, [pageSize]);

  useEffect(() => {
    if (!editor) return;
    const key = writerFrameKey(pageFrame);
    if (appliedFrameRef.current === key) return;
    appliedFrameRef.current = key;

    editor.commands.updatePageSize({
      pageWidth: pageFrame.pageWidth,
      pageHeight: pageFrame.pageHeight,
      marginTop: pageFrame.marginTop,
      marginBottom: pageFrame.marginBottom,
      marginLeft: pageFrame.marginLeft,
      marginRight: pageFrame.marginRight,
    });
    editor.commands.updateContentMargins({
      top: pageFrame.contentMarginTop,
      bottom: pageFrame.contentMarginBottom,
    });

    // The pagination extension reads its storage during the next transaction,
    // so dispatch an empty one to apply a size change immediately. Repeat after
    // layout settles so late font metrics cannot leave a stale page count.
    const refresh = () => {
      try {
        editor.view.dispatch(editor.state.tr);
      } catch {
        // The editor view may not be mounted yet.
      }
    };
    refresh();
    const timers = [window.setTimeout(refresh, 120), window.setTimeout(refresh, 450)];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [editor, pageFrame]);

  useEffect(() => {
    const element = pagesStageRef.current;
    if (!element) return;

    let frame = 0;
    const update = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setStageWidth(element.clientWidth);
      });
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // The page-break plugin measures the DOM when it receives a transaction.
  // Fonts and layout can settle after the editor is created, so nudge it once
  // more when webfonts are ready to ensure a loaded book paginates correctly.
  useEffect(() => {
    if (!editor) return;
    let cancelled = false;
    const timers: number[] = [];
    const refresh = () => {
      if (cancelled) return;
      try {
        editor.view.dispatch(editor.state.tr);
      } catch {
        // The editor view may not be mounted yet.
      }
    };
    const schedule = () => {
      requestAnimationFrame(refresh);
      timers.push(window.setTimeout(refresh, 150));
      timers.push(window.setTimeout(refresh, 500));
    };

    if (document.fonts?.status === 'loaded') {
      schedule();
    } else if (document.fonts) {
      document.fonts.ready.then(schedule).catch(schedule);
      timers.push(window.setTimeout(refresh, 900));
    } else {
      schedule();
    }

    return () => {
      cancelled = true;
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [editor]);

  useEffect(() => {
    if (!dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  const save = useCallback(async (): Promise<BookDetail | null> => {
    if (!editor || saving) return null;

    const nextTitle = title.trim();
    if (!nextTitle) {
      setTitleError(true);
      titleRef.current?.focus();
      notify('Kitabına bir isim vermeden rafa koyamayız.', 'error');
      return null;
    }

    const savedRevision = revisionRef.current;
    setSaving(true);

    try {
      const content = editor.getHTML();
      const nextAuthor = author.trim();

      let savedBook: BookDetail;

      if (bookId) {
        const updated = await api.updateBook(bookId, {
          title: nextTitle,
          author: nextAuthor,
          content,
          coverColor,
          lineHeight,
          paragraphSpacing,
          pageSize,
        });
        setSavedAt(new Date(updated.updatedAt));
        if (revisionRef.current === savedRevision) setDirty(false);
        savedBook = updated;
        notify('Kitabın kaydedildi.', 'success');
      } else {
        const created = await api.createBook({
          title: nextTitle,
          author: nextAuthor,
          content,
          coverColor,
          lineHeight,
          paragraphSpacing,
          pageSize,
          libraryId: libraryId ?? undefined,
        });
        setBookId(created.id);
        setLibraryId(created.libraryId);
        setSavedAt(new Date(created.updatedAt));
        if (revisionRef.current === savedRevision) setDirty(false);
        savedBook = created;
        window.history.replaceState(window.history.state, '', `/write/${created.id}`);
        notify('Kitabın rafa eklendi.', 'success');
      }

      setTitleError(false);
      document.title = `${nextTitle} — Kitaplık`;
      return savedBook;
    } catch (error) {
      notify(errorMessage(error), 'error');
      return null;
    } finally {
      setSaving(false);
    }
  }, [
    author,
    bookId,
    coverColor,
    editor,
    libraryId,
    lineHeight,
    notify,
    pageSize,
    paragraphSpacing,
    saving,
    title,
  ]);

  const openExport = async () => {
    if (!editor || saving) return;
    let targetId = bookId;
    if (!targetId || dirty) {
      const saved = await save();
      if (!saved) return;
      targetId = saved.id;
    }
    setExportBookId(targetId);
    setExportOpen(true);
  };

  const handleToggleAnimations = () => {
    const next = !animationsEnabled;
    setAnimationsEnabled(next);
    saveWriterAnimations(next);
    if (next) setRevealPages(true);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [save]);

  const handleBackClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (dirty) {
      event.preventDefault();
      setExitOpen(true);
    }
  };

  const backHref = libraryHref(libraryId);

  const previewBook: CoverBook = {
    kind: 'written',
    title: title.trim() || 'Kitabının adı',
    author: author.trim() || 'Yazar adı',
    coverColor,
    coverUrl: null,
  };

  const savingState = saving
    ? 'saving'
    : dirty
      ? 'dirty'
      : savedAt
        ? 'saved'
        : 'draft';

  return (
    <div className={`writer-page ${animationsEnabled ? 'writer-page--animated' : ''}`}>
      <header className="writer-top">
        <div className="writer-top__inner">
          <div className="writer-top__left">
            <Link to={backHref} className="writer-back" onClick={handleBackClick}>
              <ArrowLeft size={18} aria-hidden="true" />
              <span>Kitaplık</span>
            </Link>
            <span className="writer-top__divider" aria-hidden="true" />
            <span className="writer-top__label">
              {bookId ? 'Kitabını düzenle' : 'Yeni kitap'}
            </span>
          </div>

          <div className="writer-top__right">
            <span className={`save-state save-state--${savingState}`} aria-live="polite">
              {savingState === 'saving' && (
                <>
                  <LoaderCircle size={14} className="spin" aria-hidden="true" />
                  Kaydediliyor…
                </>
              )}
              {savingState === 'dirty' && (
                <>
                  <CircleDot size={13} aria-hidden="true" />
                  Kaydedilmedi
                </>
              )}
              {savingState === 'saved' && (
                <>
                  <CircleCheck size={14} aria-hidden="true" />
                  Kaydedildi
                </>
              )}
              {savingState === 'draft' && (
                <>
                  <CircleDot size={13} aria-hidden="true" />
                  Taslak
                </>
              )}
            </span>

            <button
              type="button"
              className="btn btn--soft writer-export"
              onClick={() => void openExport()}
              disabled={saving || !editor}
              title="PDF olarak dışa aktar"
            >
              <FileDown size={15} aria-hidden="true" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              className="btn btn--primary writer-save"
              onClick={() => void save()}
              disabled={saving || !editor}
            >
              {saving ? (
                <LoaderCircle size={16} className="spin" aria-hidden="true" />
              ) : (
                <Save size={16} aria-hidden="true" />
              )}
              <span>{saving ? 'Kaydediliyor…' : bookId ? 'Kaydet' : 'Rafa Koy'}</span>
            </button>
          </div>
        </div>
      </header>

      <div className="writer-layout">
        <main className="writer-main">
          {editor ? (
            <EditorToolbar editor={editor} />
          ) : (
            <div className="editor-toolbar editor-toolbar--loading" aria-hidden="true" />
          )}

          <div className="writer-book-head">
            <input
              ref={titleRef}
              className={`writer-title ${titleError ? 'has-error' : ''}`}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (titleError) setTitleError(false);
                touch();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  editor?.commands.focus('start');
                }
              }}
              placeholder="Kitabına bir ad ver…"
              aria-label="Kitap adı"
              aria-invalid={titleError}
              maxLength={180}
              autoComplete="off"
            />
            {titleError && (
              <p className="writer-title-error" role="alert">
                Kitabına bir isim vermeden rafa koyamayız.
              </p>
            )}

            <input
              className="writer-author"
              value={author}
              onChange={(event) => {
                setAuthor(event.target.value);
                touch();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  editor?.commands.focus('start');
                }
              }}
              placeholder="Yazar adı (isteğe bağlı)"
              aria-label="Yazar adı"
              maxLength={120}
              autoComplete="off"
            />

            <svg
              className="writer-ornament"
              viewBox="0 0 56 14"
              fill="none"
              aria-hidden="true"
            >
              <path d="M25 2l3 5-3 5-3-5 3-5Z" fill="currentColor" />
              <path d="M2 7h18M36 7h18" stroke="currentColor" strokeWidth="1" opacity=".7" />
              <circle cx="22" cy="7" r="1.2" fill="currentColor" />
              <circle cx="34" cy="7" r="1.2" fill="currentColor" />
            </svg>
          </div>

          <div
            ref={pagesStageRef}
            className={`writer-pages-stage ${
              animationsEnabled && revealPages ? 'is-revealing' : ''
            }`}
          >
            {editor ? (
              <div
                className="writer-editor-wrap"
                style={
                  {
                    lineHeight,
                    '--paragraph-gap': `${paragraphSpacing}em`,
                  } as CSSProperties
                }
              >
                <EditorContent editor={editor} />
              </div>
            ) : (
              <div className="writer-editor-loading" aria-hidden="true" />
            )}
          </div>

          {editor && pageCount > 1 && (
            <div className="writer-page-nav" role="group" aria-label="Sayfa gezgini">
              <span
                className={`writer-page-nav__quill ${editorFocused ? 'is-writing' : ''}`}
                aria-hidden="true"
              >
                <Feather size={15} />
              </span>
              <button
                type="button"
                className="writer-page-nav__btn"
                onClick={() => jumpToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                aria-label="Önceki sayfa"
                title="Önceki sayfa"
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <label className="writer-page-nav__field">
                <span className="sr-only">Sayfa numarası</span>
                <input
                  ref={pageInputRef}
                  type="text"
                  inputMode="numeric"
                  value={pageField}
                  onChange={(event) =>
                    setPageField(event.target.value.replace(/[^\d]/g, '').slice(0, 5))
                  }
                  onFocus={(event) => event.currentTarget.select()}
                  onBlur={commitPageField}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      commitPageField();
                      event.currentTarget.blur();
                    } else if (event.key === 'Escape') {
                      setPageField(String(currentPage));
                      event.currentTarget.blur();
                    }
                  }}
                  aria-label={`Sayfa numarası, toplam ${pageCount}`}
                />
              </label>
              <span className="writer-page-nav__total">/ {pageCount}</span>
              <button
                type="button"
                className="writer-page-nav__btn"
                onClick={() => jumpToPage(currentPage + 1)}
                disabled={currentPage >= pageCount}
                aria-label="Sonraki sayfa"
                title="Sonraki sayfa"
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          )}

          {editor && <EditorFooter editor={editor} />}
        </main>

        <aside className="writer-aside" aria-label="Kitap ayarları">
          <div className="cover-preview">
            <p className="aside-label">Kapak</p>
            <div className="cover-preview__book">
              <BookCover book={previewBook} />
            </div>
            <p className="aside-hint">Rafındaki görünüm</p>
          </div>

          <div className="cover-themes">
            <h2>Kapak rengi</h2>
            <div className="cover-theme-grid">
              {COVER_THEMES.map((theme) => {
                const active = coverColor === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    className={`cover-theme ${active ? 'is-active' : ''}`}
                    onClick={() => {
                      if (theme.id === coverColor) return;
                      setCoverColor(theme.id);
                      touch();
                    }}
                    aria-pressed={active}
                    title={theme.label}
                  >
                    <span
                      className="cover-theme__swatch"
                      style={
                        {
                          '--swatch-bg': theme.background,
                          '--swatch-ink': theme.ink,
                        } as CSSProperties
                      }
                      aria-hidden="true"
                    >
                      Aa
                    </span>
                    <span className="cover-theme__name">{theme.label}</span>
                    {active && <Check size={15} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="page-size-settings">
            <div className="page-size-settings__head">
              <h2>Sayfa boyutu</h2>
              <span className="page-size-settings__count">{pageCount} sayfa</span>
            </div>
            <div className="page-size-options" role="group" aria-label="Sayfa boyutu">
              {(Object.keys(BOOK_PAGE_SIZES) as BookPageSize[]).map((size) => {
                const option = BOOK_PAGE_SIZES[size];
                const active = pageSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    className={`page-size-option ${active ? 'is-active' : ''}`}
                    onClick={() => {
                      if (active) return;
                      setPageSize(size);
                      touch();
                    }}
                    aria-pressed={active}
                    title={`${option.label} · ${option.description}`}
                  >
                    <span
                      className="page-size-option__sheet"
                      style={{
                        width: size === 'A4' ? 28 : 22,
                        aspectRatio: `${option.pageWidth} / ${option.pageHeight}`,
                      }}
                      aria-hidden="true"
                    />
                    <span className="page-size-option__text">
                      <strong>{option.label}</strong>
                      <small>{option.description}</small>
                    </span>
                    {active && <Check size={15} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
            {pageFrame.fitted && (
              <p className="page-size-settings__note">
                Sayfalar ekrana sığdırıldı. PDF gerçek{' '}
                {BOOK_PAGE_SIZES[pageSize].label} boyutunda dışa aktarılır.
              </p>
            )}
          </div>

          <div className="spacing-settings">
            <SpacingControl
              label="Satır aralığı"
              value={lineHeight}
              min={MIN_LINE_HEIGHT}
              max={MAX_LINE_HEIGHT}
              step={0.01}
              defaultValue={DEFAULT_LINE_HEIGHT}
              onChange={(value) => {
                if (value === lineHeight) return;
                setLineHeight(value);
                touch();
              }}
            />
            <SpacingControl
              label="Paragraf aralığı"
              value={paragraphSpacing}
              min={MIN_PARAGRAPH_SPACING}
              max={MAX_PARAGRAPH_SPACING}
              step={0.01}
              defaultValue={DEFAULT_PARAGRAPH_SPACING}
              unit="em"
              onChange={(value) => {
                if (value === paragraphSpacing) return;
                setParagraphSpacing(value);
                touch();
              }}
            />
          </div>

          <div className="writer-effects">
            <div className="writer-effects__copy">
              <strong>Yazma animasyonları</strong>
              <small>Sayfa ve mürekkep efektleri</small>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={animationsEnabled}
              aria-label="Yazma animasyonlarını aç veya kapat"
              className={`writer-effects__switch ${animationsEnabled ? 'is-on' : ''}`}
              onClick={handleToggleAnimations}
            >
              <span aria-hidden="true" />
            </button>
          </div>
        </aside>
      </div>

      <ExportDialog
        open={exportOpen}
        bookId={exportBookId}
        title={title}
        pageSize={pageSize}
        onClose={() => {
          setExportOpen(false);
          setExportBookId(null);
        }}
      />

      <ConfirmDialog
        open={exitOpen}
        title="Kaydedilmemiş değişiklikler var"
        description="Yazdıkların henüz kaydedilmedi. Bu sayfadan çıkarsan son değişiklikler kaybolur."
        confirmLabel="Kaydetmeden çık"
        cancelLabel="Yazmaya devam et"
        tone="danger"
        onCancel={() => setExitOpen(false)}
        onConfirm={() => {
          setExitOpen(false);
          setDirty(false);
          navigate(backHref);
        }}
      />
    </div>
  );
}

function EditorFooter({ editor }: { editor: Editor }) {
  const stats = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const words = countWords(current.state.doc.textContent);
      return { words, minutes: readingMinutes(words) };
    },
  });

  return (
    <div className="writer-underbar">
      <span>
        {stats.words === 0
          ? 'Henüz kelime yok'
          : `${formatNumber(stats.words)} kelime · ${stats.minutes} dk okuma`}
      </span>
      <span className="writer-underbar__hint">
        <kbd>Ctrl</kbd>
        <span>+</span>
        <kbd>S</kbd>
        <span>ile kaydet</span>
      </span>
    </div>
  );
}
