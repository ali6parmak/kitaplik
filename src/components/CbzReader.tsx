import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BookDetail } from '../../shared/types';
import { api } from '../lib/api';
import type { VisualQuoteTrigger } from '../lib/visualQuote';
import { snapshotImage } from '../lib/visualQuoteSnapshot';
import type { PdfViewMode } from '../lib/readerPrefs';
import { useToast } from '../hooks/useToast';
import { VisualQuoteDialog } from './VisualQuoteDialog';
import { t } from '../lib/i18n';


interface CbzReaderProps {
  book: BookDetail;
  viewMode: PdfViewMode;
  onPageChange?: (page: number) => void;
  jumpTarget?: { page: number; nonce: number } | null;
  visualQuoteRef?: VisualQuoteTrigger;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;
const SPREAD_GAP = 10;

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));
}

function CbzPageView({
  bookId,
  src: providedSrc,
  bookTitle,
  pageNumber,
  width,
  lazy,
  ratio,
  onRatio,
}: {
  bookId: string;
  src?: string;
  bookTitle: string;
  pageNumber: number;
  width: number;
  lazy: boolean;
  ratio: number | null;
  onRatio: (ratio: number) => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const baseSource =
    providedSrc ?? `/api/books/${encodeURIComponent(bookId)}/pages/${pageNumber}`;
  const source = `${baseSource}${attempt > 0 ? `?retry=${attempt}` : ''}`;

  return (
    <figure
      className="cbz-page"
      data-page-number={pageNumber}
      style={
        {
          width,
          aspectRatio: !loaded && ratio ? String(ratio) : undefined,
        } as CSSProperties
      }
    >
      {failed ? (
        <div className="cbz-page__error" role="alert">
          <span>{t("Sayfa yüklenemedi.")}</span>
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setLoaded(false);
              setAttempt((current) => current + 1);
            }}
          >
            {t("Tekrar dene")}
          </button>
        </div>
      ) : (
        <img
          src={source}
          alt={t("{0} — Sayfa {1}", [bookTitle, pageNumber])}
          width={width}
          loading={lazy ? 'lazy' : 'eager'}
          decoding="async"
          draggable={false}
          onLoad={(event) => {
            setLoaded(true);
            const image = event.currentTarget;
            if (!ratio && image.naturalWidth > 0) {
              onRatio(image.naturalWidth / image.naturalHeight);
            }
          }}
          onError={() => setFailed(true)}
        />
      )}
    </figure>
  );
}

