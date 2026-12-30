import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import DOMPurify from 'dompurify';
import { Highlighter, Quote, StickyNote } from 'lucide-react';
import {
  ANNOTATION_COLORS,
  DEFAULT_ANNOTATION_COLOR,
  MAX_ANNOTATION_TEXT_LENGTH,
  bookFormatCoverLabel,
  isDocumentAnnotation,
  type AnnotationColor,
  type BookAnnotation,
  type BookDetail,
  type DocumentAnnotationInput,
  type ReflowableDocument,
  type TrackedTerm,
} from '../../shared/types';
import { errorMessage } from '../lib/api';
import {
  getHighlightSupport,
  rangeFromTextOffsets,
  textOffsetsFromRange,
} from '../lib/cssHighlights';
import { formatDate, formatNumber, readingMinutes } from '../lib/format';
import { useToast } from '../hooks/useToast';
import { useAppTheme } from '../hooks/useTheme';
import {
  readerFontFamilyCss,
  readerFontScale,
  readerLineHeight,
  readerMeasureWidth,
  resolveReaderAppearanceAccents,
  resolveReaderAppearancePalette,
  type ReaderAppearanceMode,
  type ReaderTypographySettings,
} from '../../shared/readerAppearance';
import { NoteEditorDialog } from './NoteEditorDialog';
import { QuoteCardDialog } from './QuoteCardDialog';
import { applyBionicToElement, removeBionicFromElement } from '../lib/bionicDom';
import { findTrackedTermMatches } from '../../shared/termMatching';
import { t } from '../lib/i18n';

// Tauri serves local EPUB/CBZ files through the `asset:` scheme (or
// `http://asset.localhost` on some platforms). DOMPurify's default URI
// allow-list does not include `asset`, so chapter images would be stripped.
const CHAPTER_SANITIZE_OPTIONS = {
  ADD_ATTR: ['target', 'rel', 'data-kitaplik-jump', 'data-kitaplik-anchor'],
  ALLOWED_URI_REGEXP:
    /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|asset):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
};


export interface ReflowJumpTarget {
  nonce: number;
  chapter: number;
  anchor?: string | null;
  offset?: number;
  endOffset?: number;
  annotationId?: string;
  flash?: boolean;
}

export interface DocLocation {
  chapter: number;
  offset: number;
  progress: number;
  label: string;
}

interface SelectionTarget {
  chapter: number;
  start: number;
  end: number;
  text: string;
  toolbar: { left: number; top: number };
}

interface NoteTarget {
  chapter: number;
  start: number;
  end: number;
  text: string;
}

interface ReflowableReaderProps {
  book: BookDetail;
  document: ReflowableDocument;
  annotations: BookAnnotation[];
  trackedTerms: TrackedTerm[];
  onTrackText?: (text: string) => void;
  appearance: ReaderAppearanceMode;
  typography: ReaderTypographySettings;
  jumpTarget: ReflowJumpTarget | null;
  onCreateAnnotation: (input: DocumentAnnotationInput) => Promise<BookAnnotation>;
  onLocationChange: (location: DocLocation) => void;
}

const SELECTION_TOOLBAR_WIDTH = 450;
const SELECTION_TOOLBAR_HEIGHT = 44;
const SELECTION_TOOLBAR_GAP = 8;
const SELECTION_TOOLBAR_MARGIN = 12;
const SELECTION_TOOLBAR_TOP_INSET = 76;
const HIGHLIGHT_COLOR_NAMES = ['yellow', 'green', 'blue', 'pink'] as const;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function closestChapter(node: Node | null): HTMLElement | null {
  const element = node instanceof Element ? node : (node?.parentElement ?? null);
  return element?.closest<HTMLElement>('[data-chapter-index]') ?? null;
}

