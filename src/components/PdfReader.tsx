import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  LoaderCircle,
  Maximize2,
  Minimize2,
  RefreshCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BookDetail } from '../../shared/types';
import { api } from '../lib/api';
import { describePdfError, loadPdfJs } from '../lib/pdf';

interface PdfReaderProps {
  book: BookDetail;
  onPageCountKnown?: (pageCount: number) => void;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

type Status = 'loading' | 'ready' | 'error';

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));
}

export function PdfReader({ book, onPageCountKnown }: PdfReaderProps) {
  const initialPage = Math.max(1, book.currentPage || 1);

  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(book.pageCount ?? 0);
  const [page, setPage] = useState(initialPage);
  const [pageField, setPageField] = useState(String(initialPage));
  const [zoom, setZoom] = useState(1);
  const [status, setStatus] = useState<Status>('loading');
  const [loadProgress, setLoadProgress] = useState(0);
  const [errorText, setErrorText] = useState('');
  const [rendering, setRendering] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [stageElement, setStageElement] = useState<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const readerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastSavedPage = useRef(initialPage);
  const onPageCountKnownRef = useRef(onPageCountKnown);

  useEffect(() => {
    onPageCountKnownRef.current = onPageCountKnown;
  }, [onPageCountKnown]);

  // Load the document and its page count.
  useEffect(() => {
    let cancelled = false;
    let loadingTask: PDFDocumentLoadingTask | undefined;

    setStatus('loading');
    setLoadProgress(0);
    setErrorText('');
    setPdfDocument(null);

    void (async () => {
      try {
        const pdfjs = await loadPdfJs();
        if (cancelled) return;
        if (!book.fileUrl) throw new Error('PDF adresi bulunamadı.');

        loadingTask = pdfjs.getDocument({ url: book.fileUrl });
        loadingTask.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
          if (!cancelled && total > 0) setLoadProgress(Math.min(1, loaded / total));
        };

        const pdf = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        const startPage = Math.min(Math.max(1, lastSavedPage.current), pdf.numPages);
        setPdfDocument(pdf);
        setNumPages(pdf.numPages);
        setPage(startPage);
        setPageField(String(startPage));
        setStatus('ready');

        if (book.pageCount !== pdf.numPages) {
          onPageCountKnownRef.current?.(pdf.numPages);
        }
      } catch (error) {
        if (cancelled) return;
        console.error('[kitaplik] PDF yüklenemedi:', error);
        setErrorText(describePdfError(error));
        setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy();
    };
    // Page count updates from the parent must not restart the document, so the
    // initial pageCount is intentionally read once; only a different book or a
    // user-requested retry reloads it.
  }, [book.id, book.fileUrl, reloadKey]);

  // Track the width available to the page so it can be fitted to the screen.
  useEffect(() => {
    if (!stageElement) return;

    const update = () => setStageWidth(stageElement.clientWidth);
    update();

    const observer = new ResizeObserver(update);
    observer.observe(stageElement);
    return () => observer.disconnect();
  }, [stageElement]);

  // Render the current page onto the canvas.
  useEffect(() => {
    if (!pdfDocument || status !== 'ready' || stageWidth <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let renderTask: RenderTask | undefined;

    setRendering(true);

    void (async () => {
      try {
        const pdfPage = await pdfDocument.getPage(page);
        if (cancelled) return;

        const baseViewport = pdfPage.getViewport({ scale: 1 });
        const horizontalRoom = stageWidth >= 760 ? 128 : 32;
        const fitWidth = Math.max(
          220,
          Math.min(980, stageWidth - horizontalRoom),
        );
        const cssScale = (fitWidth / baseViewport.width) * zoom;
        const deviceScale = Math.min(window.devicePixelRatio || 1, 2);

        const viewport = pdfPage.getViewport({ scale: cssScale * deviceScale });
        const cssViewport = pdfPage.getViewport({ scale: cssScale });

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        renderTask = pdfPage.render({ canvas, viewport });
        await renderTask.promise;
        if (!cancelled) setRendering(false);
      } catch (error) {
        if (cancelled) return;
        if ((error as { name?: string }).name === 'RenderingCancelledException') return;
        console.error('[kitaplik] Sayfa çizilemedi:', error);
        setRendering(false);
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDocument, page, zoom, stageWidth, status]);

  // Start each new page from its top edge.
  useEffect(() => {
    stageElement?.scrollTo({ top: 0, behavior: 'auto' });
  }, [page, stageElement]);

  // Save reading progress as pages are turned.
  useEffect(() => {
    if (status !== 'ready') return;
    setPageField(String(page));
    if (page === lastSavedPage.current) return;

    lastSavedPage.current = page;
    void api.updateBook(book.id, { currentPage: page }).catch((error) => {
      console.warn('[kitaplik] Okuma ilerlemesi kaydedilemedi:', error);
    });
  }, [page, status, book.id]);

  // Keyboard shortcuts: arrows/PageUp/PageDown, +/-, 0 to fit.
  useEffect(() => {
    if (status !== 'ready') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;

      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault();
        setPage((current) => Math.min(numPages, current + 1));
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        setPage((current) => Math.max(1, current - 1));
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        setZoom((current) => clampZoom(current + ZOOM_STEP));
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        setZoom((current) => clampZoom(current - ZOOM_STEP));
      } else if (event.key === '0') {
        event.preventDefault();
        setZoom(1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [numPages, status]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === readerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const goToPage = useCallback(
    (target: number) => {
      const highest = numPages || 1;
      setPage(Math.min(highest, Math.max(1, target)));
    },
    [numPages],
  );

  const commitPageField = () => {
    const parsed = Number.parseInt(pageField, 10);
    if (Number.isInteger(parsed)) {
      const next = Math.min(numPages || 1, Math.max(1, parsed));
      setPage(next);
      setPageField(String(next));
    } else {
      setPageField(String(page));
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await readerRef.current?.requestFullscreen();
      }
    } catch (error) {
      console.warn('[kitaplik] Tam ekran açılamadı:', error);
    }
  };

  const retry = () => {
    setStatus('loading');
    setLoadProgress(0);
    setErrorText('');
    setReloadKey((key) => key + 1);
  };

  const ready = status === 'ready';
  const totalPages = numPages || book.pageCount || 0;
  const progressBarWidth = Math.max(6, Math.round(loadProgress * 100));

  return (
    <div className="pdf-reader" ref={readerRef}>
      <div className="pdf-stage" ref={setStageElement}>
        <div className="pdf-canvas-area">
          <canvas
            ref={canvasRef}
            className="pdf-canvas"
            role="img"
            aria-label={`${book.title} — sayfa ${page}${totalPages ? ` / ${totalPages}` : ''}`}
          />
        </div>
      </div>

      {ready && (
        <>
          <button
            type="button"
            className="pdf-side pdf-side--prev"
            onClick={() => goToPage(page - 1)}
            disabled={page <= 1}
            aria-label="Önceki sayfa"
          >
            <ChevronLeft size={26} />
          </button>
          <button
            type="button"
            className="pdf-side pdf-side--next"
            onClick={() => goToPage(page + 1)}
            disabled={page >= totalPages}
            aria-label="Sonraki sayfa"
          >
            <ChevronRight size={26} />
          </button>

          {rendering && (
            <div className="pdf-rendering" role="status">
              <LoaderCircle size={14} className="spin" aria-hidden="true" />
              Sayfa hazırlanıyor…
            </div>
          )}

          <div className="pdf-controls" role="group" aria-label="Sayfa ve yakınlaştırma">
            <button
              type="button"
              className="pdf-control"
              onClick={() => goToPage(page - 1)}
              disabled={page <= 1}
              aria-label="Önceki sayfa"
            >
              <ChevronLeft size={20} />
            </button>

            <label className="pdf-page-input">
              <span className="sr-only">Sayfa numarası</span>
              <input
                type="text"
                inputMode="numeric"
                value={pageField}
                onChange={(event) => setPageField(event.target.value.replace(/[^\d]/g, ''))}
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
                aria-label={`Sayfa numarası, toplam ${totalPages}`}
              />
              <span>/ {totalPages}</span>
            </label>

            <button
              type="button"
              className="pdf-control"
              onClick={() => goToPage(page + 1)}
              disabled={page >= totalPages}
              aria-label="Sonraki sayfa"
            >
              <ChevronRight size={20} />
            </button>

            <span className="pdf-controls__divider" aria-hidden="true" />

            <button
              type="button"
              className="pdf-control"
              onClick={() => setZoom((current) => clampZoom(current - ZOOM_STEP))}
              disabled={zoom <= MIN_ZOOM}
              aria-label="Uzaklaştır"
              title="Uzaklaştır (−)"
            >
              <ZoomOut size={19} />
            </button>
            <button
              type="button"
              className="pdf-control pdf-zoom"
              onClick={() => setZoom(1)}
              aria-label="Genişliğe sığdır"
              title="Genişliğe sığdır (0)"
            >
              %{Math.round(zoom * 100)}
            </button>
            <button
              type="button"
              className="pdf-control"
              onClick={() => setZoom((current) => clampZoom(current + ZOOM_STEP))}
              disabled={zoom >= MAX_ZOOM}
              aria-label="Yakınlaştır"
              title="Yakınlaştır (+)"
            >
              <ZoomIn size={19} />
            </button>

            <span
              className="pdf-controls__divider pdf-controls__divider--fullscreen"
              aria-hidden="true"
            />

            <button
              type="button"
              className="pdf-control pdf-fullscreen-control"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
              title={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
            >
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
          </div>
        </>
      )}

      {status === 'loading' && (
        <div className="pdf-overlay" role="status" aria-live="polite">
          <div className="pdf-overlay__card">
            <LoaderCircle size={30} className="spin" aria-hidden="true" />
            <strong>Kitap açılıyor…</strong>
            <span className="pdf-overlay__bar" aria-hidden="true">
              <span style={{ width: `${progressBarWidth}%` }} />
            </span>
            <span className="pdf-overlay__hint">Sayfalar hazırlanıyor</span>
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="pdf-overlay" role="alert">
          <div className="pdf-overlay__card pdf-overlay__card--error">
            <CircleAlert size={32} aria-hidden="true" />
            <strong>PDF açılamadı</strong>
            <p>{errorText}</p>
            <div className="pdf-overlay__actions">
              <button type="button" className="reader-btn" onClick={retry}>
                <RefreshCw size={16} aria-hidden="true" />
                Tekrar dene
              </button>
              <Link to="/" className="reader-btn reader-btn--ghost">
                <ArrowLeft size={16} aria-hidden="true" />
                Kitaplığa dön
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
