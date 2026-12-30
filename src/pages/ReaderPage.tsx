import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bold,
  Bookmark,
  CircleAlert,
  Crop,
  Highlighter,
  List,
  LoaderCircle,
  Pencil,
  StickyNote,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  bookFormatCoverLabel,
  isDocumentAnnotation,
  isPdfAnnotation,
  isReflowableFormat,
  type AnnotationInput,
  type AnnotationPatch,
  type BookAnnotation,
  type BookDetail,
  type DocumentAnnotationInput,
  type DocumentBookmark,
  type DocumentTocItem,
  type PdfAnnotation,
  type ReflowableDocument,
  type TrackedTerm,
} from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { libraryHref } from '../lib/libraryRoutes';
import { PdfReader, type AnnotationJumpTarget } from '../components/PdfReader';
import { ReaderAppearanceMenu } from '../components/ReaderAppearanceMenu';
import { ThemePicker } from '../components/ThemePicker';
import { NotesPanel } from '../components/NotesPanel';
import { PdfStudyPanel } from '../components/PdfStudyPanel';
import { PdfSearchBox } from '../components/PdfSearchBox';
import { DocumentSearchBox } from '../components/DocumentSearchBox';
import { DocumentStudyPanel } from '../components/DocumentStudyPanel';
import { PageBookmarksPanel } from '../components/PageBookmarksPanel';
import { TrackedTermsDialog } from '../components/TrackedTermsDialog';
import { ReaderModeMenu } from '../components/ReaderModeMenu';
import type {
  DocLocation,
  ReflowJumpTarget,
} from '../components/ReflowableReader';
import {
  loadPdfViewMode,
  savePdfViewMode,
  type PdfViewMode,
} from '../lib/readerPrefs';
import {
  clampReaderAppearanceStrength,
  loadReaderAppearanceSettings,
  loadReaderTypographySettings,
  saveReaderAppearanceMode,
  saveReaderAppearanceStrength,
  saveReaderTypographySettings,
} from '../lib/readerAppearance';
import type {
  ReaderAppearanceMode,
  ReaderTypographySettings,
} from '../../shared/readerAppearance';
import { useToast } from '../hooks/useToast';
import { t } from '../lib/i18n';


type Status = 'loading' | 'ready' | 'error';

const WrittenBookReader = lazy(() => import('../components/WrittenBookReader'));
const ReflowableReader = lazy(() =>
  import('../components/ReflowableReader').then((module) => ({
    default: module.ReflowableReader,
  })),
);
const CbzReader = lazy(() =>
  import('../components/CbzReader').then((module) => ({
    default: module.CbzReader,
  })),
);

function formatLabel(format: BookDetail['format']): string {
  return format === 'markdown'
    ? 'MARKDOWN'
    : bookFormatCoverLabel(format).replace('MD', 'MARKDOWN');
}