function selectionToolbarPosition(bounds: DOMRect): { left: number; top: number } {
  const center = bounds.left + bounds.width / 2;
  const left = Math.min(
    Math.max(SELECTION_TOOLBAR_MARGIN, window.innerWidth - SELECTION_TOOLBAR_WIDTH - SELECTION_TOOLBAR_MARGIN),
    Math.max(SELECTION_TOOLBAR_MARGIN, center - SELECTION_TOOLBAR_WIDTH / 2),
  );
  const preferBelow = window.matchMedia('(pointer: coarse)').matches;
  const fitsAbove =
    bounds.top - SELECTION_TOOLBAR_GAP - SELECTION_TOOLBAR_HEIGHT >=
    SELECTION_TOOLBAR_TOP_INSET;
  const fitsBelow =
    bounds.bottom + SELECTION_TOOLBAR_GAP + SELECTION_TOOLBAR_HEIGHT <=
    window.innerHeight - SELECTION_TOOLBAR_MARGIN;
  const placeAbove = preferBelow ? !fitsBelow && fitsAbove : fitsAbove || !fitsBelow;
  const rawTop = placeAbove
    ? bounds.top - SELECTION_TOOLBAR_HEIGHT - SELECTION_TOOLBAR_GAP
    : bounds.bottom + SELECTION_TOOLBAR_GAP;
  const top = Math.min(
    Math.max(SELECTION_TOOLBAR_TOP_INSET, window.innerHeight - SELECTION_TOOLBAR_HEIGHT - SELECTION_TOOLBAR_MARGIN),
    Math.max(SELECTION_TOOLBAR_TOP_INSET, rawTop),
  );
  return { left, top };
}

function offsetAtPoint(container: HTMLElement, x: number, y: number): number {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => {
      offsetNode: Node;
      offset: number;
    } | null;
  };
  let range: Range | null = null;
  if (typeof doc.caretRangeFromPoint === 'function') {
    range = doc.caretRangeFromPoint(x, y);
  } else if (typeof doc.caretPositionFromPoint === 'function') {
    const position = doc.caretPositionFromPoint(x, y);
    if (position?.offsetNode) {
      range = document.createRange();
      range.setStart(position.offsetNode, position.offset);
    }
  }
  if (!range || !container.contains(range.startContainer)) return 0;
  const prefix = document.createRange();
  prefix.setStart(container, 0);
  prefix.setEnd(range.startContainer, range.startOffset);
  return prefix.toString().length;
}

function findAnchor(section: HTMLElement, anchor: string): HTMLElement | null {
  for (const element of Array.from(section.querySelectorAll<HTMLElement>('[id]'))) {
    if (element.id === anchor) return element;
  }
  for (const element of Array.from(
    section.querySelectorAll<HTMLAnchorElement>('a[name]'),
  )) {
    if (element.getAttribute('name') === anchor) return element;
  }
  return null;
}

