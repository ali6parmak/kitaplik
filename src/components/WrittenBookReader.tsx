import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Link } from 'react-router-dom';
import { EditorContent, useEditor } from '@tiptap/react';
import { PaginationPlus } from 'tiptap-pagination-plus';
import DOMPurify from 'dompurify';
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import {
  BOOK_PAGE_SIZES,
  DEFAULT_BOOK_PAGE_SIZE,
  DEFAULT_LINE_HEIGHT,
  DEFAULT_PARAGRAPH_SPACING,
  WRITER_PAGE_LAYOUT,
  type AnnotationColor,
  type BookDetail,
  type TrackedTerm,
} from '../../shared/types';
import {
  countWordsInHtml,
  formatDate,
  formatNumber,
  readingMinutes,
} from '../lib/format';
import {
  clampWriterZoom,
  getWriterFitScale,
  getWriterPageFrame,
  writerFrameKey,
} from '../lib/writerLayout';
import { createBookTextExtensions } from '../lib/writerExtensions';
import { applyBionicToHtml } from '../lib/bionicDom';
import {
  getHighlightSupport,
  rangeFromTextOffsets,
} from '../lib/cssHighlights';
import { findTrackedTermMatches } from '../../shared/termMatching';
import { PageZoomControls } from './PageZoomControls';
import { t } from '../lib/i18n';


interface WrittenBookReaderProps {
  book: BookDetail;
  trackedTerms: TrackedTerm[];
  bionicReading?: boolean;
}

const TERM_HIGHLIGHT_COLOR_NAMES = ['yellow', 'green', 'blue', 'pink'] as const;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Read-only paginated view for books written in the app. It uses the same
 * Tiptap + PaginationPlus layout as the writer and PDF export, so page breaks
 * and page counts stay consistent across all three views.
 */
