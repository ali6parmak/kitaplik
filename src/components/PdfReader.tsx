import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Link } from 'react-router-dom';
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  RenderTask,
  TextLayer as PdfTextLayer,
} from 'pdfjs-dist';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Highlighter,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Quote,
  RefreshCw,
  StickyNote,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ANNOTATION_COLORS,
  DEFAULT_ANNOTATION_COLOR,
  MAX_ANNOTATION_TEXT_LENGTH,
  getAnnotationColor,
  type AnnotationColor,
  type AnnotationInput,
  type PdfAnnotation,
  type TrackedTerm,
} from '../../shared/types';
import type { BookDetail } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { describePdfError, loadPdfJs } from '../lib/pdf';
import {
  resolveReaderAppearancePalette,
  type ReaderAppearanceMode,
} from '../../shared/readerAppearance';
import { applyPdfAppearanceToCanvas } from '../lib/readerAppearance';
import { rangeFromTextOffsets } from '../lib/cssHighlights';
import { findTrackedTermMatches } from '../../shared/termMatching';
import type { PdfViewMode } from '../lib/readerPrefs';
import { useAppTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import { NoteEditorDialog } from './NoteEditorDialog';
import { QuoteCardDialog } from './QuoteCardDialog';
import { VisualQuoteDialog } from './VisualQuoteDialog';
import type { VisualQuoteTrigger } from '../lib/visualQuote';
import { snapshotCanvas } from '../lib/visualQuoteSnapshot';
import { normalizeExternalUrl } from '../../shared/pdfLinks';
import { openExternalUrl } from '../lib/externalLinks';
import { t } from '../lib/i18n';


export interface AnnotationJumpTarget {
  annotationId?: string;
  page: number;
  nonce: number;
}

interface PdfReaderProps {
  book: BookDetail;
  viewMode: PdfViewMode;
  appearanceMode: ReaderAppearanceMode;
  appearanceStrength: number;
  onPageCountKnown?: (pageCount: number) => void;
  backHref: string;
  annotations: PdfAnnotation[];
  onCreateAnnotation: (input: AnnotationInput) => Promise<PdfAnnotation>;
  onOpenAnnotation: (annotationId: string) => void;
  jumpTarget: AnnotationJumpTarget | null;
  visualQuoteRef?: VisualQuoteTrigger;
  trackedTerms: TrackedTerm[];
  onTrackText?: (text: string) => void;
  onPageChange?: (page: number) => void;
  onDocumentChange?: (document: PDFDocumentProxy | null) => void;
}

const NO_ANNOTATIONS: PdfAnnotation[] = [];

interface SelectionTarget {
  pageNumber: number;
  text: string;
  rects: { x: number; y: number; width: number; height: number }[];
  toolbar: { left: number; top: number };
}

const SELECTION_TOOLBAR_WIDTH = 450;
const SELECTION_TOOLBAR_HEIGHT = 44;
const SELECTION_TOOLBAR_GAP = 8;
const SELECTION_TOOLBAR_MARGIN = 12;
const SELECTION_TOOLBAR_TOP_INSET = 76;

function pdfPageFromNode(node: Node | null): HTMLElement | null {
  const element = node instanceof Element ? node : (node?.parentElement ?? null);
  return element?.closest<HTMLElement>('.pdf-page') ?? null;
}

function selectionToolbarPosition(bounds: DOMRect): { left: number; top: number } {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const center = bounds.left + bounds.width / 2;
  const maxLeft = Math.max(
    SELECTION_TOOLBAR_MARGIN,
    viewportWidth - SELECTION_TOOLBAR_WIDTH - SELECTION_TOOLBAR_MARGIN,
  );
  const left = Math.min(
    maxLeft,
    Math.max(SELECTION_TOOLBAR_MARGIN, center - SELECTION_TOOLBAR_WIDTH / 2),
  );

  // Touch browsers usually draw their native text menu above the selection,
  // so place ours below it when there is room. A mouse-driven toolbar prefers
  // the space above the selection.
  const preferBelow = window.matchMedia('(pointer: coarse)').matches;
  const fitsAbove =
    bounds.top - SELECTION_TOOLBAR_GAP - SELECTION_TOOLBAR_HEIGHT >=
    SELECTION_TOOLBAR_TOP_INSET;
  const fitsBelow =
    bounds.bottom + SELECTION_TOOLBAR_GAP + SELECTION_TOOLBAR_HEIGHT <=
    viewportHeight - SELECTION_TOOLBAR_MARGIN;
  const placeAbove = preferBelow ? !fitsBelow && fitsAbove : fitsAbove || !fitsBelow;
  const rawTop = placeAbove
    ? bounds.top - SELECTION_TOOLBAR_HEIGHT - SELECTION_TOOLBAR_GAP
    : bounds.bottom + SELECTION_TOOLBAR_GAP;
  const maxTop = Math.max(
    SELECTION_TOOLBAR_TOP_INSET,
    viewportHeight - SELECTION_TOOLBAR_HEIGHT - SELECTION_TOOLBAR_MARGIN,
  );
  const top = Math.min(maxTop, Math.max(SELECTION_TOOLBAR_TOP_INSET, rawTop));

  return { left, top };
}

interface NoteTarget {
  pageNumber: number;
  text: string;
  rects: { x: number; y: number; width: number; height: number }[];
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function roundRect(value: number): number {
  return Math.round(value * 10000) / 10000;
}

interface SelectionBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Merge selection fragments that sit on the same line into clean rectangles. */
function mergeSelectionBoxes(boxes: SelectionBox[]): SelectionBox[] {
  const merged: SelectionBox[] = [];
  const sorted = [...boxes].sort((a, b) => a.top - b.top || a.left - b.left);

  for (const box of sorted) {
    const height = box.bottom - box.top;
    const target = merged.find((current) => {
      const verticalOverlap =
        Math.min(current.bottom, box.bottom) - Math.max(current.top, box.top);
      const horizontalGap =
        Math.max(box.left, current.left) - Math.min(box.right, current.right);
      return (
        verticalOverlap > Math.min(current.bottom - current.top, height) * 0.5 &&
        horizontalGap <= 3
      );
    });

    if (target) {
      target.left = Math.min(target.left, box.left);
      target.right = Math.max(target.right, box.right);
      target.top = Math.min(target.top, box.top);
      target.bottom = Math.max(target.bottom, box.bottom);
    } else {
      merged.push({ ...box });
    }
  }

  return merged;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;
const SPREAD_GAP = 10;

type Status = 'loading' | 'ready' | 'error';

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));
}