export function ReflowableReader({
  book,
  document: bookDocument,
  annotations,
  trackedTerms,
  onTrackText,
  appearance,
  typography,
  jumpTarget,
  onCreateAnnotation,
  onLocationChange,
}: ReflowableReaderProps) {
  const { theme } = useAppTheme();
  const { notify } = useToast();
  const containerRef = useRef<HTMLDivElement>(null);
  const restoredRef = useRef(false);
  const activeTimerRef = useRef<number | null>(null);
  const onLocationChangeRef = useRef(onLocationChange);
  useEffect(() => {
    onLocationChangeRef.current = onLocationChange;
  }, [onLocationChange]);

  const [selectionTarget, setSelectionTarget] = useState<SelectionTarget | null>(null);
  const [noteTarget, setNoteTarget] = useState<NoteTarget | null>(null);
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [quoteText, setQuoteText] = useState<string | null>(null);
  const [annotationBusy, setAnnotationBusy] = useState(false);
  const [activeHighlight, setActiveHighlight] = useState<{
    chapter: number;
    start: number;
    end: number;
  } | null>(null);

  const appearanceStyle = useMemo(() => {
    const style: Record<string, string> = {
      '--reflow-font-family': readerFontFamilyCss(typography.fontFamily),
      '--reflow-font-scale': String(readerFontScale(typography.fontSize)),
      '--reflow-line-height': String(readerLineHeight(typography.lineHeight)),
      '--reflow-measure': `${readerMeasureWidth(typography.measure)}px`,
    };
    if (appearance !== 'theme') {
      const palette = resolveReaderAppearancePalette(appearance, {
        paper: theme.tokens['--paper'],
        ink: theme.tokens['--ink'],
      });
      const accents = resolveReaderAppearanceAccents(appearance);
      if (accents) {
        style['--paper'] = palette.paper;
        style['--ink'] = palette.ink;
        style['--ink-soft'] = `color-mix(in srgb, ${palette.ink} 76%, ${palette.paper})`;
        style['--ink-faint'] = `color-mix(in srgb, ${palette.ink} 54%, ${palette.paper})`;
        style['--line'] = `color-mix(in srgb, ${palette.ink} 15%, transparent)`;
        style['--line-strong'] = `color-mix(in srgb, ${palette.ink} 27%, transparent)`;
        style['--forest'] = accents.link;
        style['--gold'] = accents.gold;
        style['--gold-soft'] = accents.goldSoft;
        style['--terracotta'] = accents.terracotta;
        style['--terracotta-deep'] = accents.terracottaDeep;
        style['--page-upper-glow'] = 'transparent';
        style['--page-corner-tint'] = 'transparent';
      }
    }
    return style as CSSProperties;
  }, [appearance, theme, typography]);

  const chapters = useMemo(
    () =>
      bookDocument.chapters.map((chapter, index) => ({
        title: chapter.title?.trim() || t("Bölüm {0}", [index + 1]),
        html: DOMPurify.sanitize(chapter.html, CHAPTER_SANITIZE_OPTIONS),
      })),
    [bookDocument],
  );

  const reportLocation = useCallback(() => {
    const container = containerRef.current;
    if (!container || !restoredRef.current) return;
    const sections = Array.from(
      container.querySelectorAll<HTMLElement>('[data-chapter-index]'),
    );
    if (sections.length === 0) return;
    const containerRect = container.getBoundingClientRect();
    const anchorY = containerRect.top + Math.min(container.clientHeight * 0.35, 260);
    let activeSection = sections[0];
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= anchorY) activeSection = section;
      else break;
    }
    const chapterIndex = Number(activeSection.dataset.chapterIndex) || 0;
    const body = activeSection.querySelector<HTMLElement>('.reflow-chapter__body');
    let offset = 0;
    if (body) {
      const x = containerRect.left + Math.min(140, container.clientWidth * 0.2);
      offset = offsetAtPoint(body, x, anchorY);
    }
    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    const progress =
      maxScroll > 0 ? Math.min(1, Math.max(0, container.scrollTop / maxScroll)) : 0;
    let label = chapters[chapterIndex]?.title ?? t("Bölüm {0}", [chapterIndex + 1]);
    for (const heading of Array.from(
      activeSection.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6'),
    )) {
      if (heading.getBoundingClientRect().top > anchorY) break;
      const headingText = heading.textContent?.replace(/\s+/g, ' ').trim();
      if (headingText) label = headingText;
    }
    onLocationChangeRef.current({
      chapter: chapterIndex,
      offset,
      progress,
      label,
    });
  }, [chapters]);

  // Restore the saved reading percentage once images and fonts have settled.
  useEffect(() => {
    restoredRef.current = false;
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;

    const waitForImages = Array.from(container.querySelectorAll('img')).map((image) =>
      image.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            image.addEventListener('load', () => resolve(), { once: true });
            image.addEventListener('error', () => resolve(), { once: true });
          }),
    );
    const timeout = new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1200);
    });

    void Promise.race([Promise.all(waitForImages), timeout])
      .then(() => window.document.fonts?.ready.catch(() => undefined))
      .then(
        () =>
          new Promise<void>((resolve) => {
            window.requestAnimationFrame(() =>
              window.requestAnimationFrame(() => resolve()),
            );
          }),
      )
      .then(() => {
        if (cancelled) return;
        const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
        const initial = Math.min(1, Math.max(0, book.progress ?? 0));
        container.scrollTop = initial * maxScroll;
        restoredRef.current = true;
        reportLocation();
      });

    return () => {
      cancelled = true;
    };
  }, [book.id, bookDocument, reportLocation]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let frame = 0;
    const onScroll = () => {
      setSelectionTarget((current) => (current ? null : current));
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        reportLocation();
      });
    };
    container.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      container.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [reportLocation]);

  // Optionally bold the opening letters of every prose word (Bionic reading).
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !typography.bionicReading) return;
    const bodies = Array.from(
      container.querySelectorAll<HTMLElement>('.reflow-chapter__body'),
    );
    for (const body of bodies) applyBionicToElement(body);
    return () => {
      for (const body of bodies) removeBionicFromElement(body);
    };
  }, [chapters, typography.bionicReading]);

  // Paint stored highlights using the CSS Custom Highlight API.
  useEffect(() => {
    const support = getHighlightSupport();
    const container = containerRef.current;
    if (!support || !container) return;
    for (const name of HIGHLIGHT_COLOR_NAMES) {
      support.registry.delete(`kitaplik-${name}`);
    }
    const groups = new Map<string, Range[]>();
    for (const annotation of annotations) {
      if (!isDocumentAnnotation(annotation)) continue;
      const body = container.querySelector<HTMLElement>(
        `[data-chapter-index="${annotation.chapter}"] .reflow-chapter__body`,
      );
      if (!body) continue;
      const range = rangeFromTextOffsets(body, annotation.start, annotation.end);
      if (!range) continue;
      const list = groups.get(annotation.color) ?? [];
      list.push(range);
      groups.set(annotation.color, list);
    }
    for (const [color, ranges] of groups) {
      support.registry.set(`kitaplik-${color}`, new support.Highlight(...ranges));
    }
    return () => {
      for (const name of HIGHLIGHT_COLOR_NAMES) {
        support.registry.delete(`kitaplik-${name}`);
      }
    };
  }, [annotations, chapters, bookDocument, typography.bionicReading]);

  useEffect(() => {
    const support = getHighlightSupport();
    const container = containerRef.current;
    if (!support || !container) return;
    const termNames = HIGHLIGHT_COLOR_NAMES.map((color) => `kitaplik-term-${color}`);
    for (const name of termNames) support.registry.delete(name);
    if (trackedTerms.length === 0) return;
    const groups = new Map<AnnotationColor, Range[]>();
    const bodies = container.querySelectorAll<HTMLElement>('.reflow-chapter__body');
    for (const body of bodies) {
      const text = body.textContent ?? '';
      if (!text) continue;
      const matches = findTrackedTermMatches(text, trackedTerms, 1200);
      for (const match of matches) {
        const range = rangeFromTextOffsets(body, match.start, match.end);
        if (!range) continue;
        const ranges = groups.get(match.color) ?? [];
        ranges.push(range);
        groups.set(match.color, ranges);
      }
    }
    for (const [color, ranges] of groups) {
      support.registry.set(`kitaplik-term-${color}`, new support.Highlight(...ranges));
    }
    return () => {
      for (const name of termNames) support.registry.delete(name);
    };
  }, [trackedTerms, chapters, bookDocument, typography.bionicReading]);

  useEffect(() => {
    const support = getHighlightSupport();
    const container = containerRef.current;
    if (!support || !container) return;
    support.registry.delete('kitaplik-active');
    if (!activeHighlight) return;
    const body = container.querySelector<HTMLElement>(
      `[data-chapter-index="${activeHighlight.chapter}"] .reflow-chapter__body`,
    );
    if (!body) return;
    const range = rangeFromTextOffsets(body, activeHighlight.start, activeHighlight.end);
    if (!range) return;
    support.registry.set('kitaplik-active', new support.Highlight(range));
    return () => {
      support.registry.delete('kitaplik-active');
    };
  }, [activeHighlight, chapters, typography.bionicReading]);

  useEffect(
    () => () => {
      if (activeTimerRef.current !== null) {
        window.clearTimeout(activeTimerRef.current);
      }
      const support = getHighlightSupport();
      support?.registry.delete('kitaplik-active');
    },
    [],
  );

  const flashRange = useCallback((chapter: number, start: number, end: number) => {
    setActiveHighlight({ chapter, start, end });
    if (activeTimerRef.current !== null) {
      window.clearTimeout(activeTimerRef.current);
    }
    activeTimerRef.current = window.setTimeout(() => {
      activeTimerRef.current = null;
      setActiveHighlight(null);
    }, 3200);
  }, []);

  const scrollToChapter = useCallback((chapter: number, anchor?: string | null) => {
    const container = containerRef.current;
    if (!container) return;
    const section = container.querySelector<HTMLElement>(
      `[data-chapter-index="${chapter}"]`,
    );
    if (!section) return;
    const target = (anchor && findAnchor(section, anchor)) || section;
    const top =
      container.scrollTop +
      target.getBoundingClientRect().top -
      container.getBoundingClientRect().top -
      22;
    container.scrollTo({
      top: Math.max(0, top),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }, []);

  useEffect(() => {
    if (!jumpTarget) return;
    const container = containerRef.current;
    if (!container || chapters.length === 0) return;
    const chapter = Math.min(Math.max(0, jumpTarget.chapter), chapters.length - 1);
    const section = container.querySelector<HTMLElement>(
      `[data-chapter-index="${chapter}"]`,
    );
    if (!section) return;
    const body = section.querySelector<HTMLElement>('.reflow-chapter__body');
    const startOffset = jumpTarget.offset;
    if (body && typeof startOffset === 'number' && startOffset >= 0) {
      const endOffset = Math.max(startOffset + 1, jumpTarget.endOffset ?? startOffset + 1);
      const range = rangeFromTextOffsets(body, startOffset, endOffset);
      if (range) {
        const rect = range.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const top =
          container.scrollTop +
          rect.top -
          containerRect.top -
          Math.min(container.clientHeight * 0.3, 240);
        container.scrollTo({
          top: Math.max(0, top),
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
        if (jumpTarget.flash || jumpTarget.annotationId) {
          flashRange(chapter, startOffset, endOffset);
        }
        return;
      }
    }
    scrollToChapter(chapter, jumpTarget.anchor ?? null);
  }, [chapters.length, flashRange, jumpTarget, scrollToChapter]);

  const handleContentClick = useCallback(
    (event: ReactMouseEvent<HTMLElement>) => {
      const target = event.target as HTMLElement | null;
      const link = target?.closest<HTMLAnchorElement>('a[data-kitaplik-jump]');
      if (!link) return;
      event.preventDefault();
      const chapter = Number(link.dataset.kitaplikJump);
      if (
        !Number.isInteger(chapter) ||
        chapter < 0 ||
        chapter >= chapters.length
      ) {
        return;
      }
      setSelectionTarget(null);
      scrollToChapter(chapter, link.dataset.kitaplikAnchor ?? null);
    },
    [chapters.length, scrollToChapter],
  );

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
    const startSection = closestChapter(range.startContainer);
    const endSection = closestChapter(range.endContainer);
    if (!startSection || startSection !== endSection) {
      setSelectionTarget(null);
      return;
    }
    const body = startSection.querySelector<HTMLElement>('.reflow-chapter__body');
    if (!body) {
      setSelectionTarget(null);
      return;
    }
    const offsets = textOffsetsFromRange(body, range);
    if (!offsets) {
      setSelectionTarget(null);
      return;
    }
    const rect = range.getBoundingClientRect();
    if (rect.width <= 0 && rect.height <= 0) {
      setSelectionTarget(null);
      return;
    }
    setSelectionTarget({
      chapter: Number(startSection.dataset.chapterIndex),
      start: offsets.start,
      end: offsets.end,
      text: text.slice(0, MAX_ANNOTATION_TEXT_LENGTH),
      toolbar: selectionToolbarPosition(rect),
    });
  }, []);

  useEffect(() => {
    if (!selectionTarget) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest('.pdf-selection-toolbar')) return;
      setSelectionTarget(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectionTarget(null);
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectionTarget]);

  const scheduleSelectionCapture = () => {
    window.setTimeout(captureSelection, 0);
  };

  const createHighlight = async (color: AnnotationColor) => {
    if (!selectionTarget || annotationBusy) return;
    const target = selectionTarget;
    setAnnotationBusy(true);
    try {
      await onCreateAnnotation({
        chapter: target.chapter,
        start: target.start,
        end: target.end,
        kind: 'highlight',
        color,
        text: target.text,
      });
      window.getSelection()?.removeAllRanges();
      setSelectionTarget(null);
      notify(t("Vurgu eklendi."), 'success');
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
      chapter: selectionTarget.chapter,
      start: selectionTarget.start,
      end: selectionTarget.end,
      text: selectionTarget.text,
    });
    setSelectionTarget(null);
    window.getSelection()?.removeAllRanges();
  };

  const openQuoteCard = () => {
    if (!selectionTarget) return;
    setQuoteText(selectionTarget.text);
    setSelectionTarget(null);
    window.getSelection()?.removeAllRanges();
  };

  const handleNoteSave = async (note: string, color: AnnotationColor) => {
    if (!noteTarget) return;
    setNoteBusy(true);
    setNoteError(null);
    try {
      await onCreateAnnotation({
        chapter: noteTarget.chapter,
        start: noteTarget.start,
        end: noteTarget.end,
        kind: 'note',
        color,
        text: noteTarget.text,
        note,
      });
      notify(t("Not eklendi."), 'success');
      setNoteTarget(null);
    } catch (error) {
      setNoteError(errorMessage(error));
    } finally {
      setNoteBusy(false);
    }
  };

  const closeNoteComposer = () => {
    if (noteBusy) return;
    setNoteTarget(null);
    setNoteError(null);
  };

  return (
    <div ref={containerRef} className="reflow-reader">
      <article
        className="reader-paper reflow-paper"
        style={appearanceStyle}
        data-appearance={appearance}
        data-bionic={typography.bionicReading ? 'true' : 'false'}
      >
        <header className="reader-paper__header">
          <span className="reader-paper__imprint">
            {bookFormatCoverLabel(book.format)} · {formatDate(book.createdAt)}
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

        <div
          className="prose reflow-content"
          onPointerUp={scheduleSelectionCapture}
          onKeyUp={scheduleSelectionCapture}
          onClick={handleContentClick}
        >
          {chapters.map((chapter, index) => (
            <section
              key={index}
              className="reflow-chapter"
              data-chapter-index={index}
              aria-label={chapter.title}
            >
              <div
                className="reflow-chapter__body"
                dangerouslySetInnerHTML={{ __html: chapter.html }}
              />
            </section>
          ))}
        </div>

        <footer className="reader-paper__footer">
          <span className="reader-paper__end" aria-hidden="true">
            {t("· son ·")}
          </span>
          <span className="reader-paper__meta">
            {t("{0} kelime", [formatNumber(bookDocument.wordCount)])}
            {bookDocument.wordCount > 0
              ? t("· {0} dk okuma", [readingMinutes(bookDocument.wordCount)])
              : ''}
          </span>
        </footer>
      </article>

      {selectionTarget && (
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
    </div>
  );
}
