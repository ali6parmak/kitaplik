import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { Link, useBlocker, useParams, useSearchParams } from 'react-router-dom';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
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
import { clearNewBookDraft, loadNewBookDraft, saveNewBookDraft } from '../lib/writerDraft';
import {
  clampWriterZoom,
  getWriterFitScale,
  getWriterPageFrame,
  writerFrameKey,
} from '../lib/writerLayout';
import { createBookTextExtensions } from '../lib/writerExtensions';
import { useToast } from '../hooks/useToast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useWriterPagination } from '../hooks/useWriterPagination';
import { BookCover, type CoverBook } from '../components/BookCover';
import { EditorToolbar } from '../components/EditorToolbar';
import { UnsavedChangesDialog } from '../components/UnsavedChangesDialog';
import { SpacingControl } from '../components/SpacingControl';
import { ExportDialog } from '../components/ExportDialog';
import { ThemePicker } from '../components/ThemePicker';
import { PageZoomControls } from '../components/PageZoomControls';
import { t } from '../lib/i18n';
import { isLocalAppRuntime } from '../lib/runtime';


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
        if (book.format !== 'written') {
          setLoadError(t("Bu bir PDF kitap. Burada yalnızca kendi yazdıklarını düzenleyebilirsin."));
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
    initialBook?.title ? `${initialBook.title} — Kitaplık` : t("Yeni kitap — Kitaplık"),
  );

  if (initialBook === undefined) {
    return (
      <div className="writer-gate">
        <div className="writer-gate__card" role="status" aria-live="polite">
          <LoaderCircle size={30} className="spin" aria-hidden="true" />
          <h1>{t("Kitabın hazırlanıyor…")}</h1>
          <p>{t("Sayfalar senin için hazırlanıyor.")}</p>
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
          <h1>{t("Bu kitap düzenlenemedi")}</h1>
          <p>{loadError}</p>
          <div className="writer-gate__actions">
            <Link to={gateLibraryHref} className="btn btn--primary">
              <ArrowLeft size={16} aria-hidden="true" />
              {t("Kitaplığa dön")}
            </Link>
            <Link to="/write" className="btn btn--soft">
              <PenLine size={16} aria-hidden="true" />
              {t("Yeni kitap yaz")}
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

function WriterWorkspace({
  initialBook,
  initialLibraryId,
}: {
  initialBook: BookDetail | null;
  initialLibraryId: string | null;
}) {
  const { notify } = useToast();
  const titleRef = useRef<HTMLInputElement>(null);
  const pagesStageRef = useRef<HTMLDivElement>(null);
  const scaledEditorRef = useRef<HTMLDivElement>(null);
  const revisionRef = useRef(0);
  const savingRef = useRef(false);
  const lastFailedRevisionRef = useRef<number | null>(null);
  const draftNotifiedRef = useRef(false);
  const [initialDraft] = useState(() => (initialBook ? null : loadNewBookDraft()));
  const appliedFrameRef = useRef(
    writerFrameKey(
      getWriterPageFrame(
        initialBook?.pageSize ?? initialDraft?.pageSize ?? DEFAULT_BOOK_PAGE_SIZE,
      ),
    ),
  );

  const [bookId, setBookId] = useState<string | null>(initialBook?.id ?? null);
  const [libraryId, setLibraryId] = useState<string | null>(
    initialBook?.libraryId ?? initialLibraryId,
  );
  const [title, setTitle] = useState(initialDraft?.title ?? initialBook?.title ?? '');
  const [author, setAuthor] = useState(initialDraft?.author ?? initialBook?.author ?? '');
  const [coverColor, setCoverColor] = useState<CoverColor>(
    initialDraft?.coverColor ?? initialBook?.coverColor ?? DEFAULT_COVER_COLOR,
  );
  const [lineHeight, setLineHeight] = useState<LineHeightValue>(
    initialDraft?.lineHeight ?? initialBook?.lineHeight ?? DEFAULT_LINE_HEIGHT,
  );
  const [paragraphSpacing, setParagraphSpacing] = useState<ParagraphSpacingValue>(
    initialDraft?.paragraphSpacing ?? initialBook?.paragraphSpacing ?? DEFAULT_PARAGRAPH_SPACING,
  );
  const [pageSize, setPageSize] = useState<BookPageSize>(
    initialDraft?.pageSize ?? initialBook?.pageSize ?? DEFAULT_BOOK_PAGE_SIZE,
  );
  const [dirty, setDirty] = useState(Boolean(initialDraft));
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(
    initialBook ? new Date(initialBook.updatedAt) : null,
  );
  const [titleError, setTitleError] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportBookId, setExportBookId] = useState<string | null>(null);
  const [stageWidth, setStageWidth] = useState(0);
  const [editorHeight, setEditorHeight] = useState(0);
  const [zoom, setZoom] = useState(1);
  const revisionTimerRef = useRef<number | null>(null);

  const pageFrame = useMemo(() => getWriterPageFrame(pageSize), [pageSize]);
  const fitScale = getWriterFitScale(stageWidth, pageFrame.pageWidth);
  const pageScale = Math.min(2.5, Math.max(0.25, fitScale * zoom));
  const pageFitted = fitScale < 0.999;

  const blocker = useBlocker(dirty);

  const touch = useCallback(() => {
    revisionRef.current += 1;
    setDirty(true);
    setSaveError(null);
    if (revisionTimerRef.current !== null) return;
    // Re-rendering the whole writer on every keystroke is unnecessary work
    // for WebKitGTK; coalesce revision/autosave updates while still marking
    // the document dirty immediately.
    revisionTimerRef.current = window.setTimeout(() => {
      revisionTimerRef.current = null;
      setRevision(revisionRef.current);
    }, 120);
  }, []);

  useEffect(
    () => () => {
      if (revisionTimerRef.current !== null) {
        window.clearTimeout(revisionTimerRef.current);
        revisionTimerRef.current = null;
      }
    },
    [],
  );

  const editor = useEditor({
    extensions: [
      ...createBookTextExtensions(),
      Placeholder.configure({ placeholder: t("İlk cümleni buraya yaz…") }),
      PaginationPlus.configure({
        ...BOOK_PAGE_SIZES[pageSize],
        pageGap: WRITER_PAGE_LAYOUT.pageGap,
        contentMarginTop: WRITER_PAGE_LAYOUT.contentMarginTop,
        contentMarginBottom: WRITER_PAGE_LAYOUT.contentMarginBottom,
        pageBreakBackground: 'var(--page-gap-background)',
        pageGapBorderColor: 'var(--line)',
        footerRight: t("Sayfa {page}"),
      }),
    ],
    content: initialDraft?.content ?? initialBook?.content ?? '',
    editorProps: {
      attributes: {
        class: 'prose writer-editor',
        spellcheck: 'true',
        'aria-label': t("Kitap metni"),
      },
    },
    onUpdate: () => touch(),
  });

  // Clicking the empty first paragraph can focus ProseMirror without creating
  // a DOM caret, so the first keystroke is ignored. After a click, verify the
  // browser selection is inside the editor and place it from the pointer
  // position when needed.
  const ensureCaretAfterClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (!editor) return;
      const { clientX, clientY } = event;
      window.requestAnimationFrame(() => {
        const dom = editor.view.dom;
        if (document.activeElement !== dom) return;
        const selection = window.getSelection();
        const anchor = selection?.anchorNode;
        if (
          selection &&
          selection.rangeCount > 0 &&
          anchor &&
          anchor !== dom &&
          dom.contains(anchor)
        ) {
          return;
        }
        const coords = editor.view.posAtCoords({ left: clientX, top: clientY });
        if (coords) {
          editor.chain().focus().setTextSelection(coords.pos).run();
        } else {
          editor.commands.focus('start');
        }
      });
    },
    [editor],
  );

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
    if (!initialBook && !initialDraft?.title.trim()) titleRef.current?.focus();
  }, [initialBook, initialDraft]);

  useEffect(() => {
    if (!initialDraft || draftNotifiedRef.current) return;
    draftNotifiedRef.current = true;
    notify(t("Kaydedilmemiş taslağın geri yüklendi."), 'info');
  }, [initialDraft, notify]);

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

  // The editor is laid out at its true paper width and then scaled down with
  // CSS. Keep the viewport in normal flow at the scaled height so scrolling
  // and pagination use the visible size of the page stack.
  useEffect(() => {
    const element = scaledEditorRef.current;
    if (!element) return;
    let frame = 0;
    const update = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setEditorHeight(element.scrollHeight);
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [editor, pageSize]);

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

  const save = useCallback(
    async (options?: { silent?: boolean; keepDirty?: boolean }): Promise<BookDetail | null> => {
      if (!editor || savingRef.current) return null;

      const nextTitle = title.trim();
      if (!nextTitle) {
        setTitleError(true);
        titleRef.current?.focus();
        if (!options?.silent) {
          notify(t("Kitabına bir isim vermeden rafa koyamayız."), 'error');
        }
        return null;
      }

      const savedRevision = revisionRef.current;
      savingRef.current = true;
      setSaving(true);
      setSaveError(null);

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
          if (revisionRef.current === savedRevision && !options?.keepDirty) setDirty(false);
          savedBook = updated;
          if (!options?.silent) notify(t("Kitabın kaydedildi."), 'success');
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
          if (revisionRef.current === savedRevision && !options?.keepDirty) setDirty(false);
          savedBook = created;
          window.history.replaceState(
            window.history.state,
            '',
            isLocalAppRuntime()
              ? `#/write/${created.id}`
              : `/write/${created.id}`,
          );
          if (!options?.silent) notify(t("Kitabın rafa eklendi."), 'success');
        }

        clearNewBookDraft();
        lastFailedRevisionRef.current = null;
        setTitleError(false);
        document.title = `${nextTitle} — Kitaplık`;
        return savedBook;
      } catch (error) {
        const message = errorMessage(error);
        setSaveError(message);
        if (options?.silent) {
          // Do not retry the same failing revision in a tight loop; the next
          // edit or a manual save will try again.
          lastFailedRevisionRef.current = savedRevision;
        } else {
          notify(message, 'error');
        }
        return null;
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    [
      author,
      bookId,
      coverColor,
      editor,
      libraryId,
      lineHeight,
      notify,
      pageSize,
      paragraphSpacing,
      title,
    ],
  );

  // Autosave existing books and titled drafts after a short pause in typing.
  useEffect(() => {
    if (!editor || !dirty || saving) return;
    if (!title.trim()) return;
    if (lastFailedRevisionRef.current === revision) return;

    const timer = window.setTimeout(() => {
      void save({ silent: true });
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [dirty, editor, revision, save, saving, title]);

  // Until a new book has a title (and can be saved on the server), keep a
  // local draft so a reload or accidental tab close never loses the writing.
  useEffect(() => {
    if (bookId || !editor || !dirty) return;
    const timer = window.setTimeout(() => {
      saveNewBookDraft({
        title,
        author,
        content: editor.getHTML(),
        coverColor,
        lineHeight,
        paragraphSpacing,
        pageSize,
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    author,
    bookId,
    coverColor,
    dirty,
    editor,
    lineHeight,
    pageSize,
    paragraphSpacing,
    revision,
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

  const discardAndLeave = () => {
    if (blocker.state !== 'blocked') return;
    clearNewBookDraft();
    setDirty(false);
    blocker.proceed();
  };

  const saveAndLeave = () => {
    if (blocker.state !== 'blocked') return;
    // Keep the blocker engaged until the navigation is explicitly released.
    void save({ keepDirty: true }).then((saved) => {
      if (saved) blocker.proceed();
    });
  };

  const backHref = libraryHref(libraryId);

  const previewBook: CoverBook = {
    format: 'written',
    title: title.trim() || t("Kitabının adı"),
    author: author.trim() || t("Yazar adı"),
    coverColor,
    coverUrl: null,
  };

  const savingState = saving
    ? 'saving'
    : saveError
      ? 'error'
      : dirty
        ? 'dirty'
        : savedAt
          ? 'saved'
          : 'draft';

  return (
    <div className="writer-page">
      <header className="writer-top">
        <div className="writer-top__inner">
          <div className="writer-top__left">
            <Link
              to={backHref}
              className="writer-back"
              aria-label={t("Kitaplığa dön")}
            >
              <ArrowLeft size={18} aria-hidden="true" />
              <span>Kitaplık</span>
            </Link>
            <span className="writer-top__divider" aria-hidden="true" />
            <span className="writer-top__label">
              {bookId ? t("Kitabını düzenle") : t("Yeni kitap")}
            </span>
          </div>

          <div className="writer-top__right">
            <ThemePicker variant="writer" />
            <span
              className={`save-state save-state--${savingState}`}
              aria-live="polite"
              title={saveError ?? undefined}
            >
              {savingState === 'saving' && (
                <>
                  <LoaderCircle size={14} className="spin" aria-hidden="true" />
                  {t("Kaydediliyor…")}
                </>
              )}
              {savingState === 'dirty' && (
                <>
                  <CircleDot size={13} aria-hidden="true" />
                  {t("Kaydedilmedi")}
                </>
              )}
              {savingState === 'error' && (
                <>
                  <CircleAlert size={13} aria-hidden="true" />
                  {t("Kaydedilemedi")}
                </>
              )}
              {savingState === 'saved' && (
                <>
                  <CircleCheck size={14} aria-hidden="true" />
                  {t("Kaydedildi")}
                </>
              )}
              {savingState === 'draft' && (
                <>
                  <CircleDot size={13} aria-hidden="true" />
                  {t("Taslak")}
                </>
              )}
            </span>

            <button
              type="button"
              className="btn btn--soft writer-export"
              onClick={() => void openExport()}
              disabled={saving || !editor}
              title={t("PDF olarak dışa aktar")}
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
              <span>{saving ? t("Kaydediliyor…") : bookId ? t("Kaydet") : t("Rafa Koy")}</span>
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
              placeholder={t("Kitabına bir ad ver…")}
              aria-label={t("Kitap adı")}
              aria-invalid={titleError}
              maxLength={180}
              autoComplete="off"
            />
            {titleError && (
              <p className="writer-title-error" role="alert">
                {t("Kitabına bir isim vermeden rafa koyamayız.")}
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
              placeholder={t("Yazar adı (isteğe bağlı)")}
              aria-label={t("Yazar adı")}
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

          <div ref={pagesStageRef} className="writer-pages-stage">
            {editor ? (
              <div
                className="writer-editor-viewport"
                style={
                  {
                    width: pageFrame.pageWidth * pageScale,
                    height: editorHeight > 0 ? editorHeight * pageScale : undefined,
                  } as CSSProperties
                }
              >
                <div
                  ref={scaledEditorRef}
                  className="writer-editor-wrap"
                  onClick={ensureCaretAfterClick}
                  style={
                    {
                      width: pageFrame.pageWidth,
                      transform: `scale(${pageScale})`,
                      lineHeight,
                      '--paragraph-gap': `${paragraphSpacing}em`,
                    } as CSSProperties
                  }
                >
                  <EditorContent editor={editor} />
                </div>
              </div>
            ) : (
              <div className="writer-editor-loading" aria-hidden="true" />
            )}
          </div>

          {editor && (pageCount > 1 || pageFitted || zoom !== 1) && (
            <div className="writer-page-nav" role="group" aria-label={t("Sayfa gezgini")}>
              <button
                type="button"
                className="writer-page-nav__btn"
                onClick={() => jumpToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                aria-label={t("Önceki sayfa")}
                title={t("Önceki sayfa")}
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <label className="writer-page-nav__field">
                <span className="sr-only">{t("Sayfa numarası")}</span>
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
                  aria-label={t("Sayfa numarası, toplam {0}", [pageCount])}
                />
              </label>
              <span className="writer-page-nav__total">/ {pageCount}</span>
              <button
                type="button"
                className="writer-page-nav__btn"
                onClick={() => jumpToPage(currentPage + 1)}
                disabled={currentPage >= pageCount}
                aria-label={t("Sonraki sayfa")}
                title={t("Sonraki sayfa")}
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
              <PageZoomControls
                zoom={zoom}
                scale={pageScale}
                onZoomChange={(value) => setZoom(clampWriterZoom(value))}
              />
            </div>
          )}

          {editor && <EditorFooter editor={editor} />}
        </main>

        <aside className="writer-aside" aria-label={t("Kitap ayarları")}>
          <div className="cover-preview">
            <p className="aside-label">{t("Kapak")}</p>
            <div className="cover-preview__book">
              <BookCover book={previewBook} />
            </div>
            <p className="aside-hint">{t("Rafındaki görünüm")}</p>
          </div>

          <div className="cover-themes">
            <h2>{t("Kapak rengi")}</h2>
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
                    title={t(theme.label)}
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
                    <span className="cover-theme__name">{t(theme.label)}</span>
                    {active && <Check size={15} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="page-size-settings">
            <div className="page-size-settings__head">
              <h2>{t("Sayfa boyutu")}</h2>
              <span className="page-size-settings__count">{t("{0} sayfa", [pageCount])}</span>
            </div>
            <div className="page-size-options" role="group" aria-label={t("Sayfa boyutu")}>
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
            {pageFitted && zoom === 1 && (
              <p className="page-size-settings__note">
                {t("Sayfalar görüntülenirken küçültüldü; sayfa düzeni ve sayfa sayısı değişmez. PDF gerçek")} {BOOK_PAGE_SIZES[pageSize].label} {t("boyutunda dışa aktarılır.")}
              </p>
            )}
          </div>

          <div className="spacing-settings">
            <SpacingControl
              label={t("Satır aralığı")}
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
              label={t("Paragraf aralığı")}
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

      <UnsavedChangesDialog
        open={blocker.state === 'blocked'}
        saving={saving}
        onCancel={() => {
          if (blocker.state === 'blocked') blocker.reset();
        }}
        onDiscard={discardAndLeave}
        onSaveAndExit={saveAndLeave}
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
          ? t("Henüz kelime yok")
          : t("{0} kelime · {1} dk okuma", [formatNumber(stats.words), stats.minutes])}
      </span>
      <span className="writer-underbar__hint">
        <kbd>Ctrl</kbd>
        <span>+</span>
        <kbd>S</kbd>
        <span>{t("ile kaydet")}</span>
      </span>
    </div>
  );
}