export default function ReaderPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { notify } = useToast();
  const [book, setBook] = useState<BookDetail | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState<PdfViewMode>(() => loadPdfViewMode());
  const [appearanceSettings, setAppearanceSettings] = useState(() =>
    loadReaderAppearanceSettings(),
  );
  const [typographySettings, setTypographySettings] = useState(() =>
    loadReaderTypographySettings(),
  );
  const [annotations, setAnnotations] = useState<BookAnnotation[]>([]);
  const [trackedTerms, setTrackedTerms] = useState<TrackedTerm[]>([]);
  const [termsOpen, setTermsOpen] = useState(false);
  const [termsSeed, setTermsSeed] = useState('');
  const [termsBusy, setTermsBusy] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [studyOpen, setStudyOpen] = useState(false);
  const [focusAnnotationId, setFocusAnnotationId] = useState<string | null>(null);
  const [jumpTarget, setJumpTarget] = useState<AnnotationJumpTarget | null>(null);
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [document, setDocument] = useState<ReflowableDocument | null>(null);
  const [documentBookmarks, setDocumentBookmarks] = useState<DocumentBookmark[]>([]);
  const [docJumpTarget, setDocJumpTarget] = useState<ReflowJumpTarget | null>(null);
  const [docLocation, setDocLocation] = useState<DocLocation | null>(null);
  const [cbzPage, setCbzPage] = useState(1);
  const [cbzJumpTarget, setCbzJumpTarget] = useState<{
    page: number;
    nonce: number;
  } | null>(null);
  const visualQuoteRef = useRef<(() => void) | null>(null);
  const jumpNonceRef = useRef(0);
  const docJumpNonceRef = useRef(0);
  const cbzJumpNonceRef = useRef(0);
  const pendingDocProgressRef = useRef<number | null>(null);
  const docProgressTimerRef = useRef<number | null>(null);
  const deepLinkHandledRef = useRef<string | null>(null);

  useDocumentTitle(book ? `${book.title} — Kitaplık` : t("Kitap — Kitaplık"));

  const loadBook = useCallback(async () => {
    if (!id) {
      setError(t("Kitap bulunamadı."));
      setStatus('error');
      return;
    }

    setStatus('loading');
    setTermsOpen(false);
    setTermsError(null);
    setNotesOpen(false);
    setStudyOpen(false);
    setFocusAnnotationId(null);
    setJumpTarget(null);
    setDocJumpTarget(null);
    setCbzJumpTarget(null);
    setPdfDocument(null);
    setPdfPage(1);
    setDocLocation(null);
    try {
      const data = await api.getBook(id);
      let loadedDocument: ReflowableDocument | null = null;
      if (isReflowableFormat(data.format)) {
        try {
          loadedDocument = await api.getDocument(id);
        } catch (documentError) {
          throw new Error(
            t("Belge içeriği yüklenemedi: {0}", [errorMessage(documentError)]),
          );
        }
      }
      setBook(data);
      setDocument(loadedDocument);
      setAnnotations(data.annotations ?? []);
      setTrackedTerms(data.trackedTerms ?? []);
      setBookmarks(data.bookmarks ?? []);
      setDocumentBookmarks(data.documentBookmarks ?? []);
      setPdfPage(data.currentPage || 1);
      setCbzPage(data.currentPage || 1);
      setError('');
      setStatus('ready');
    } catch (loadError) {
      setBook(null);
      setDocument(null);
      setAnnotations([]);
      setTrackedTerms([]);
      setBookmarks([]);
      setDocumentBookmarks([]);
      setError(errorMessage(loadError));
      setStatus('error');
    }
  }, [id]);

  useEffect(() => {
    void loadBook();
  }, [loadBook]);

  // Persist document reading progress after a pause, flushing on leave.
  useEffect(() => {
    return () => {
      if (docProgressTimerRef.current !== null) {
        window.clearTimeout(docProgressTimerRef.current);
        docProgressTimerRef.current = null;
      }
      const value = pendingDocProgressRef.current;
      pendingDocProgressRef.current = null;
      if (value !== null && id) {
        void api
          .flushBookPatch(id, { readingProgress: value })
          .catch(() => undefined);
      }
    };
  }, [id]);

  const changeViewMode = (mode: PdfViewMode) => {
    setViewMode(mode);
    savePdfViewMode(mode);
  };

  const changeAppearanceMode = useCallback((mode: ReaderAppearanceMode) => {
    setAppearanceSettings((current) => ({ ...current, mode }));
    saveReaderAppearanceMode(mode);
  }, []);

  const changeAppearanceStrength = useCallback((strength: number) => {
    const next = clampReaderAppearanceStrength(strength);
    setAppearanceSettings((current) => ({ ...current, strength: next }));
    saveReaderAppearanceStrength(next);
  }, []);

  const changeTypography = useCallback((next: ReaderTypographySettings) => {
    setTypographySettings(next);
    saveReaderTypographySettings(next);
  }, []);

  const closePanels = useCallback(() => {
    setStudyOpen(false);
    setNotesOpen(false);
    setFocusAnnotationId(null);
  }, []);

  const handleOpenVisualQuote = useCallback(() => {
    closePanels();
    if (!visualQuoteRef.current) {
      notify(t("Sayfa hazır olduğunda tekrar dene."), 'info');
      return;
    }
    visualQuoteRef.current();
  }, [closePanels, notify]);

  const handlePageCountKnown = useCallback(
    (pageCount: number) => {
      setBook((current) => {
        if (!current || current.format !== 'pdf' || current.pageCount === pageCount) {
          return current;
        }
        return { ...current, pageCount };
      });

      if (id) {
        void api.updateBook(id, { pageCount }).catch((updateError) => {
          console.warn('[kitaplik] Sayfa sayısı kaydedilemedi:', updateError);
        });
      }
    },
    [id],
  );

  const createAnnotation = useCallback(
    async (input: AnnotationInput | DocumentAnnotationInput): Promise<BookAnnotation> => {
      if (!id) throw new Error(t("Kitap bulunamadı."));
      const created = await api.createAnnotation(id, input);
      setAnnotations((current) => [...current, created]);
      return created;
    },
    [id],
  );

  const createPdfAnnotation = useCallback(
    async (input: AnnotationInput): Promise<PdfAnnotation> => {
      const created = await createAnnotation(input);
      if (!isPdfAnnotation(created)) {
        throw new Error(t("Beklenmeyen PDF kaydı."));
      }
      return created;
    },
    [createAnnotation],
  );

  const updateAnnotation = useCallback(
    async (annotationId: string, patch: AnnotationPatch): Promise<BookAnnotation> => {
      if (!id) throw new Error(t("Kitap bulunamadı."));
      const updated = await api.updateAnnotation(id, annotationId, patch);
      setAnnotations((current) =>
        current.map((annotation) => (annotation.id === updated.id ? updated : annotation)),
      );
      return updated;
    },
    [id],
  );

  const deleteAnnotation = useCallback(
    async (annotationId: string): Promise<void> => {
      if (!id) throw new Error(t("Kitap bulunamadı."));
      await api.deleteAnnotation(id, annotationId);
      setAnnotations((current) =>
        current.filter((annotation) => annotation.id !== annotationId),
      );
    },
    [id],
  );

  const openTrackedTerms = useCallback((seed = '') => {
    setTermsSeed(seed);
    setTermsError(null);
    setTermsOpen(true);
  }, []);

  const closeTrackedTerms = useCallback(() => {
    if (termsBusy) return;
    setTermsOpen(false);
    setTermsSeed('');
    setTermsError(null);
  }, [termsBusy]);

  const saveTrackedTerms = useCallback(
    async (terms: TrackedTerm[]) => {
      if (!id) return;
      setTermsBusy(true);
      setTermsError(null);
      try {
        const updated = await api.updateBook(id, { trackedTerms: terms });
        setTrackedTerms(updated.trackedTerms ?? []);
        setBook((current) =>
          current ? { ...current, trackedTerms: updated.trackedTerms ?? [] } : current,
        );
        setTermsOpen(false);
        setTermsSeed('');
      } catch (saveError) {
        setTermsError(errorMessage(saveError));
      } finally {
        setTermsBusy(false);
      }
    },
    [id],
  );

  const handleOpenAnnotation = useCallback((annotationId: string) => {
    setStudyOpen(false);
    setFocusAnnotationId(annotationId);
    setNotesOpen(true);
  }, []);

  const handleCloseNotes = useCallback(() => {
    setNotesOpen(false);
    setFocusAnnotationId(null);
  }, []);

  const handleJumpAnnotation = useCallback((annotation: BookAnnotation) => {
    setNotesOpen(false);
    setStudyOpen(false);
    setFocusAnnotationId(null);
    if (isPdfAnnotation(annotation)) {
      jumpNonceRef.current += 1;
      setJumpTarget({
        annotationId: annotation.id,
        page: annotation.page,
        nonce: jumpNonceRef.current,
      });
    } else if (isDocumentAnnotation(annotation)) {
      docJumpNonceRef.current += 1;
      setDocJumpTarget({
        annotationId: annotation.id,
        chapter: annotation.chapter,
        offset: annotation.start,
        endOffset: annotation.end,
        flash: true,
        nonce: docJumpNonceRef.current,
      });
    }
  }, []);

  const handlePdfJump = useCallback((page: number) => {
    setStudyOpen(false);
    setNotesOpen(false);
    setFocusAnnotationId(null);
    jumpNonceRef.current += 1;
    setJumpTarget({ page, nonce: jumpNonceRef.current });
  }, []);

  const handleDocumentSearchJump = useCallback(
    (chapter: number, offset: number, endOffset: number) => {
      setStudyOpen(false);
      setNotesOpen(false);
      setFocusAnnotationId(null);
      docJumpNonceRef.current += 1;
      setDocJumpTarget({
        chapter,
        offset,
        endOffset,
        flash: true,
        nonce: docJumpNonceRef.current,
      });
    },
    [],
  );

  const handleTocJump = useCallback((item: DocumentTocItem) => {
    setStudyOpen(false);
    setNotesOpen(false);
    setFocusAnnotationId(null);
    docJumpNonceRef.current += 1;
    setDocJumpTarget({
      chapter: item.chapter,
      anchor: item.anchor,
      nonce: docJumpNonceRef.current,
    });
  }, []);

  const handleDocumentBookmarkJump = useCallback((bookmark: DocumentBookmark) => {
    setStudyOpen(false);
    setNotesOpen(false);
    setFocusAnnotationId(null);
    docJumpNonceRef.current += 1;
    setDocJumpTarget({
      chapter: bookmark.chapter,
      offset: bookmark.offset,
      endOffset: bookmark.offset + 1,
      nonce: docJumpNonceRef.current,
    });
  }, []);

  const handlePageBookmarkJump = useCallback((page: number) => {
    setStudyOpen(false);
    cbzJumpNonceRef.current += 1;
    setCbzJumpTarget({ page, nonce: cbzJumpNonceRef.current });
  }, []);

  useEffect(() => {
    if (status !== 'ready' || !book) return;
    const key = searchParams.toString();
    if (!key) {
      deepLinkHandledRef.current = null;
      return;
    }
    if (deepLinkHandledRef.current === key) return;
    const annotationId = searchParams.get('annotation');
    const pageParam = searchParams.get('page');
    const chapterParam = searchParams.get('chapter');
    if (!annotationId && pageParam === null && chapterParam === null) return;
    if (book.format === 'pdf' && pdfDocument === null) return;
    deepLinkHandledRef.current = key;

    if (annotationId) {
      const annotation = annotations.find((item) => item.id === annotationId);
      if (annotation) {
        handleJumpAnnotation(annotation);
        handleOpenAnnotation(annotation.id);
      } else {
        setNotesOpen(true);
      }
      return;
    }

    if (pageParam !== null) {
      const page = Number.parseInt(pageParam, 10);
      if (Number.isFinite(page) && page >= 1) handlePdfJump(page);
      return;
    }

    if (chapterParam !== null) {
      const chapter = Number.parseInt(chapterParam, 10);
      const offset = Number.parseInt(searchParams.get('offset') ?? '0', 10);
      const end = Number.parseInt(searchParams.get('end') ?? '', 10);
      if (Number.isFinite(chapter) && chapter >= 0) {
        const start = Number.isFinite(offset) && offset >= 0 ? offset : 0;
        const endOffset = Number.isFinite(end) && end > start ? end : start + 1;
        handleDocumentSearchJump(chapter, start, endOffset);
      }
    }
  }, [
    annotations,
    book,
    handleDocumentSearchJump,
    handleJumpAnnotation,
    handleOpenAnnotation,
    handlePdfJump,
    pdfDocument,
    searchParams,
    status,
  ]);

  const toggleBookmark = useCallback(
    async (page: number) => {
      if (!id) return;
      const previous = bookmarks;
      const exists = previous.includes(page);
      const next = exists
        ? previous.filter((value) => value !== page)
        : [...previous, page].sort((a, b) => a - b);
      setBookmarks(next);
      try {
        await api.updateBook(id, { bookmarks: next });
        notify(
          exists ? t("Yer imi kaldırıldı.") : t("Sayfa {0} yer imlerine eklendi.", [page]),
          exists ? 'info' : 'success',
        );
      } catch (bookmarkError) {
        setBookmarks(previous);
        notify(errorMessage(bookmarkError), 'error');
      }
    },
    [bookmarks, id, notify],
  );

  const handleDocLocation = useCallback(
    (location: DocLocation) => {
      setDocLocation(location);
      pendingDocProgressRef.current = location.progress;
      if (docProgressTimerRef.current !== null) {
        window.clearTimeout(docProgressTimerRef.current);
      }
      docProgressTimerRef.current = window.setTimeout(() => {
        docProgressTimerRef.current = null;
        const value = pendingDocProgressRef.current;
        pendingDocProgressRef.current = null;
        if (value === null || !id) return;
        void api.updateBook(id, { readingProgress: value }).catch((saveError) => {
          console.warn('[kitaplik] Okuma ilerlemesi kaydedilemedi:', saveError);
        });
      }, 800);
    },
    [id],
  );

  const addDocumentBookmark = useCallback(async () => {
    if (!id || !docLocation) return;
    const previous = documentBookmarks;
    const bookmark: DocumentBookmark = {
      id: crypto.randomUUID(),
      chapter: docLocation.chapter,
      offset: docLocation.offset,
      label: docLocation.label || t("Bölüm {0}", [docLocation.chapter + 1]),
      createdAt: new Date().toISOString(),
    };
    const next = [...previous, bookmark].sort(
      (a, b) => a.chapter - b.chapter || a.offset - b.offset,
    );
    setDocumentBookmarks(next);
    try {
      await api.updateBook(id, { documentBookmarks: next });
      notify(t("Yer imi eklendi."), 'success');
    } catch (bookmarkError) {
      setDocumentBookmarks(previous);
      notify(errorMessage(bookmarkError), 'error');
    }
  }, [docLocation, documentBookmarks, id, notify]);

  const removeDocumentBookmark = useCallback(
    async (bookmarkId: string) => {
      if (!id) return;
      const previous = documentBookmarks;
      if (!previous.some((bookmark) => bookmark.id === bookmarkId)) return;
      const next = previous.filter((bookmark) => bookmark.id !== bookmarkId);
      setDocumentBookmarks(next);
      try {
        await api.updateBook(id, { documentBookmarks: next });
        notify(t("Yer imi kaldırıldı."), 'info');
      } catch (bookmarkError) {
        setDocumentBookmarks(previous);
        notify(errorMessage(bookmarkError), 'error');
      }
    },
    [documentBookmarks, id, notify],
  );

  if (status === 'loading') {
    return (
      <div className="reader reader--message">
        <div className="reader-message" role="status" aria-live="polite">
          <LoaderCircle size={30} className="spin" aria-hidden="true" />
          <h1>{t("Kitap açılıyor…")}</h1>
          <p>{t("İçerik senin için hazırlanıyor.")}</p>
        </div>
      </div>
    );
  }

  if (status === 'error' || !book) {
    return (
      <div className="reader reader--message">
        <div className="reader-message" role="alert">
          <span className="reader-message__icon">
            <CircleAlert size={28} aria-hidden="true" />
          </span>
          <h1>{t("Bu kitap açılamadı")}</h1>
          <p>{error || t("Kitap bulunamadı.")}</p>
          <Link to="/" className="reader-btn">
            <ArrowLeft size={16} aria-hidden="true" />
            {t("Kitaplığa dön")}
          </Link>
        </div>
      </div>
    );
  }

  const backHref = libraryHref(book.libraryId);
  const isPdf = book.format === 'pdf';
  const isCbz = book.format === 'cbz';
  const isReflowable = isReflowableFormat(book.format);
  const isEditableDocument = book.format === 'markdown' || book.format === 'txt';
  const isWritten = book.format === 'written';
  const eyebrow = formatLabel(book.format);

  return (
    <div className={`reader reader--${book.format}`}>
      <header className="reader-top">
        <Link
          to={backHref}
          className="reader-top__back"
          aria-label={t("Kitaplık")}
          title={t("Kitaplığa dön")}
        >
          <ArrowLeft size={18} aria-hidden="true" />
          <span>Kitaplık</span>
        </Link>

        <div className="reader-top__title">
          <strong>{book.title}</strong>
          {book.author && <span>{book.author}</span>}
        </div>

        <div className="reader-top__actions">
          {isPdf && (
            <PdfSearchBox
              pdfDocument={pdfDocument}
              onJumpToPage={handlePdfJump}
              onOpen={closePanels}
            />
          )}
          {isReflowable && (
            <DocumentSearchBox
              document={document}
              onJump={handleDocumentSearchJump}
              onOpen={closePanels}
            />
          )}
          {(isPdf || isCbz) && (
            <button
              type="button"
              className="reader-notes-btn reader-visual-quote-btn"
              onClick={handleOpenVisualQuote}
              aria-label={t("Görsel alıntı için bölge seç")}
              title={t("Görsel alıntı")}
            >
              <Crop size={15} aria-hidden="true" />
              <span className="reader-notes-btn__label">{t("Görsel alıntı")}</span>
            </button>
          )}
          {(isPdf || isReflowable || isWritten) && (
            <button
              type="button"
              className="reader-notes-btn reader-terms-btn"
              onClick={() => openTrackedTerms()}
              aria-label={t("İzlenen kelimeleri aç")}
              title={t("İzlenen kelimeler")}
            >
              <Highlighter size={15} aria-hidden="true" />
              <span className="reader-notes-btn__label">{t("Kelimeler")}</span>
              {trackedTerms.length > 0 && (
                <span className="reader-notes-btn__count">{trackedTerms.length}</span>
              )}
            </button>
          )}
          <ThemePicker variant="reader" />
          {(isPdf || isReflowable) && (
            <ReaderAppearanceMenu
              variant={isPdf ? 'pdf' : 'reflowable'}
              mode={appearanceSettings.mode}
              strength={isPdf ? appearanceSettings.strength : undefined}
              typography={isReflowable ? typographySettings : undefined}
              onChangeMode={changeAppearanceMode}
              onChangeStrength={isPdf ? changeAppearanceStrength : undefined}
              onChangeTypography={isReflowable ? changeTypography : undefined}
              onOpen={closePanels}
            />
          )}
          {isEditableDocument && (
            <Link
              to={`/edit/${book.id}`}
              className="reader-notes-btn reader-edit-btn"
              aria-label={t("Belgeyi düzenle")}
              title={t("Belgeyi düzenle")}
            >
              <Pencil size={15} aria-hidden="true" />
              <span className="reader-notes-btn__label">{t("Düzenle")}</span>
            </Link>
          )}

          {isWritten && (
            <>
              <button
                type="button"
                className={`reader-notes-btn ${
                  typographySettings.bionicReading ? 'is-open' : ''
                }`}
                onClick={() =>
                  changeTypography({
                    ...typographySettings,
                    bionicReading: !typographySettings.bionicReading,
                  })
                }
                aria-pressed={typographySettings.bionicReading}
                aria-label={t("Bionic okumayı aç veya kapat")}
                title={t("Bionic okuma")}
              >
                <Bold size={15} aria-hidden="true" />
                <span className="reader-notes-btn__label">Bionic</span>
              </button>
              <Link to={`/write/${book.id}`} className="reader-btn reader-btn--accent">
                <Pencil size={15} aria-hidden="true" />
                {t("Düzenle")}
              </Link>
            </>
          )}

          {(isPdf || isCbz) && (
            <ReaderModeMenu value={viewMode} onChange={changeViewMode} />
          )}

          {(isPdf || isReflowable) && (
            <>
              <button
                type="button"
                className={`reader-notes-btn ${studyOpen ? 'is-open' : ''}`}
                onClick={() => {
                  setStudyOpen((current) => !current);
                  setNotesOpen(false);
                  setFocusAnnotationId(null);
                }}
                aria-expanded={studyOpen}
                aria-controls="reader-study-panel"
                aria-label={
                  studyOpen
                    ? t("İçindekiler ve yer imlerini kapat")
                    : t("İçindekiler ve yer imlerini aç")
                }
                title={t("İçindekiler ve yer imleri")}
              >
                <List size={15} aria-hidden="true" />
                <span className="reader-notes-btn__label">{t("Araçlar")}</span>
              </button>
              <button
                type="button"
                className={`reader-notes-btn ${notesOpen ? 'is-open' : ''}`}
                onClick={() => {
                  setNotesOpen((current) => !current);
                  setStudyOpen(false);
                  setFocusAnnotationId(null);
                }}
                aria-expanded={notesOpen}
                aria-controls="reader-notes-panel"
                aria-label={`${
                  notesOpen ? t("Notlar panelini kapat") : t("Notlar ve vurguları aç")
                }${annotations.length > 0 ? t(", {0} kayıt", [annotations.length]) : ''}`}
                title={t("Notlar ve vurgular")}
              >
                <StickyNote size={15} aria-hidden="true" />
                <span className="reader-notes-btn__label">{t("Notlar")}</span>
                {annotations.length > 0 && (
                  <span className="reader-notes-btn__count">{annotations.length}</span>
                )}
              </button>
            </>
          )}

          {isCbz && (
            <button
              type="button"
              className={`reader-notes-btn ${studyOpen ? 'is-open' : ''}`}
              onClick={() => {
                setStudyOpen((current) => !current);
                setFocusAnnotationId(null);
              }}
              aria-expanded={studyOpen}
              aria-controls="reader-study-panel"
              aria-label={
                studyOpen ? t("Yer imlerini kapat") : t("Yer imlerini aç")
              }
              title={t("Yer imleri")}
            >
              <Bookmark size={15} aria-hidden="true" />
              <span className="reader-notes-btn__label">{t("Yer imleri")}</span>
              {bookmarks.length > 0 && (
                <span className="reader-notes-btn__count">{bookmarks.length}</span>
              )}
            </button>
          )}
        </div>
      </header>

      {isPdf && (
        <div className="reader-body">
          <PdfReader
            key={book.id}
            book={book}
            viewMode={viewMode}
            appearanceMode={appearanceSettings.mode}
            appearanceStrength={appearanceSettings.strength}
            onPageCountKnown={handlePageCountKnown}
            backHref={backHref}
            annotations={annotations.filter(isPdfAnnotation)}
            trackedTerms={trackedTerms}
            onTrackText={openTrackedTerms}
            onCreateAnnotation={createPdfAnnotation}
            onOpenAnnotation={handleOpenAnnotation}
            jumpTarget={jumpTarget}
            visualQuoteRef={visualQuoteRef}
            onPageChange={setPdfPage}
            onDocumentChange={setPdfDocument}
          />
          {studyOpen && (
            <PdfStudyPanel
              pdfDocument={pdfDocument}
              currentPage={pdfPage}
              bookmarks={bookmarks}
              onJumpToPage={handlePdfJump}
              onToggleBookmark={(page) => void toggleBookmark(page)}
              onClose={() => setStudyOpen(false)}
            />
          )}
          {notesOpen && (
            <NotesPanel
              bookTitle={book.title}
              bookAuthor={book.author}
              formatLabel={eyebrow}
              annotations={annotations}
              focusId={focusAnnotationId}
              onClose={handleCloseNotes}
              onJump={handleJumpAnnotation}
              onUpdateAnnotation={updateAnnotation}
              onDeleteAnnotation={deleteAnnotation}
            />
          )}
        </div>
      )}

      {isReflowable && (
        <div className="reader-body">
          <Suspense
            fallback={
              <div className="reflow-reader reflow-reader--loading" role="status">
                <LoaderCircle size={26} className="spin" aria-hidden="true" />
                <span>{t("Belge hazırlanıyor…")}</span>
              </div>
            }
          >
            {document && (
              <ReflowableReader
                book={book}
                document={document}
                annotations={annotations}
                trackedTerms={trackedTerms}
                onTrackText={openTrackedTerms}
                appearance={appearanceSettings.mode}
                typography={typographySettings}
                jumpTarget={docJumpTarget}
                onCreateAnnotation={createAnnotation}
                onLocationChange={handleDocLocation}
              />
            )}
          </Suspense>
          {studyOpen && document && (
            <DocumentStudyPanel
              formatLabel={eyebrow}
              toc={document.toc}
              chapterCount={document.chapters.length}
              bookmarks={documentBookmarks}
              currentLocation={docLocation}
              onJumpToc={handleTocJump}
              onJumpBookmark={handleDocumentBookmarkJump}
              onAddBookmark={() => void addDocumentBookmark()}
              onRemoveBookmark={(bookmarkId) => void removeDocumentBookmark(bookmarkId)}
              onClose={() => setStudyOpen(false)}
            />
          )}
          {notesOpen && (
            <NotesPanel
              bookTitle={book.title}
              bookAuthor={book.author}
              formatLabel={eyebrow}
              annotations={annotations}
              chapterTitles={document?.chapters.map((chapter) => chapter.title)}
              focusId={focusAnnotationId}
              onClose={handleCloseNotes}
              onJump={handleJumpAnnotation}
              onUpdateAnnotation={updateAnnotation}
              onDeleteAnnotation={deleteAnnotation}
            />
          )}
        </div>
      )}

      {isCbz && (
        <div className="reader-body">
          <Suspense
            fallback={
              <div className="cbz-reader cbz-reader--loading" role="status">
                <LoaderCircle size={26} className="spin" aria-hidden="true" />
                <span>{t("Sayfalar hazırlanıyor…")}</span>
              </div>
            }
          >
            <CbzReader
              book={book}
              viewMode={viewMode}
              onPageChange={setCbzPage}
              jumpTarget={cbzJumpTarget}
              visualQuoteRef={visualQuoteRef}
            />
          </Suspense>
          {studyOpen && (
            <PageBookmarksPanel
              bookmarks={bookmarks}
              currentPage={cbzPage}
              totalPages={book.pageCount ?? 0}
              onToggleBookmark={(page) => void toggleBookmark(page)}
              onJump={handlePageBookmarkJump}
              onClose={() => setStudyOpen(false)}
            />
          )}
        </div>
      )}

      {isWritten && (
        <Suspense
          fallback={
            <div
              className="written-reader written-reader--loading"
              role="status"
              aria-live="polite"
            >
              <LoaderCircle size={28} className="spin" aria-hidden="true" />
              <span>{t("Sayfalar hazırlanıyor…")}</span>
            </div>
          }
        >
          <WrittenBookReader
            book={book}
            trackedTerms={trackedTerms}
            bionicReading={typographySettings.bionicReading}
          />
        </Suspense>
      )}

      <TrackedTermsDialog
        open={termsOpen}
        terms={trackedTerms}
        initialText={termsSeed}
        busy={termsBusy}
        error={termsError}
        onSave={(terms) => void saveTrackedTerms(terms)}
        onClose={closeTrackedTerms}
      />
    </div>
  );
}
