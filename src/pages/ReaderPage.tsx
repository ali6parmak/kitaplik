import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Link, useParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import {
  ArrowLeft,
  BookOpen,
  CircleAlert,
  File,
  LoaderCircle,
  Pencil,
  Rows3,
  StickyNote,
} from 'lucide-react';
import {
  DEFAULT_LINE_HEIGHT,
  DEFAULT_PARAGRAPH_SPACING,
  type AnnotationInput,
  type AnnotationPatch,
  type BookDetail,
  type PdfAnnotation,
} from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import {
  countWordsInHtml,
  formatDate,
  formatNumber,
  readingMinutes,
} from '../lib/format';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { libraryHref } from '../lib/libraryRoutes';
import { PdfReader, type AnnotationJumpTarget } from '../components/PdfReader';
import { ThemePicker } from '../components/ThemePicker';
import { NotesPanel } from '../components/NotesPanel';
import {
  loadPdfViewMode,
  savePdfViewMode,
  type PdfViewMode,
} from '../lib/readerPrefs';

type Status = 'loading' | 'ready' | 'error';

const PDF_VIEW_OPTIONS = [
  { mode: 'single', label: 'Tek sayfa', short: 'Tek', Icon: File },
  { mode: 'continuous', label: 'Kesintisiz kaydırma', short: 'Kaydır', Icon: Rows3 },
  { mode: 'spread', label: 'Çift sayfa', short: 'Çift', Icon: BookOpen },
] as const;