export function CbzReader({
  book,
  viewMode,
  onPageChange,
  jumpTarget,
  visualQuoteRef,
}: CbzReaderProps) {
  const totalPages = Math.max(0, book.pageCount ?? 0);
  const initialPage = Math.min(
    Math.max(1, book.currentPage || 1),
    Math.max(1, totalPages),
  );
  const [page, setPage] = useState(initialPage);
  const [pageField, setPageField] = useState(String(initialPage));
  const [zoom, setZoom] = useState(1);
  const [stageElement, setStageElement] = useState<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(0);
  const [ratio, setRatio] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [visualQuoteSource, setVisualQuoteSource] =
    useState<HTMLCanvasElement | null>(null);
  const readerRef = useRef<HTMLDivElement>(null);
  const { notify } = useToast();
  const lastModeRef = useRef<PdfViewMode | null>(null);
  const lastJumpNonceRef = useRef<number | null>(null);
  const onPageChangeRef = useRef(onPageChange);
  const lastSavedPage = useRef(initialPage);
  const pendingProgressPageRef = useRef<number | null>(null);
  const progressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onPageChangeRef.current = onPageChange;
  }, [onPageChange]);

  useEffect(() => {
    onPageChangeRef.current?.(page);
  }, [page]);

  const spreadStart = page % 2 === 0 ? Math.max(1, page - 1) : page;
  const spreadEnd = Math.min(totalPages, spreadStart + 1);
  const canPrev = viewMode === 'spread' ? spreadStart > 1 : page > 1;
  const canNext =
    viewMode === 'spread' ? spreadStart + 2 <= totalPages : page < totalPages;

  const horizontalRoom = stageWidth >= 760 ? 148 : 32;
  const fitWidth = Math.max(160, Math.min(980, Math.max(0, stageWidth - horizontalRoom)));
  const pageWidth = Math.max(120, Math.round(fitWidth * zoom));
  const spreadAvailable = Math.min(1240, Math.max(0, stageWidth - horizontalRoom));
  const spreadPageWidth = Math.max(
    120,
    Math.floor(((spreadAvailable - SPREAD_GAP) / 2) * zoom),
  );

  useEffect(() => {
    if (!stageElement) return;
    const update = () => setStageWidth(stageElement.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stageElement);
    return () => observer.disconnect();
  }, [stageElement]);

  useEffect(() => {
    const handleFullscreen = () => {
      setIsFullscreen(document.fullscreenElement === readerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFullscreen);
    return () => document.removeEventListener('fullscreenchange', handleFullscreen);
  }, []);

  useEffect(() => {
    if (viewMode === 'spread' && page % 2 === 0) setPage(Math.max(1, page - 1));
  }, [page, viewMode]);

  const scrollToPageElement = useCallback(
    (pageNumber: number) => {
      if (!stageElement) return;
      const element = stageElement.querySelector<HTMLElement>(
        `[data-page-number="${pageNumber}"]`,
      );
      if (!element) return;
      const stageRect = stageElement.getBoundingClientRect();
      const elementRect = element.getBoundingClientRect();
      const top = stageElement.scrollTop + elementRect.top - stageRect.top - 8;
      stageElement.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
    },
    [stageElement],
  );

  const jumpToPage = useCallback(
    (target: number) => {
      const highest = Math.max(1, totalPages);
      const next = Math.min(highest, Math.max(1, target));
      setPage(next);
      if (viewMode === 'continuous') requestAnimationFrame(() => scrollToPageElement(next));
    },
    [scrollToPageElement, totalPages, viewMode],
  );

  useEffect(() => {
    if (!jumpTarget) return;
    if (lastJumpNonceRef.current === jumpTarget.nonce) return;
    lastJumpNonceRef.current = jumpTarget.nonce;
    jumpToPage(jumpTarget.page);
  }, [jumpTarget, jumpToPage]);

  const openVisualQuote = useCallback(() => {
    const image = readerRef.current?.querySelector<HTMLImageElement>(
      `.cbz-page[data-page-number="${page}"] img`,
    );
    if (!image) {
      notify(t("Bu sayfanın görüntüsü henüz hazır değil."), 'info');
      return;
    }
    const snapshot = snapshotImage(image);
    if (!snapshot) {
      notify(t("Sayfa yüklenene kadar bekle."), 'info');
      return;
    }
    setVisualQuoteSource(snapshot);
  }, [notify, page]);

  useEffect(() => {
    if (!visualQuoteRef) return;
    visualQuoteRef.current = openVisualQuote;
    return () => {
      if (visualQuoteRef.current === openVisualQuote) {
        visualQuoteRef.current = null;
      }
    };
  }, [openVisualQuote, visualQuoteRef]);

  const goNext = useCallback(() => {
    if (viewMode === 'spread') {
      const nextStart = spreadStart + 2;
      if (nextStart <= totalPages) setPage(nextStart);
      return;
    }
    jumpToPage(page + 1);
  }, [jumpToPage, page, spreadStart, totalPages, viewMode]);

  const goPrev = useCallback(() => {
    if (viewMode === 'spread') {
      if (spreadStart > 1) setPage(spreadStart - 2);
      return;
    }
    jumpToPage(page - 1);
  }, [jumpToPage, page, spreadStart, viewMode]);

  useEffect(() => {
    if (!stageElement || stageWidth <= 0) return;
    if (lastModeRef.current === viewMode) return;
    lastModeRef.current = viewMode;
    if (viewMode === 'continuous') {
      scrollToPageElement(page);
    } else {
      stageElement.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [page, scrollToPageElement, stageElement, stageWidth, viewMode]);

  useEffect(() => {
    if (viewMode === 'continuous' || !stageElement) return;
    stageElement.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [page, stageElement, viewMode]);

  useEffect(() => {
    if (viewMode !== 'continuous' || !stageElement || stageWidth <= 0) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const pages = stageElement.querySelectorAll<HTMLElement>('[data-page-number]');
      if (pages.length === 0) return;
      const stageRect = stageElement.getBoundingClientRect();
      const anchor = stageRect.top + stageElement.clientHeight * 0.35;
      let found = 0;
      for (let index = 0; index < pages.length; index += 1) {
        if (pages[index].getBoundingClientRect().top <= anchor) found = index;
        else break;
      }
      const nextPage = Number(pages[found]?.dataset.pageNumber) || 1;
      setPage((current) => (current === nextPage ? current : nextPage));
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(update);
    };
    stageElement.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      stageElement.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [stageElement, stageWidth, viewMode]);

  useEffect(() => {
    if (viewMode !== 'spread') setPageField(String(page));
  }, [page, viewMode]);

  const flushProgress = useCallback(() => {
    if (progressTimerRef.current !== null) {
      window.clearTimeout(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    const pending = pendingProgressPageRef.current;
    pendingProgressPageRef.current = null;
    if (pending === null || pending === lastSavedPage.current) return;
    const previous = lastSavedPage.current;
    lastSavedPage.current = pending;
    void api.updateBook(book.id, { currentPage: pending }).catch((error) => {
      lastSavedPage.current = previous;
      console.warn('[kitaplik] CBZ okuma ilerlemesi kaydedilemedi:', error);
    });
  }, [book.id]);

  useEffect(() => {
    if (viewMode === 'spread' && page % 2 === 0) return;
    if (page === lastSavedPage.current && pendingProgressPageRef.current === null) return;
    pendingProgressPageRef.current = page;
    if (progressTimerRef.current !== null) {
      window.clearTimeout(progressTimerRef.current);
    }
    progressTimerRef.current = window.setTimeout(() => {
      progressTimerRef.current = null;
      flushProgress();
    }, 800);
  }, [flushProgress, page, viewMode]);

  useEffect(() => {
    const flushOnLeave = () => {
      if (progressTimerRef.current !== null) {
        window.clearTimeout(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      const pending = pendingProgressPageRef.current;
      pendingProgressPageRef.current = null;
      if (pending === null || pending === lastSavedPage.current) return;
      lastSavedPage.current = pending;
      void api
        .flushBookPatch(book.id, { currentPage: pending })
        .catch(() => undefined);
    };
    window.addEventListener('pagehide', flushOnLeave);
    return () => {
      window.removeEventListener('pagehide', flushOnLeave);
      flushOnLeave();
    };
  }, [book.id]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.closest('dialog'))
      ) {
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault();
        goNext();
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        goPrev();
      } else if (event.key === 'Home') {
        event.preventDefault();
        jumpToPage(1);
      } else if (event.key === 'End') {
        event.preventDefault();
        jumpToPage(totalPages);
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        setZoom((current) => clampZoom(current + ZOOM_STEP));
      } else if (event.key === '-') {
        event.preventDefault();
        setZoom((current) => clampZoom(current - ZOOM_STEP));
      } else if (event.key === '0') {
        event.preventDefault();
        setZoom(1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goNext, goPrev, jumpToPage, totalPages]);

  const commitPageField = () => {
    const parsed = Number.parseInt(pageField, 10);
    if (Number.isInteger(parsed)) {
      const target = Math.min(Math.max(1, totalPages), Math.max(1, parsed));
      jumpToPage(target);
      setPageField(String(target));
    } else {
      setPageField(String(page));
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement === readerRef.current) {
        await document.exitFullscreen();
      } else {
        await readerRef.current?.requestFullscreen();
      }
    } catch {
      // Fullscreen may be blocked by browser permissions.
    }
  };

  return (
    <div
      ref={readerRef}
      className={`pdf-reader cbz-reader pdf-reader--${viewMode}`}
    >
      <div className="pdf-stage" ref={setStageElement}>
        {totalPages > 0 && stageWidth > 0 && (
          <>
            {viewMode === 'single' && (
              <div className="pdf-canvas-area">
                <CbzPageView
                  key={`single-${page}`}
                  bookId={book.id}
                  src={book.cbzPageUrls?.[page - 1]}
                  bookTitle={book.title}
                  pageNumber={page}
                  width={pageWidth}
                  lazy={false}
                  ratio={ratio}
                  onRatio={setRatio}
                />
              </div>
            )}

            {viewMode === 'spread' && (
              <div className="pdf-canvas-area pdf-canvas-area--spread">
                <div className="pdf-spread">
                  <CbzPageView
                    key={`spread-${spreadStart}`}
                    bookId={book.id}
                    src={book.cbzPageUrls?.[spreadStart - 1]}
                    bookTitle={book.title}
                    pageNumber={spreadStart}
                    width={spreadPageWidth}
                    lazy={false}
                    ratio={ratio}
                    onRatio={setRatio}
                  />
                  {spreadEnd > spreadStart && (
                    <CbzPageView
                      key={`spread-${spreadEnd}`}
                      bookId={book.id}
                      src={book.cbzPageUrls?.[spreadEnd - 1]}
                      bookTitle={book.title}
                      pageNumber={spreadEnd}
                      width={spreadPageWidth}
                      lazy={false}
                      ratio={ratio}
                      onRatio={setRatio}
                    />
                  )}
                </div>
              </div>
            )}

            {viewMode === 'continuous' && (
              <div className="pdf-canvas-area cbz-canvas-area--continuous">
                <div className="cbz-scroll-pages">
                  {Array.from({ length: totalPages }, (_, index) => (
                    <CbzPageView
                      key={`scroll-${index + 1}`}
                      bookId={book.id}
                      src={book.cbzPageUrls?.[index]}
                      bookTitle={book.title}
                      pageNumber={index + 1}
                      width={pageWidth}
                      lazy
                      ratio={ratio}
                      onRatio={setRatio}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {totalPages > 0 && (
        <>
          <button
            type="button"
            className="pdf-side pdf-side--prev"
            onClick={goPrev}
            disabled={!canPrev}
            aria-label={t("Önceki sayfa")}
          >
            <ChevronLeft size={26} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="pdf-side pdf-side--next"
            onClick={goNext}
            disabled={!canNext}
            aria-label={t("Sonraki sayfa")}
          >
            <ChevronRight size={26} aria-hidden="true" />
          </button>

          <div className="pdf-controls" role="group" aria-label={t("Sayfa ve yakınlaştırma")}>
            <button
              type="button"
              className="pdf-control"
              onClick={goPrev}
              disabled={!canPrev}
              aria-label={t("Önceki sayfa")}
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>

            {viewMode === 'spread' ? (
              <span
                className="pdf-page-range"
                aria-label={t("Sayfalar {0}{1}, toplam {2}", [spreadStart, spreadEnd > spreadStart ? `–${spreadEnd}` : '', totalPages])}
              >
                <strong>
                  {spreadStart}
                  {spreadEnd > spreadStart ? `–${spreadEnd}` : ''}
                </strong>
                <span>/ {totalPages}</span>
              </span>
            ) : (
              <label className="pdf-page-input">
                <span className="sr-only">{t("Sayfa numarası")}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={pageField}
                  onChange={(event) =>
                    setPageField(event.target.value.replace(/[^\d]/g, ''))
                  }
                  onFocus={(event) => event.currentTarget.select()}
                  onBlur={commitPageField}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      commitPageField();
                      event.currentTarget.blur();
                    } else if (event.key === 'Escape') {
                      setPageField(String(page));
                      event.currentTarget.blur();
                    }
                  }}
                  aria-label={t("Sayfa numarası, toplam {0}", [totalPages])}
                />
                <span>/ {totalPages}</span>
              </label>
            )}

            <button
              type="button"
              className="pdf-control"
              onClick={goNext}
              disabled={!canNext}
              aria-label={t("Sonraki sayfa")}
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>

            <span className="pdf-controls__divider" aria-hidden="true" />

            <button
              type="button"
              className="pdf-control"
              onClick={() => setZoom((current) => clampZoom(current - ZOOM_STEP))}
              disabled={zoom <= MIN_ZOOM}
              aria-label={t("Uzaklaştır")}
              title={t("Uzaklaştır (−)")}
            >
              <ZoomOut size={19} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="pdf-control pdf-zoom"
              onClick={() => setZoom(1)}
              aria-label={t("Genişliğe sığdır")}
              title={t("Genişliğe sığdır (0)")}
            >
              %{Math.round(zoom * 100)}
            </button>
            <button
              type="button"
              className="pdf-control"
              onClick={() => setZoom((current) => clampZoom(current + ZOOM_STEP))}
              disabled={zoom >= MAX_ZOOM}
              aria-label={t("Yakınlaştır")}
              title={t("Yakınlaştır (+)")}
            >
              <ZoomIn size={19} aria-hidden="true" />
            </button>

            <span
              className="pdf-controls__divider pdf-controls__divider--fullscreen"
              aria-hidden="true"
            />

            <button
              type="button"
              className="pdf-control pdf-fullscreen-control"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? t("Tam ekrandan çık") : t("Tam ekran")}
              title={isFullscreen ? t("Tam ekrandan çık") : t("Tam ekran")}
            >
              {isFullscreen ? (
                <Minimize2 size={18} aria-hidden="true" />
              ) : (
                <Maximize2 size={18} aria-hidden="true" />
              )}
            </button>
          </div>
        </>
      )}

      <VisualQuoteDialog
        open={Boolean(visualQuoteSource)}
        source={visualQuoteSource}
        bookTitle={book.title}
        bookAuthor={book.author}
        onClose={() => setVisualQuoteSource(null)}
      />
    </div>
  );
}