function toSpreadStart(page: number): number {
  return page % 2 === 0 ? page - 1 : page;
}

interface PdfPageViewProps {
  pdfDocument: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  lazy: boolean;
  placeholderRatio?: number | null;
  annotations: PdfAnnotation[];
  activeAnnotationId: string | null;
  onOpenAnnotation: (annotationId: string) => void;
  appearanceMode: ReaderAppearanceMode;
  appearanceStrength: number;
  pagePaper: string;
  pageInk: string;
  trackedTerms: TrackedTerm[];
  onOpenExternalLink: (url: string) => void;
  onNavigateToPage: (page: number) => void;
}

interface PdfPageLink {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  url?: string;
  page?: number;
}

async function resolvePdfDestinationPage(
  pdfDocument: PDFDocumentProxy,
  dest: unknown,
): Promise<number | null> {
  let explicit: unknown = dest;
  if (typeof explicit === 'string') {
    explicit = await pdfDocument.getDestination(explicit);
  }
  if (!Array.isArray(explicit) || explicit.length === 0) return null;
  const first: unknown = explicit[0];
  try {
    if (typeof first === 'number' && Number.isFinite(first) && first >= 0) {
      return Math.floor(first) + 1;
    }
    if (first && typeof first === 'object') {
      const index = await pdfDocument.getPageIndex(
        first as { num: number; gen: number },
      );
      if (Number.isInteger(index) && index >= 0) return index + 1;
    }
  } catch {
    // Unsupported or broken destination; the link is simply not rendered.
  }
  return null;
}

/**
 * One PDF page. In continuous mode it only renders when it approaches the
 * viewport, so long PDFs stay light while still forming one long strip.
 */