export default function ReaderPage() {
  const { id } = useParams<{ id: string }>();
  const [book, setBook] = useState<BookDetail | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState<PdfViewMode>(() => loadPdfViewMode());
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [notesOpen, setNotesOpen] = useState(false);
  const [focusAnnotationId, setFocusAnnotationId] = useState<string | null>(null);
  const [jumpTarget, setJumpTarget] = useState<AnnotationJumpTarget | null>(null);
  const jumpNonceRef = useRef(0);

  useDocumentTitle(book ? `${book.title} — Kitaplık` : 'Kitap — Kitaplık');

  const loadBook = useCallback(async () => {
    if (!id) {
      setError('Kitap bulunamadı.');
      setStatus('error');
      return;
    }

    setStatus('loading');
    setNotesOpen(false);
    setFocusAnnotationId(null);
    setJumpTarget(null);
    try {
      const data = await api.getBook(id);
      setBook(data);
      setAnnotations(data.annotations ?? []);
      setError('');
      setStatus('ready');
    } catch (loadError) {
      setBook(null);
      setAnnotations([]);
      setError(errorMessage(loadError));
      setStatus('error');
    }
  }, [id]);

  useEffect(() => {
    void loadBook();
  }, [loadBook]);

  const changeViewMode = (mode: PdfViewMode) => {
    setViewMode(mode);
    savePdfViewMode(mode);
  };

  const handlePageCountKnown = useCallback(
    (pageCount: number) => {
      setBook((current) => {
        if (!current || current.kind !== 'pdf' || current.pageCount === pageCount) return current;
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
    async (input: AnnotationInput): Promise<PdfAnnotation> => {
      if (!id) throw new Error('Kitap bulunamadı.');
      const created = await api.createAnnotation(id, input);
      setAnnotations((current) => [...current, created]);
      return created;
    },
    [id],
  );

  const updateAnnotation = useCallback(
    async (annotationId: string, patch: AnnotationPatch): Promise<PdfAnnotation> => {
      if (!id) throw new Error('Kitap bulunamadı.');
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
      if (!id) throw new Error('Kitap bulunamadı.');
      await api.deleteAnnotation(id, annotationId);
      setAnnotations((current) => current.filter((annotation) => annotation.id !== annotationId));
    },
    [id],
  );

  const handleOpenAnnotation = useCallback((annotationId: string) => {
    setFocusAnnotationId(annotationId);
    setNotesOpen(true);
  }, []);

  const handleJumpAnnotation = useCallback((annotation: PdfAnnotation) => {
    setNotesOpen(false);
    setFocusAnnotationId(null);
    jumpNonceRef.current += 1;
    setJumpTarget({
      annotationId: annotation.id,
      page: annotation.page,
      nonce: jumpNonceRef.current,
    });
  }, []);

  const handleCloseNotes = useCallback(() => {
    setNotesOpen(false);
    setFocusAnnotationId(null);
  }, []);

  if (status === 'loading') {
    return (
      <div className="reader reader--message">
        <div className="reader-message" role="status" aria-live="polite">
          <LoaderCircle size={30} className="spin" aria-hidden="true" />
          <h1>Kitap açılıyor…</h1>
          <p>Sayfalar senin için hazırlanıyor.</p>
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
          <h1>Bu kitap açılamadı</h1>
          <p>{error || 'Kitap bulunamadı.'}</p>
          <Link to="/" className="reader-btn">
            <ArrowLeft size={16} aria-hidden="true" />
            Kitaplığa dön
          </Link>
        </div>
      </div>
    );
  }

  const backHref = libraryHref(book.libraryId);

  return (
    <div className={`reader reader--${book.kind}`}>
      <header className="reader-top">
        <Link to={backHref} className="reader-top__back">
          <ArrowLeft size={18} aria-hidden="true" />
          <span>Kitaplık</span>
        </Link>

        <div className="reader-top__title">
          <strong>{book.title}</strong>
          {book.author && <span>{book.author}</span>}
        </div>

        <div className="reader-top__actions">
          <ThemePicker variant="reader" />
          {book.kind === 'written' ? (
            <Link to={`/write/${book.id}`} className="reader-btn reader-btn--accent">
              <Pencil size={15} aria-hidden="true" />
              Düzenle
            </Link>
          ) : (
            <>
              <div className="reader-mode-switch" role="group" aria-label="Görüntüleme biçimi">
                {PDF_VIEW_OPTIONS.map(({ mode, label, short, Icon }) => {
                  const active = viewMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      className={`reader-mode ${active ? 'is-active' : ''}`}
                      aria-pressed={active}
                      aria-label={label}
                      title={label}
                      onClick={() => changeViewMode(mode)}
                    >
                      <Icon size={15} aria-hidden="true" />
                      <span>{short}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className={`reader-notes-btn ${notesOpen ? 'is-open' : ''}`}
                onClick={() => {
                  setNotesOpen((current) => !current);
                  setFocusAnnotationId(null);
                }}
                aria-expanded={notesOpen}
                aria-controls="reader-notes-panel"
                aria-label={`${
                  notesOpen ? 'Notlar panelini kapat' : 'Notlar ve vurguları aç'
                }${annotations.length > 0 ? `, ${annotations.length} kayıt` : ''}`}
                title="Notlar ve vurgular"
              >
                <StickyNote size={15} aria-hidden="true" />
                <span className="reader-notes-btn__label">Notlar</span>
                {annotations.length > 0 && (
                  <span className="reader-notes-btn__count">{annotations.length}</span>
                )}
              </button>
            </>
          )}
        </div>
      </header>

      {book.kind === 'pdf' ? (
        <div className="reader-body">
          <PdfReader
            key={book.id}
            book={book}
            viewMode={viewMode}
            onPageCountKnown={handlePageCountKnown}
            backHref={backHref}
            annotations={annotations}
            onCreateAnnotation={createAnnotation}
            onOpenAnnotation={handleOpenAnnotation}
            jumpTarget={jumpTarget}
          />
          {notesOpen && (
            <NotesPanel
              annotations={annotations}
              focusId={focusAnnotationId}
              onClose={handleCloseNotes}
              onJump={handleJumpAnnotation}
              onUpdateAnnotation={updateAnnotation}
              onDeleteAnnotation={deleteAnnotation}
            />
          )}
        </div>
      ) : (
        <WrittenBook book={book} />
      )}
    </div>
  );
}

function WrittenBook({ book }: { book: BookDetail }) {
  const html = useMemo(() => DOMPurify.sanitize(book.content ?? ''), [book.content]);
  const words = useMemo(() => countWordsInHtml(html), [html]);
  const isEmpty = words === 0;

  return (
    <div className="written-reader">
      <article className="reader-paper">
        <header className="reader-paper__header">
          <span className="reader-paper__imprint">
            Kitaplık · {formatDate(book.createdAt)}
          </span>
          <h1>{book.title}</h1>
          {book.author && <p className="reader-paper__author">{book.author}</p>}
          <svg
            className="reader-paper__ornament"
            viewBox="0 0 56 14"
            fill="none"
            aria-hidden="true"
          >
            <path d="M25 2l3 5-3 5-3-5 3-5Z" fill="currentColor" />
            <path d="M2 7h18M36 7h18" stroke="currentColor" strokeWidth="1" opacity=".7" />
            <circle cx="22" cy="7" r="1.2" fill="currentColor" />
            <circle cx="34" cy="7" r="1.2" fill="currentColor" />
          </svg>
        </header>

        {isEmpty ? (
          <div className="reader-paper__empty">
            <p>Bu kitabın sayfaları henüz boş. İlk cümleyi sen yaz.</p>
            <Link to={`/write/${book.id}`} className="btn btn--primary">
              <Pencil size={16} aria-hidden="true" />
              Yazmaya başla
            </Link>
          </div>
        ) : (
          <div
            className="prose reader-prose"
            style={
              {
                lineHeight: book.lineHeight ?? DEFAULT_LINE_HEIGHT,
                '--paragraph-gap': `${book.paragraphSpacing ?? DEFAULT_PARAGRAPH_SPACING}em`,
              } as CSSProperties
            }
            // Stored HTML is sanitized on the server and again here.
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}

        <footer className="reader-paper__footer">
          <span className="reader-paper__end" aria-hidden="true">
            · son ·
          </span>
          <span className="reader-paper__meta">
            {formatNumber(words)} kelime
            {words > 0 ? ` · ${readingMinutes(words)} dk okuma` : ''} · Son düzenleme{' '}
            {formatDate(book.updatedAt)}
          </span>
        </footer>
      </article>
    </div>
  );
}