export default function WrittenBookReader({
  book,
  trackedTerms,
  bionicReading = false,
}: WrittenBookReaderProps) {
  const pageSize = book.pageSize ?? DEFAULT_BOOK_PAGE_SIZE;
  const lineHeight = book.lineHeight ?? DEFAULT_LINE_HEIGHT;
  const paragraphSpacing = book.paragraphSpacing ?? DEFAULT_PARAGRAPH_SPACING;
  const safeHtml = useMemo(() => DOMPurify.sanitize(book.content ?? ''), [book.content]);
  const [initialContent] = useState(() =>
    bionicReading ? applyBionicToHtml(safeHtml) : safeHtml,
  );
  const words = useMemo(() => countWordsInHtml(safeHtml), [safeHtml]);
  const pageFrame = useMemo(() => getWriterPageFrame(pageSize), [pageSize]);
  const frameKey = useMemo(() => writerFrameKey(pageFrame), [pageFrame]);
  const appliedFrameRef = useRef(frameKey);
  const bionicAppliedRef = useRef(bionicReading);

  const scrollRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const editorWrapRef = useRef<HTMLDivElement>(null);
  const pageInputRef = useRef<HTMLInputElement>(null);
  const pageCountRef = useRef(1);
  const scrollFrameRef = useRef(0);

  const [stageWidth, setStageWidth] = useState(0);
  const [editorHeight, setEditorHeight] = useState(0);
  const [pageCount, setPageCount] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageField, setPageField] = useState('1');
  const [zoom, setZoom] = useState(1);

  const fitScale = getWriterFitScale(stageWidth, pageFrame.pageWidth);
  const pageScale = Math.min(2.5, Math.max(0.25, fitScale * zoom));
  const pageFitted = fitScale < 0.999;

  const editor = useEditor({
    editable: false,
    extensions: [
      ...createBookTextExtensions(),
      PaginationPlus.configure({
        ...BOOK_PAGE_SIZES[pageSize],
        pageGap: WRITER_PAGE_LAYOUT.pageGap,
        contentMarginTop: WRITER_PAGE_LAYOUT.contentMarginTop,
        contentMarginBottom: WRITER_PAGE_LAYOUT.contentMarginBottom,
        pageBreakBackground: 'var(--reader-background)',
        pageGapBorderColor: 'transparent',
        footerRight: t("Sayfa {page}"),
      }),
    ],
    content: initialContent,
    editorProps: {
      attributes: {
        class: 'prose writer-editor written-page-editor',
        'aria-label': t("Kitap sayfası"),
        spellcheck: 'false',
      },
    },
  });

  const updateEditorPageSize = useCallback(() => {
    if (!editor) return;
    try {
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
    } catch {
      // The editor view may not be mounted yet.
    }
  }, [editor, pageFrame]);

  useEffect(() => {
    if (!editor || bionicAppliedRef.current === bionicReading) return;
    bionicAppliedRef.current = bionicReading;
    try {
      editor.commands.setContent(
        bionicReading ? applyBionicToHtml(safeHtml) : safeHtml,
        { emitUpdate: false },
      );
    } catch {
      // The read-only editor view may not be mounted yet.
    }
  }, [bionicReading, editor, safeHtml]);

  useEffect(() => {
    const support = getHighlightSupport();
    const host = editorWrapRef.current;
    if (!support || !host) return;
    const highlightNames = TERM_HIGHLIGHT_COLOR_NAMES.map(
      (color) => `kitaplik-term-${color}`,
    );
    let frame = 0;
    const clear = () => {
      for (const name of highlightNames) support.registry.delete(name);
    };
    const apply = () => {
      frame = 0;
      clear();
      if (trackedTerms.length === 0) return;
      const text = host.textContent ?? '';
      if (!text) return;
      const groups = new Map<AnnotationColor, Range[]>();
      for (const match of findTrackedTermMatches(text, trackedTerms, 3000)) {
        const range = rangeFromTextOffsets(host, match.start, match.end);
        if (!range) continue;
        const ranges = groups.get(match.color) ?? [];
        ranges.push(range);
        groups.set(match.color, ranges);
      }
      for (const [color, ranges] of groups) {
        support.registry.set(`kitaplik-term-${color}`, new support.Highlight(...ranges));
      }
    };
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(apply);
    };
    apply();
    const observer = new MutationObserver(schedule);
    observer.observe(host, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      clear();
    };
  }, [trackedTerms, bionicReading, words]);

  useEffect(() => {
    const key = writerFrameKey(pageFrame);
    if (appliedFrameRef.current === key) return;
    appliedFrameRef.current = key;
    updateEditorPageSize();
  }, [pageFrame, updateEditorPageSize]);

  useEffect(() => {
    const element = stageRef.current;
    if (!element || words === 0) return;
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
  }, [words]);

  useEffect(() => {
    const element = editorWrapRef.current;
    if (!element || words === 0) return;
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
  }, [editor, pageSize, words]);

  const updateCurrentPage = useCallback(() => {
    const container = scrollRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const anchor = containerRect.top + container.clientHeight * 0.35;
    const edges = Array.from(
      container.querySelectorAll<HTMLElement>('.rm-pagination-gap'),
    )
      .filter((gap) => gap.getClientRects().length > 0)
      .map((gap) => gap.getBoundingClientRect().bottom);

    let low = 0;
    let high = edges.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (edges[middle] <= anchor) low = middle + 1;
      else high = middle;
    }
    const next = Math.min(Math.max(1, pageCountRef.current), low + 1);
    setCurrentPage((current) => (current === next ? current : next));
  }, []);

  const jumpToPage = useCallback(
    (target: number) => {
      const container = scrollRef.current;
      if (!container || !editor) return;
      let dom: HTMLElement;
      try {
        dom = editor.view.dom;
      } catch {
        return;
      }
      const page = Math.min(
        Math.max(1, pageCountRef.current),
        Math.max(1, target),
      );
      const containerRect = container.getBoundingClientRect();
      let pageTop: number;
      if (page === 1) {
        pageTop =
          dom.getBoundingClientRect().top - containerRect.top + container.scrollTop;
      } else {
        const gaps = Array.from(
          container.querySelectorAll<HTMLElement>('.rm-pagination-gap'),
        ).filter((gap) => gap.getClientRects().length > 0);
        const gap = gaps[page - 2];
        if (!gap) return;
        pageTop =
          gap.getBoundingClientRect().bottom - containerRect.top + container.scrollTop;
      }
      container.scrollTo({
        top: Math.max(0, pageTop - 18),
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
      setCurrentPage(page);
      setPageField(String(page));
    },
    [editor],
  );

  // Recompute page breaks once the editor, custom fonts and layout have settled.
  useEffect(() => {
    if (!editor || words === 0) return;
    let cancelled = false;
    const timers: number[] = [];

    const refresh = () => {
      if (cancelled) return;
      try {
        editor.view.dispatch(editor.state.tr);
      } catch {
        return;
      }
      requestAnimationFrame(() => {
        if (cancelled) return;
        let dom: HTMLElement;
        try {
          dom = editor.view.dom;
        } catch {
          return;
        }
        const count = Math.max(1, dom.querySelectorAll('.rm-page-break').length);
        pageCountRef.current = count;
        setPageCount((current) => (current === count ? current : count));
        updateCurrentPage();
      });
    };

    const schedule = () => {
      refresh();
      timers.push(window.setTimeout(refresh, 120), window.setTimeout(refresh, 450));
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
  }, [bionicReading, editor, updateCurrentPage, words]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container || words === 0) return;
    const onScroll = () => {
      if (scrollFrameRef.current) return;
      scrollFrameRef.current = requestAnimationFrame(() => {
        scrollFrameRef.current = 0;
        updateCurrentPage();
      });
    };
    container.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      container.removeEventListener('scroll', onScroll);
      if (scrollFrameRef.current) cancelAnimationFrame(scrollFrameRef.current);
    };
  }, [updateCurrentPage, words]);

  useEffect(() => {
    if (document.activeElement === pageInputRef.current) return;
    setPageField(String(currentPage));
  }, [currentPage]);

  const commitPageField = () => {
    const parsed = Number.parseInt(pageField, 10);
    if (Number.isInteger(parsed)) {
      const target = Math.min(Math.max(1, pageCountRef.current), Math.max(1, parsed));
      jumpToPage(target);
      setPageField(String(target));
    } else {
      setPageField(String(currentPage));
    }
  };

  useEffect(() => {
    if (!editor || words === 0) return;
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
        jumpToPage(currentPage + 1);
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        jumpToPage(currentPage - 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        jumpToPage(1);
      } else if (event.key === 'End') {
        event.preventDefault();
        jumpToPage(pageCountRef.current);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPage, editor, jumpToPage, words]);

  const editHref = `/write/${book.id}`;

  if (words === 0) {
    return (
      <div className="written-reader" data-bionic={bionicReading ? 'true' : 'false'}>
        <article className="reader-paper">
          <header className="reader-paper__header">
            <span className="reader-paper__imprint">
              Kitaplık · {formatDate(book.createdAt)}
            </span>
            <h1>{book.title}</h1>
            {book.author && <p className="reader-paper__author">{book.author}</p>}
          </header>
          <div className="reader-paper__empty">
            <p>{t("Bu kitabın sayfaları henüz boş. İlk cümleyi sen yaz.")}</p>
            <Link to={editHref} className="btn btn--primary">
              <Pencil size={16} aria-hidden="true" />
              {t("Yazmaya başla")}
            </Link>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      className="written-reader written-reader--paged"
      data-bionic={bionicReading ? 'true' : 'false'}
    >
      <header className="written-reader__head">
        <span className="reader-paper__imprint">
          Kitaplık · {formatDate(book.createdAt)}
        </span>
        <h1>{book.title}</h1>
        {book.author && <p>{book.author}</p>}
        <svg viewBox="0 0 56 14" fill="none" aria-hidden="true">
          <path d="M25 2l3 5-3 5-3-5 3-5Z" fill="currentColor" />
          <path d="M2 7h18M36 7h18" stroke="currentColor" strokeWidth="1" opacity=".7" />
          <circle cx="22" cy="7" r="1.2" fill="currentColor" />
          <circle cx="34" cy="7" r="1.2" fill="currentColor" />
        </svg>
      </header>

      <div ref={stageRef} className="written-pages-stage">
        <div
          className="writer-editor-viewport written-editor-viewport"
          style={
            {
              width: pageFrame.pageWidth * pageScale,
              height: editorHeight > 0 ? editorHeight * pageScale : undefined,
            } as CSSProperties
          }
        >
          <div
            ref={editorWrapRef}
            className="writer-editor-wrap written-editor-wrap"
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
      </div>

      <p className="written-reader__meta">
        {formatNumber(words)} {t("kelime ·")} {readingMinutes(words)} {t("dk okuma · Son düzenleme")}{' '}
        {formatDate(book.updatedAt)}
      </p>

      {editor && (pageCount > 1 || pageFitted || zoom !== 1) && (
        <div
          className="writer-page-nav written-reader__nav"
          role="group"
          aria-label={t("Sayfa ve yakınlaştırma")}
        >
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
    </div>
  );
}