const PdfPageView = memo(function PdfPageView({
  pdfDocument,
  pageNumber,
  width,
  lazy,
  placeholderRatio,
  annotations,
  activeAnnotationId,
  onOpenAnnotation,
  appearanceMode,
  appearanceStrength,
  pagePaper,
  pageInk,
  trackedTerms,
  onOpenExternalLink,
  onNavigateToPage,
}: PdfPageViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [shouldRender, setShouldRender] = useState(!lazy);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [ratio, setRatio] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [links, setLinks] = useState<PdfPageLink[]>([]);
  const [termHighlights, setTermHighlights] = useState<
    Array<{ id: string; color: AnnotationColor; x: number; y: number; width: number; height: number }>
  >([]);

  useEffect(() => {
    if (!lazy) {
      setShouldRender(true);
      return;
    }
    if (shouldRender) return;

    const element = containerRef.current;
    if (!element) return;

    if (typeof IntersectionObserver === 'undefined') {
      setShouldRender(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldRender(true);
          observer.disconnect();
        }
      },
      { root: null, rootMargin: '1000px 0px', threshold: 0.01 },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [lazy, shouldRender]);

  useEffect(() => {
    if (!shouldRender) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let renderTask: RenderTask | undefined;
    let textLayer: PdfTextLayer | undefined;
    const textLayerDiv = textLayerRef.current;
    textLayerDiv?.replaceChildren();
    setLinks([]);
    setStatus('loading');
    setErrorText(null);

    void (async () => {
      try {
        const page = await pdfDocument.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        setRatio(baseViewport.width / baseViewport.height);

        const cssScale = width / baseViewport.width;
        const deviceScale = Math.min(window.devicePixelRatio || 1, 2);
        const cssViewport = page.getViewport({ scale: cssScale });
        const pixelViewport = page.getViewport({ scale: cssScale * deviceScale });

        canvas.width = Math.max(1, Math.floor(pixelViewport.width));
        canvas.height = Math.max(1, Math.floor(pixelViewport.height));
        canvas.style.width = `${Math.round(cssViewport.width)}px`;
        canvas.style.height = `${Math.round(cssViewport.height)}px`;

        // Chromium/WebView2 enables ClearType/LCD subpixel text only for
        // opaque canvases. That produces coloured glyph-edge pixels which the
        // themed PDF appearance pass cannot distinguish from illustration
        // colours. Use an alpha-enabled context with an explicit white
        // background so PDF text is rendered with the same grayscale
        // antialiasing on every platform.
        const canvasContext = canvas.getContext('2d', {
          alpha: true,
          willReadFrequently: true,
        });
        if (!canvasContext) throw new Error('Canvas 2D context is unavailable.');
        renderTask = page.render({
          canvas: null,
          canvasContext,
          viewport: pixelViewport,
          // PDF.js falls back to an opaque white fill when `background` is
          // falsy, so pass an explicitly transparent fill for themed modes.
          // That preserves glyph coverage in the alpha channel and lets the
          // appearance pass blend antialiased coloured text over theme paper
          // instead of leaving white-blended halos around it.
          background:
            appearanceMode === 'original'
              ? '#ffffff'
              : 'rgba(0, 0, 0, 0)',
        });

        // The invisible text layer sits above the canvas and makes the page's
        // text selectable and copyable. Its positioning depends on the PDF.js
        // text-layer CSS variables, set here for this page's current scale.
        const textLayerReady =
          textLayerDiv !== null
            ? (async () => {
                try {
                  const pdfjs = await loadPdfJs();
                  if (cancelled) return;
                  const textContent = await page.getTextContent();
                  if (cancelled) return;

                  textLayerDiv.style.setProperty('--scale-factor', String(cssScale));
                  textLayerDiv.style.setProperty('--user-unit', '1');
                  textLayerDiv.style.setProperty('--total-scale-factor', String(cssScale));
                  textLayerDiv.style.setProperty('--scale-round-x', '1px');
                  textLayerDiv.style.setProperty('--scale-round-y', '1px');

                  textLayer = new pdfjs.TextLayer({
                    textContentSource: textContent,
                    container: textLayerDiv,
                    viewport: cssViewport,
                  });
                  await textLayer.render();
                  if (cancelled) return;
                  textLayerDiv.style.width = `${Math.round(cssViewport.width)}px`;
                  textLayerDiv.style.height = `${Math.round(cssViewport.height)}px`;
                } catch (error) {
                  if (!cancelled) {
                    console.warn(
                      '[kitaplik] Metin katmanı oluşturulamadı:',
                      pageNumber,
                      error,
                    );
                  }
                }
              })()
            : Promise.resolve();

        const linksReady = (async () => {
          const resolvedLinks: PdfPageLink[] = [];
          try {
            const pageAnnotations = await page.getAnnotations({
              intent: 'display',
            });
            if (cancelled) return resolvedLinks;

            for (const annotation of pageAnnotations) {
              if (annotation.subtype !== 'Link') continue;
              const rawRect = Array.isArray(annotation.rect)
                ? (annotation.rect as unknown[]).map(Number)
                : null;
              if (
                !rawRect ||
                rawRect.length !== 4 ||
                rawRect.some((value) => !Number.isFinite(value))
              ) {
                continue;
              }

              const url =
                typeof annotation.url === 'string'
                  ? normalizeExternalUrl(annotation.url)
                  : null;
              const destinationPage = url
                ? null
                : await resolvePdfDestinationPage(
                    pdfDocument,
                    annotation.dest,
                  );
              if (!url && destinationPage === null) continue;

              const [x1, y1] = cssViewport.convertToViewportPoint(
                rawRect[0],
                rawRect[1],
              );
              const [x2, y2] = cssViewport.convertToViewportPoint(
                rawRect[2],
                rawRect[3],
              );
              const left = Math.min(x1, x2);
              const top = Math.min(y1, y2);
              const linkWidth = Math.abs(x2 - x1);
              const linkHeight = Math.abs(y2 - y1);
              if (linkWidth < 1 || linkHeight < 1) continue;

              resolvedLinks.push({
                id: `${pageNumber}-${String(annotation.id ?? resolvedLinks.length)}-${resolvedLinks.length}`,
                left,
                top,
                width: linkWidth,
                height: linkHeight,
                url: url ?? undefined,
                page: destinationPage ?? undefined,
              });
            }
          } catch (error) {
            if (!cancelled) {
              console.warn(
                '[kitaplik] PDF bağlantıları çözümlenemedi:',
                pageNumber,
                error,
              );
            }
          }
          return resolvedLinks;
        })();

        const [, , resolvedLinks] = await Promise.all([
          renderTask.promise,
          textLayerReady,
          linksReady,
        ]);
        if (!cancelled) {
          if (appearanceMode !== 'original') {
            applyPdfAppearanceToCanvas(
              canvas,
              appearanceMode,
              appearanceStrength,
              { paper: pagePaper, ink: pageInk },
            );
          }
          setLinks(resolvedLinks);
          setStatus('ready');
        }
      } catch (error) {
        if (cancelled) return;
        if ((error as { name?: string }).name === 'RenderingCancelledException') return;
        console.error('[kitaplik] Sayfa çizilemedi:', pageNumber, error);
        textLayer?.cancel();
        textLayerDiv?.replaceChildren();
        setErrorText(t("Bu sayfa görüntülenemedi."));
        setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayer?.cancel();
    };
  }, [
    pdfDocument,
    pageNumber,
    width,
    shouldRender,
    attempt,
    appearanceMode,
    appearanceStrength,
    pagePaper,
    pageInk,
  ]);

  useEffect(() => {
    const pageElement = containerRef.current;
    const textLayerElement = textLayerRef.current;
    if (
      status !== 'ready' ||
      !pageElement ||
      !textLayerElement ||
      trackedTerms.length === 0
    ) {
      setTermHighlights([]);
      return;
    }
    const pageRect = pageElement.getBoundingClientRect();
    if (pageRect.width <= 0 || pageRect.height <= 0) {
      setTermHighlights([]);
      return;
    }
    const rawText = textLayerElement.textContent ?? '';
    const matches = findTrackedTermMatches(rawText, trackedTerms, 500);
    const next: Array<{
      id: string;
      color: AnnotationColor;
      x: number;
      y: number;
      width: number;
      height: number;
    }> = [];
    for (const match of matches) {
      const range = rangeFromTextOffsets(textLayerElement, match.start, match.end);
      if (!range) continue;
      const boxes: SelectionBox[] = [];
      for (const rect of Array.from(range.getClientRects())) {
        const left = Math.max(rect.left, pageRect.left);
        const top = Math.max(rect.top, pageRect.top);
        const right = Math.min(rect.right, pageRect.right);
        const bottom = Math.min(rect.bottom, pageRect.bottom);
        if (right - left > 1 && bottom - top > 1) {
          boxes.push({ left, top, right, bottom });
        }
      }
      mergeSelectionBoxes(boxes).forEach((box, index) => {
        const x = clampUnit((box.left - pageRect.left) / pageRect.width);
        const right = clampUnit((box.right - pageRect.left) / pageRect.width);
        const y = clampUnit((box.top - pageRect.top) / pageRect.height);
        const bottom = clampUnit((box.bottom - pageRect.top) / pageRect.height);
        next.push({
          id: `${match.termId}-${match.start}-${index}`,
          color: match.color,
          x: roundRect(x),
          y: roundRect(y),
          width: roundRect(Math.max(0, right - x)),
          height: roundRect(Math.max(0, bottom - y)),
        });
      });
    }
    setTermHighlights(next);
  }, [status, trackedTerms, width, attempt, appearanceMode, pageNumber]);

  const displayRatio = ratio ?? placeholderRatio ?? 2 / 3;
  const themed = appearanceMode !== 'original';

  return (
    <div
      ref={containerRef}
      className={`pdf-page ${status === 'ready' ? 'is-ready' : ''} ${
        themed ? 'is-themed' : ''
      }`}
      data-page-number={pageNumber}
      style={
        {
          width,
          height: Math.round(width / displayRatio),
          '--pdf-page-paper': pagePaper,
          '--pdf-page-ink': pageInk,
        } as CSSProperties
      }
    >
      <canvas
        ref={canvasRef}
        className="pdf-page__canvas"
        role="img"
        aria-label={t("Sayfa {0}", [pageNumber])}
        style={{ display: status === 'ready' ? 'block' : 'none' }}
      />
      <div ref={textLayerRef} className="textLayer" />
      <div className="pdf-link-layer">
        {links.map((link) =>
          link.url ? (
            <a
              key={link.id}
              className="pdf-link"
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("Bağlantıyı aç: {0}", [link.url])}
              title={t("Bağlantıyı aç: {0}", [link.url])}
              style={{
                left: link.left,
                top: link.top,
                width: link.width,
                height: link.height,
              }}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onOpenExternalLink(link.url!);
              }}
            />
          ) : link.page ? (
            <button
              key={link.id}
              type="button"
              className="pdf-link"
              aria-label={t("Sayfaya git: {0}", [link.page])}
              title={t("Sayfaya git: {0}", [link.page])}
              style={{
                left: link.left,
                top: link.top,
                width: link.width,
                height: link.height,
              }}
              onClick={(event) => {
                event.stopPropagation();
                onNavigateToPage(link.page!);
              }}
            />
          ) : null,
        )}
      </div>
      <div className="pdf-term-layer" aria-hidden="true">
        {termHighlights.map((highlight) => (
          <span
            key={highlight.id}
            className="pdf-term-highlight"
            style={
              {
                left: `${highlight.x * 100}%`,
                top: `${highlight.y * 100}%`,
                width: `${highlight.width * 100}%`,
                height: `${highlight.height * 100}%`,
                '--term-color': getAnnotationColor(highlight.color).value,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="pdf-annotations" aria-hidden="true">
        {annotations.map((annotation) => {
          const color = getAnnotationColor(annotation.color).value;
          return annotation.rects.map((rect, index) => (
            <span
              key={`${annotation.id}-${index}`}
              data-annotation-id={annotation.id}
              className={`pdf-annotation-rect pdf-annotation-rect--${annotation.kind} ${
                activeAnnotationId === annotation.id ? 'is-flash' : ''
              }`}
              style={
                {
                  left: `${rect.x * 100}%`,
                  top: `${rect.y * 100}%`,
                  width: `${rect.width * 100}%`,
                  height: `${rect.height * 100}%`,
                  '--annotation-color': color,
                } as CSSProperties
              }
            />
          ));
        })}
      </div>
      <div className="pdf-note-markers">
        {annotations
          .filter((annotation) => annotation.kind === 'note' && annotation.rects.length > 0)
          .map((annotation) => {
            const first = annotation.rects[0];
            const color = getAnnotationColor(annotation.color).value;
            const left = Math.min(0.98, Math.max(0.02, first.x + first.width));
            const top = Math.min(0.98, Math.max(0.03, first.y));
            return (
              <button
                key={annotation.id}
                type="button"
                data-annotation-id={annotation.id}
                className={`pdf-note-marker ${
                  activeAnnotationId === annotation.id ? 'is-flash' : ''
                }`}
                style={
                  {
                    left: `${left * 100}%`,
                    top: `${top * 100}%`,
                    '--annotation-color': color,
                  } as CSSProperties
                }
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenAnnotation(annotation.id);
                }}
                aria-label={t("Notu aç: {0}", [annotation.text.slice(0, 80)])}
                title={t("Notu aç")}
              >
                <StickyNote size={11} aria-hidden="true" />
              </button>
            );
          })}
      </div>
      {status !== 'ready' &&
        (status === 'error' ? (
          <div className="pdf-page__error" role="alert">
            <CircleAlert size={22} aria-hidden="true" />
            <span>{errorText ?? t("Bu sayfa görüntülenemedi.")}</span>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setAttempt((current) => current + 1);
              }}
            >
              <RefreshCw size={13} aria-hidden="true" />
              {t("Tekrar dene")}
            </button>
          </div>
        ) : (
          <div className="pdf-page__placeholder" aria-hidden="true" />
        ))}
    </div>
  );
});

export function PdfReader({
  book,
  viewMode,
  appearanceMode,
  appearanceStrength,
  onPageCountKnown,
  backHref,
  annotations,
  onCreateAnnotation,
  onOpenAnnotation,
  jumpTarget,
  visualQuoteRef,
  trackedTerms,
  onTrackText,
  onPageChange,
  onDocumentChange,
}: PdfReaderProps) {
  const initialPage = Math.max(1, book.currentPage || 1);

  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(book.pageCount ?? 0);
  const [page, setPage] = useState(initialPage);
  const [pageField, setPageField] = useState(String(initialPage));
  const [zoom, setZoom] = useState(1);
  const [status, setStatus] = useState<Status>('loading');
  const [loadProgress, setLoadProgress] = useState(0);
  const [errorText, setErrorText] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [stageElement, setStageElement] = useState<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [defaultRatio, setDefaultRatio] = useState<number | null>(null);
  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);
  const [selectionTarget, setSelectionTarget] = useState<SelectionTarget | null>(null);
  const [noteTarget, setNoteTarget] = useState<NoteTarget | null>(null);
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [quoteText, setQuoteText] = useState<string | null>(null);
  const [visualQuoteSource, setVisualQuoteSource] =
    useState<HTMLCanvasElement | null>(null);
  const [annotationBusy, setAnnotationBusy] = useState(false);

  const { theme } = useAppTheme();
  const { notify } = useToast();
  const readerRef = useRef<HTMLDivElement>(null);
  const lastSavedPage = useRef(initialPage);
  const pendingProgressPageRef = useRef<number | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const onPageCountKnownRef = useRef(onPageCountKnown);
  const lastModeRef = useRef<PdfViewMode | null>(null);
  const activeAnnotationTimerRef = useRef<number | null>(null);
  const lastJumpNonceRef = useRef<number | null>(null);
  const onPageChangeRef = useRef(onPageChange);
  const onDocumentChangeRef = useRef(onDocumentChange);

  useEffect(() => {
    onPageChangeRef.current = onPageChange;
  }, [onPageChange]);

  useEffect(() => {
    onDocumentChangeRef.current = onDocumentChange;
  }, [onDocumentChange]);

  const annotationsByPage = useMemo(() => {
    const map = new Map<number, PdfAnnotation[]>();
    for (const annotation of annotations) {
      const existing = map.get(annotation.page);
      if (existing) existing.push(annotation);
      else map.set(annotation.page, [annotation]);
    }
    return map;
  }, [annotations]);

  const appearancePalette = useMemo(
    () =>
      resolveReaderAppearancePalette(appearanceMode, {
        paper: theme.tokens['--paper'],
        ink: theme.tokens['--ink'],
      }),
    [appearanceMode, theme],
  );
  const appearanceThemed = appearanceMode !== 'original';
  const pagePaper = appearanceThemed ? appearancePalette.paper : '#ffffff';
  const pageInk = appearanceThemed ? appearancePalette.ink : '#000000';
  const effectiveAppearanceStrength = appearanceThemed ? appearanceStrength : 1;
  const pageAppearanceProps = {
    appearanceMode,
    appearanceStrength: effectiveAppearanceStrength,
    pagePaper,
    pageInk,
  };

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
    onDocumentChangeRef.current?.(null);
    setDefaultRatio(null);
    lastModeRef.current = null;

    void (async () => {
      try {
        const pdfjs = await loadPdfJs();
        if (cancelled) return;
        if (!book.fileUrl) throw new Error(t("PDF adresi bulunamadı."));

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
        onDocumentChangeRef.current?.(pdf);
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
    // Page count updates from the parent must not restart the document.
  }, [book.id, book.fileUrl, reloadKey]);

  useEffect(() => {
    if (status === 'ready') onPageChangeRef.current?.(page);
  }, [page, status]);

  // Track the width available to the pages.
  useEffect(() => {
    if (!stageElement) return;

    const update = () => setStageWidth(stageElement.clientWidth);
    update();

    const observer = new ResizeObserver(update);
    observer.observe(stageElement);
    return () => observer.disconnect();
  }, [stageElement]);

  // The first page gives a good placeholder ratio for pages that have not been
  // measured yet (most PDFs use the same paper size throughout).
  useEffect(() => {
    if (!pdfDocument) {
      setDefaultRatio(null);
      return;
    }

    let cancelled = false;
    void pdfDocument
      .getPage(1)
      .then((firstPage) => {
        if (cancelled) return;
        const base = firstPage.getViewport({ scale: 1 });
        setDefaultRatio(base.width / base.height);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [pdfDocument]);

  const ready = status === 'ready' && pdfDocument !== null;
  const totalPages = numPages || book.pageCount || 0;
  const spreadStart = toSpreadStart(page);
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
      const highest = numPages || 1;
      const next = Math.min(highest, Math.max(1, target));
      setPage(next);
      if (viewMode === 'continuous') scrollToPageElement(next);
    },
    [numPages, scrollToPageElement, viewMode],
  );

  const handleOpenPdfExternalLink = useCallback(
    (url: string) => {
      void openExternalUrl(url).catch((error) => {
        notify(
          error instanceof Error && error.message
            ? error.message
            : t("Bağlantı açılamadı."),
          'error',
        );
      });
    },
    [notify],
  );

  useEffect(() => {
    if (!jumpTarget) return;
    if (lastJumpNonceRef.current === jumpTarget.nonce) return;
    lastJumpNonceRef.current = jumpTarget.nonce;

    setSelectionTarget(null);
    setActiveAnnotationId(jumpTarget.annotationId ?? null);
    if (activeAnnotationTimerRef.current !== null) {
      window.clearTimeout(activeAnnotationTimerRef.current);
      activeAnnotationTimerRef.current = null;
    }
    if (jumpTarget.annotationId) {
      activeAnnotationTimerRef.current = window.setTimeout(() => {
        setActiveAnnotationId(null);
        activeAnnotationTimerRef.current = null;
      }, 3200);
    }
    jumpToPage(jumpTarget.page);
  }, [jumpTarget, jumpToPage]);

  useEffect(
    () => () => {
      if (activeAnnotationTimerRef.current !== null) {
        window.clearTimeout(activeAnnotationTimerRef.current);
      }
    },
    [],
  );

  // After jumping from the notes panel, bring the highlighted passage into view.
  useEffect(() => {
    if (!activeAnnotationId || status !== 'ready' || !stageElement) return;

    const timer = window.setTimeout(() => {
      const elements = stageElement.querySelectorAll<HTMLElement>('[data-annotation-id]');
      const target = Array.from(elements).find(
        (element) => element.dataset.annotationId === activeAnnotationId,
      );
      target?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
    }, 120);

    return () => window.clearTimeout(timer);
  }, [activeAnnotationId, page, stageElement, status, viewMode]);

  useEffect(() => {
    setSelectionTarget(null);
  }, [viewMode]);

  useEffect(() => {
    // Continuous scrolling can move to another page without the user leaving
    // the text selection. Keep the toolbar there until an actual click.
    if (viewMode !== 'continuous') setSelectionTarget(null);
  }, [page, viewMode]);

  const captureSelection = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      setSelectionTarget(null);
      return;
    }

    const text = selection.toString().replace(/\s+/g, ' ').trim();
    if (!text) {
      setSelectionTarget(null);
      return;
    }

    const range = selection.getRangeAt(0);
    const startPage = pdfPageFromNode(range.startContainer);
    const endPage = pdfPageFromNode(range.endContainer);
    if (!startPage || startPage !== endPage) {
      setSelectionTarget(null);
      return;
    }

    const pageNumber = Number(startPage.dataset.pageNumber);
    const pageRect = startPage.getBoundingClientRect();
    if (!pageNumber || pageRect.width <= 0 || pageRect.height <= 0) {
      setSelectionTarget(null);
      return;
    }

    const boxes: SelectionBox[] = [];
    for (const rect of Array.from(range.getClientRects())) {
      const left = Math.max(rect.left, pageRect.left);
      const top = Math.max(rect.top, pageRect.top);
      const right = Math.min(rect.right, pageRect.right);
      const bottom = Math.min(rect.bottom, pageRect.bottom);
      if (right - left > 1 && bottom - top > 1) {
        boxes.push({ left, top, right, bottom });
      }
    }
    if (boxes.length === 0) {
      setSelectionTarget(null);
      return;
    }

    const rects = mergeSelectionBoxes(boxes)
      .map((box) => {
        const x = clampUnit((box.left - pageRect.left) / pageRect.width);
        const right = clampUnit((box.right - pageRect.left) / pageRect.width);
        const y = clampUnit((box.top - pageRect.top) / pageRect.height);
        const bottom = clampUnit((box.bottom - pageRect.top) / pageRect.height);
        return {
          x: roundRect(x),
          y: roundRect(y),
          width: roundRect(Math.max(0, right - x)),
          height: roundRect(Math.max(0, bottom - y)),
        };
      })
      .filter((rect) => rect.width > 0.001 && rect.height > 0.001);

    if (rects.length === 0) {
      setSelectionTarget(null);
      return;
    }

    setSelectionTarget({
      pageNumber,
      text: text.slice(0, MAX_ANNOTATION_TEXT_LENGTH),
      rects,
      toolbar: selectionToolbarPosition(range.getBoundingClientRect()),
    });
  }, []);

  useEffect(() => {
    const isUiTarget = (target: EventTarget | null) =>
      target instanceof Element &&
      Boolean(target.closest('.pdf-selection-toolbar, dialog'));

    const handleOutsideClick = (event: Event) => {
      if (isUiTarget(event.target)) return;
      // Clicking words in the text layer is how new selections (double-click,
      // drag) begin; captureSelection will decide whether to keep the toolbar.
      const target = event.target;
      const inPdfText =
        target instanceof Element && Boolean(target.closest('.pdf-page .textLayer'));
      if (inPdfText) return;
      setSelectionTarget(null);
      window.getSelection()?.removeAllRanges();
    };

    const gestureStart = { top: 0, left: 0, windowY: 0 };
    const handlePointerDown = (event: PointerEvent) => {
      if (isUiTarget(event.target)) return;
      const stage = document.querySelector<HTMLElement>('.pdf-stage');
      gestureStart.top = stage?.scrollTop ?? 0;
      gestureStart.left = stage?.scrollLeft ?? 0;
      gestureStart.windowY = window.scrollY;
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (isUiTarget(event.target)) return;
      const stage = document.querySelector<HTMLElement>('.pdf-stage');
      // A touch/drag scroll should leave the selection (and its toolbar) alone.
      // Only a click or a new text drag should trigger selection capture here.
      const scrolled =
        (stage !== null &&
          (Math.abs(stage.scrollTop - gestureStart.top) > 1 ||
            Math.abs(stage.scrollLeft - gestureStart.left) > 1)) ||
        Math.abs(window.scrollY - gestureStart.windowY) > 1;
      if (scrolled) return;
      window.setTimeout(captureSelection, 0);
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || isUiTarget(event.target)) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const selectsWithKeyboard =
        event.shiftKey ||
        event.key.startsWith('Arrow') ||
        event.key === 'Home' ||
        event.key === 'End' ||
        event.key === 'PageUp' ||
        event.key === 'PageDown' ||
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a');
      if (selectsWithKeyboard) window.setTimeout(captureSelection, 0);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectionTarget(null);
    };

    let positionFrame = 0;
    const repositionToolbar = () => {
      positionFrame = 0;
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;

      const range = selection.getRangeAt(0);
      const startPage = pdfPageFromNode(range.startContainer);
      const endPage = pdfPageFromNode(range.endContainer);
      if (!startPage || startPage !== endPage) return;

      const toolbar = selectionToolbarPosition(range.getBoundingClientRect());
      setSelectionTarget((current) => {
        if (!current) return current;
        if (
          Math.abs(current.toolbar.left - toolbar.left) < 0.5 &&
          Math.abs(current.toolbar.top - toolbar.top) < 0.5
        ) {
          return current;
        }
        return { ...current, toolbar };
      });
    };
    const handleScrollOrResize = () => {
      if (positionFrame) return;
      positionFrame = window.requestAnimationFrame(repositionToolbar);
    };

    window.addEventListener('click', handleOutsideClick, true);
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('pointerup', handlePointerUp, true);
    window.addEventListener('keyup', handleKeyUp, true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      if (positionFrame) window.cancelAnimationFrame(positionFrame);
      window.removeEventListener('click', handleOutsideClick, true);
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('pointerup', handlePointerUp, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [captureSelection]);

  const openAnnotation = useCallback(
    (annotationId: string) => {
      setSelectionTarget(null);
      onOpenAnnotation(annotationId);
    },
    [onOpenAnnotation],
  );

  const createHighlight = async (color: AnnotationColor) => {
    if (!selectionTarget || annotationBusy) return;
    const target = selectionTarget;
    setAnnotationBusy(true);
    try {
      await onCreateAnnotation({
        page: target.pageNumber,
        kind: 'highlight',
        color,
        text: target.text,
        rects: target.rects,
      });
      window.getSelection()?.removeAllRanges();
      setSelectionTarget(null);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setAnnotationBusy(false);
    }
  };

  const openNoteComposer = () => {
    if (!selectionTarget) return;
    setNoteError(null);
    setNoteTarget({
      pageNumber: selectionTarget.pageNumber,
      text: selectionTarget.text,
      rects: selectionTarget.rects,
    });
    setSelectionTarget(null);
  };

  const closeNoteComposer = () => {
    if (noteBusy) return;
    setNoteTarget(null);
    setNoteError(null);
    window.getSelection()?.removeAllRanges();
  };

  const openQuoteCard = () => {
    if (!selectionTarget) return;
    setQuoteText(selectionTarget.text);
    setSelectionTarget(null);
    window.getSelection()?.removeAllRanges();
  };

  const openVisualQuote = useCallback(() => {
    if (status !== 'ready') {
      notify(t("PDF sayfası hazır olduğunda tekrar dene."), 'info');
      return;
    }
    const pageElement = readerRef.current?.querySelector<HTMLElement>(
      `.pdf-page[data-page-number="${page}"]`,
    );
    const canvas = pageElement?.querySelector<HTMLCanvasElement>(
      'canvas.pdf-page__canvas',
    );
    if (!canvas || canvas.width === 0 || canvas.height === 0) {
      notify(t("Bu sayfanın görüntüsü henüz hazır değil."), 'info');
      return;
    }
    setVisualQuoteSource(snapshotCanvas(canvas));
  }, [notify, page, status]);

  useEffect(() => {
    if (!visualQuoteRef) return;
    visualQuoteRef.current = openVisualQuote;
    return () => {
      if (visualQuoteRef.current === openVisualQuote) {
        visualQuoteRef.current = null;
      }
    };
  }, [openVisualQuote, visualQuoteRef]);

  const handleNoteSave = async (note: string, color: AnnotationColor) => {
    if (!noteTarget) return;
    setNoteBusy(true);
    setNoteError(null);
    try {
      await onCreateAnnotation({
        page: noteTarget.pageNumber,
        kind: 'note',
        color,
        text: noteTarget.text,
        note,
        rects: noteTarget.rects,
      });
      window.getSelection()?.removeAllRanges();
      setNoteTarget(null);
      notify(t("Not eklendi."), 'success');
    } catch (error) {
      setNoteError(errorMessage(error));
    } finally {
      setNoteBusy(false);
    }
  };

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

  // Two-page spreads always start on an odd page.
  useEffect(() => {
    if (viewMode === 'spread' && page % 2 === 0) setPage(page - 1);
  }, [page, viewMode]);

  // When the view mode changes (or the document finishes loading), position the
  // view on the current page.
  useEffect(() => {
    if (status !== 'ready' || !stageElement || stageWidth <= 0) return;
    if (lastModeRef.current === viewMode) return;
    lastModeRef.current = viewMode;

    if (viewMode === 'continuous') {
      scrollToPageElement(page);
    } else {
      stageElement.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [page, scrollToPageElement, stageElement, stageWidth, status, viewMode]);

  // Single and spread pages start at the top when a new page is shown.
  useEffect(() => {
    if (viewMode === 'continuous' || status !== 'ready' || !stageElement) return;
    stageElement.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [page, stageElement, status, viewMode]);

  // While scrolling through the continuous strip, keep the page indicator and
  // saved reading position in sync with the page crossing the reading line.
  useEffect(() => {
    if (viewMode !== 'continuous' || status !== 'ready' || !stageElement || stageWidth <= 0) {
      return;
    }

    let frame = 0;
    const update = () => {
      frame = 0;
      const pages = stageElement.querySelectorAll<HTMLElement>('[data-page-number]');
      if (pages.length === 0) return;

      const stageRect = stageElement.getBoundingClientRect();
      const anchor = stageRect.top + stageElement.clientHeight * 0.35;
      let low = 0;
      let high = pages.length - 1;
      let found = 0;

      while (low <= high) {
        const middle = (low + high) >> 1;
        const rect = pages[middle].getBoundingClientRect();
        if (rect.top <= anchor) {
          found = middle;
          low = middle + 1;
        } else {
          high = middle - 1;
        }
      }

      const nextPage = Number(pages[found].dataset.pageNumber) || 1;
      setPage((current) => (current === nextPage ? current : nextPage));
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    stageElement.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      stageElement.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [numPages, stageElement, stageWidth, status, viewMode]);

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
      console.warn('[kitaplik] Okuma ilerlemesi kaydedilemedi:', error);
    });
  }, [book.id]);

  // Save reading progress after a short pause. Flipping through several pages
  // quickly coalesces into one update instead of one full JSON rewrite per
  // page; leaving the reader flushes the latest page immediately.
  useEffect(() => {
    if (status !== 'ready') return;
    if (viewMode !== 'spread') setPageField(String(page));

    // During a mode switch to spread an even page is immediately normalised to
    // the spread start; wait for that canonical page.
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
  }, [book.id, flushProgress, page, status, viewMode]);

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

  // Keyboard shortcuts adapt to the current view mode.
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
      if (target?.closest('dialog')) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;

      // Shift + navigation keys belong to text selection, not page turning.
      if (
        event.shiftKey &&
        (event.key === 'ArrowLeft' ||
          event.key === 'ArrowRight' ||
          event.key === 'ArrowUp' ||
          event.key === 'ArrowDown' ||
          event.key === 'Home' ||
          event.key === 'End' ||
          event.key === 'PageUp' ||
          event.key === 'PageDown')
      ) {
        return;
      }

      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        setZoom((current) => clampZoom(current + ZOOM_STEP));
        return;
      }
      if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        setZoom((current) => clampZoom(current - ZOOM_STEP));
        return;
      }
      if (event.key === '0') {
        event.preventDefault();
        setZoom(1);
        return;
      }

      if (viewMode === 'continuous') {
        if (event.key === ' ') {
          const tag = target?.tagName;
          const interactive = tag === 'BUTTON' || tag === 'A' || tag === 'SELECT';
          if (interactive) return;
          event.preventDefault();
          const direction = event.shiftKey ? -1 : 1;
          stageElement?.scrollBy({
            top: direction * (stageElement?.clientHeight ?? 0) * 0.85,
            behavior: 'auto',
          });
          return;
        }

        const scrollKeys: Record<string, number> = {
          ArrowDown: 1,
          ArrowUp: -1,
          PageDown: 1,
          PageUp: -1,
        };
        const direction = scrollKeys[event.key];
        if (direction !== undefined) {
          event.preventDefault();
          const isArrow = event.key === 'ArrowDown' || event.key === 'ArrowUp';
          stageElement?.scrollBy({
            top: direction * (isArrow ? 90 : (stageElement?.clientHeight ?? 0) * 0.85),
            behavior: 'auto',
          });
          return;
        }

        if (event.key === 'Home') {
          event.preventDefault();
          jumpToPage(1);
          return;
        }
        if (event.key === 'End') {
          event.preventDefault();
          jumpToPage(numPages);
        }
        return;
      }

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
        jumpToPage(numPages);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goNext, goPrev, jumpToPage, numPages, stageElement, status, viewMode]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === readerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const commitPageField = () => {
    const parsed = Number.parseInt(pageField, 10);
    if (Number.isInteger(parsed)) {
      const next = Math.min(totalPages || 1, Math.max(1, parsed));
      setPageField(String(next));
      jumpToPage(next);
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

  const progressBarWidth = Math.max(6, Math.round(loadProgress * 100));

  return (
    <div
      className={`pdf-reader pdf-reader--${viewMode} ${
        appearanceThemed ? 'pdf-reader--themed' : ''
      }`}
      data-appearance={appearanceMode}
      ref={readerRef}
    >
      <div className="pdf-stage" ref={setStageElement}>
        {status === 'ready' && pdfDocument && stageWidth > 0 && (
          <>
            {viewMode === 'single' && (
              <div className="pdf-canvas-area">
                <PdfPageView
                  key={`single-${page}`}
                  pdfDocument={pdfDocument}
                  pageNumber={page}
                  width={pageWidth}
                  lazy={false}
                  placeholderRatio={defaultRatio}
                  annotations={annotationsByPage.get(page) ?? NO_ANNOTATIONS}
                  activeAnnotationId={activeAnnotationId}
                  onOpenAnnotation={openAnnotation}
                  trackedTerms={trackedTerms}
                  onOpenExternalLink={handleOpenPdfExternalLink}
                  onNavigateToPage={jumpToPage}
                  {...pageAppearanceProps}
                />
              </div>
            )}

            {viewMode === 'spread' && (
              <div className="pdf-canvas-area pdf-canvas-area--spread">
                <div className="pdf-spread">
                  <PdfPageView
                    key={`spread-${spreadStart}`}
                    pdfDocument={pdfDocument}
                    pageNumber={spreadStart}
                    width={spreadPageWidth}
                    lazy={false}
                    placeholderRatio={defaultRatio}
                    annotations={annotationsByPage.get(spreadStart) ?? NO_ANNOTATIONS}
                    activeAnnotationId={activeAnnotationId}
                    onOpenAnnotation={openAnnotation}
                    trackedTerms={trackedTerms}
                    onOpenExternalLink={handleOpenPdfExternalLink}
                    onNavigateToPage={jumpToPage}
                    {...pageAppearanceProps}
                  />
                  {spreadEnd > spreadStart && (
                    <PdfPageView
                      key={`spread-${spreadEnd}`}
                      pdfDocument={pdfDocument}
                      pageNumber={spreadEnd}
                      width={spreadPageWidth}
                      lazy={false}
                      placeholderRatio={defaultRatio}
                      annotations={annotationsByPage.get(spreadEnd) ?? NO_ANNOTATIONS}
                      activeAnnotationId={activeAnnotationId}
                      onOpenAnnotation={openAnnotation}
                      trackedTerms={trackedTerms}
                      onOpenExternalLink={handleOpenPdfExternalLink}
                      onNavigateToPage={jumpToPage}
                      {...pageAppearanceProps}
                    />
                  )}
                </div>
              </div>
            )}

            {viewMode === 'continuous' && (
              <div className="pdf-canvas-area pdf-canvas-area--scroll">
                <div className="pdf-scroll-pages">
                  {Array.from({ length: totalPages }, (_, index) => {
                    const pageNumber = index + 1;
                    const pageAnnotations =
                      annotationsByPage.get(pageNumber) ?? NO_ANNOTATIONS;
                    const pageHasActive = pageAnnotations.some(
                      (annotation) => annotation.id === activeAnnotationId,
                    );
                    return (
                      <PdfPageView
                        key={`scroll-${pageNumber}`}
                        pdfDocument={pdfDocument}
                        pageNumber={pageNumber}
                        width={pageWidth}
                        lazy
                        placeholderRatio={defaultRatio}
                        annotations={pageAnnotations}
                        activeAnnotationId={pageHasActive ? activeAnnotationId : null}
                        onOpenAnnotation={openAnnotation}
                        trackedTerms={trackedTerms}
                        onOpenExternalLink={handleOpenPdfExternalLink}
                        onNavigateToPage={jumpToPage}
                        {...pageAppearanceProps}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {ready && selectionTarget && (
        <div
          className="pdf-selection-toolbar"
          role="toolbar"
          aria-label={t("Seçili metin işlemleri")}
          aria-busy={annotationBusy}
          style={{ left: selectionTarget.toolbar.left, top: selectionTarget.toolbar.top }}
        >
          <div className="pdf-selection-toolbar__colors" role="group" aria-label={t("Vurgu rengi")}>
            {ANNOTATION_COLORS.map((color) => (
              <button
                key={color.id}
                type="button"
                className="pdf-selection-color"
                style={{ '--swatch': color.value } as CSSProperties}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => void createHighlight(color.id)}
                disabled={annotationBusy}
                aria-label={t("{0} ile vurgula", [t(color.label)])}
                title={t("{0} ile vurgula", [t(color.label)])}
              >
                <span aria-hidden="true" />
              </button>
            ))}
          </div>
          <span className="pdf-selection-toolbar__divider" aria-hidden="true" />
          <button
            type="button"
            className="pdf-selection-quote"
            onMouseDown={(event) => event.preventDefault()}
            onClick={openQuoteCard}
            disabled={annotationBusy}
            aria-label={t("Seçili metinden alıntı kartı oluştur")}
            title={t("Alıntı kartı oluştur")}
          >
            <Quote size={15} aria-hidden="true" />
            <span className="pdf-selection-action__label">{t("Alıntı")}</span>
          </button>
          <button
            type="button"
            className="pdf-selection-note"
            onMouseDown={(event) => event.preventDefault()}
            onClick={openNoteComposer}
            disabled={annotationBusy}
            aria-label={t("Not ekle")}
            title={t("Not ekle")}
          >
            <StickyNote size={15} aria-hidden="true" />
            <span className="pdf-selection-action__label">{t("Not ekle")}</span>
          </button>
          {onTrackText && (
            <button
              type="button"
              className="pdf-selection-term"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                const selected = selectionTarget.text;
                setSelectionTarget(null);
                window.getSelection()?.removeAllRanges();
                onTrackText(selected);
              }}
              aria-label={t("Seçili kelimeyi izle")}
              title={t("Kelimeyi izle")}
            >
              <Highlighter size={15} aria-hidden="true" />
              <span className="pdf-selection-action__label">{t("Kelimeyi izle")}</span>
            </button>
          )}
        </div>
      )}

      <NoteEditorDialog
        open={Boolean(noteTarget)}
        mode="create"
        excerpt={noteTarget?.text ?? ''}
        initialNote=""
        initialColor={DEFAULT_ANNOTATION_COLOR}
        allowEmptyNote
        busy={noteBusy}
        error={noteError}
        onSave={(note, color) => void handleNoteSave(note, color)}
        onCancel={closeNoteComposer}
      />

      <QuoteCardDialog
        open={quoteText !== null}
        excerpt={quoteText ?? ''}
        bookTitle={book.title}
        bookAuthor={book.author}
        onClose={() => setQuoteText(null)}
      />

      <VisualQuoteDialog
        open={Boolean(visualQuoteSource)}
        source={visualQuoteSource}
        bookTitle={book.title}
        bookAuthor={book.author}
        onClose={() => setVisualQuoteSource(null)}
      />

      {ready && (
        <>
          <button
            type="button"
            className="pdf-side pdf-side--prev"
            onClick={goPrev}
            disabled={!canPrev}
            aria-label={t("Önceki sayfa")}
          >
            <ChevronLeft size={26} />
          </button>
          <button
            type="button"
            className="pdf-side pdf-side--next"
            onClick={goNext}
            disabled={!canNext}
            aria-label={t("Sonraki sayfa")}
          >
            <ChevronRight size={26} />
          </button>

          <div className="pdf-controls" role="group" aria-label={t("Sayfa ve yakınlaştırma")}>
            <button
              type="button"
              className="pdf-control"
              onClick={goPrev}
              disabled={!canPrev}
              aria-label={t("Önceki sayfa")}
            >
              <ChevronLeft size={20} />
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
              <ChevronRight size={20} />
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
              <ZoomOut size={19} />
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
              aria-label={isFullscreen ? t("Tam ekrandan çık") : t("Tam ekran")}
              title={isFullscreen ? t("Tam ekrandan çık") : t("Tam ekran")}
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
            <strong>{t("Kitap açılıyor…")}</strong>
            <span className="pdf-overlay__bar" aria-hidden="true">
              <span style={{ width: `${progressBarWidth}%` }} />
            </span>
            <span className="pdf-overlay__hint">{t("Sayfalar hazırlanıyor")}</span>
          </div>
        </div>
      )}

      {status === 'error' && (
        <div className="pdf-overlay" role="alert">
          <div className="pdf-overlay__card pdf-overlay__card--error">
            <CircleAlert size={32} aria-hidden="true" />
            <strong>{t("PDF açılamadı")}</strong>
            <p>{errorText}</p>
            <div className="pdf-overlay__actions">
              <button type="button" className="reader-btn" onClick={retry}>
                <RefreshCw size={16} aria-hidden="true" />
                {t("Tekrar dene")}
              </button>
              <Link to={backHref} className="reader-btn reader-btn--ghost">
                <ArrowLeft size={16} aria-hidden="true" />
                {t("Kitaplığa dön")}
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
