import { useCallback, useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';

function getEditorDom(editor: Editor): HTMLElement | null {
  try {
    return editor.view.dom;
  } catch {
    return null;
  }
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Reads the page structure painted by the pagination extension and exposes the
 * page count / current page so the surrounding writer UI can navigate it.
 */
export function useWriterPagination(editor: Editor | null) {
  const [pageCount, setPageCount] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageField, setPageField] = useState('1');

  const pageInputRef = useRef<HTMLInputElement>(null);
  const pageEdgesRef = useRef<number[]>([]);
  const pageCountRef = useRef(1);

  const updateCurrentPage = useCallback(() => {
    const edges = pageEdgesRef.current;
    const anchor = window.scrollY + window.innerHeight * 0.35;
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

  const refreshLayout = useCallback(() => {
    if (!editor) return;
    const dom = getEditorDom(editor);
    if (!dom) return;

    const gaps = Array.from(dom.querySelectorAll<HTMLElement>('.rm-pagination-gap')).filter(
      (gap) => gap.getClientRects().length > 0,
    );
    pageEdgesRef.current = gaps.map((gap) => {
      const rect = gap.getBoundingClientRect();
      return rect.bottom + window.scrollY;
    });

    const count = Math.max(1, dom.querySelectorAll('.rm-page-break').length);
    pageCountRef.current = count;
    setPageCount((current) => (current === count ? current : count));
    updateCurrentPage();
  }, [editor, updateCurrentPage]);

  useEffect(() => {
    if (!editor) return;
    let disposed = false;
    let layoutTimer = 0;
    let scrollFrame = 0;
    let retryTimer = 0;
    let observer: MutationObserver | null = null;

    const scheduleLayout = () => {
      if (layoutTimer) return;
      layoutTimer = window.setTimeout(() => {
        layoutTimer = 0;
        refreshLayout();
      }, 90);
    };

    const handleScroll = () => {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        updateCurrentPage();
      });
    };

    const attach = () => {
      if (disposed) return;
      const dom = getEditorDom(editor);
      if (!dom) {
        retryTimer = window.setTimeout(attach, 50);
        return;
      }

      observer = new MutationObserver(scheduleLayout);
      observer.observe(dom, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['style'],
      });

      window.addEventListener('scroll', handleScroll, { passive: true });
      window.addEventListener('resize', scheduleLayout);
      refreshLayout();
    };

    attach();

    return () => {
      disposed = true;
      observer?.disconnect();
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', scheduleLayout);
      window.clearTimeout(layoutTimer);
      window.clearTimeout(retryTimer);
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
    };
  }, [editor, refreshLayout, updateCurrentPage]);

  useEffect(() => {
    if (document.activeElement === pageInputRef.current) return;
    setPageField(String(currentPage));
  }, [currentPage]);

  const jumpToPage = useCallback(
    (target: number) => {
      if (!editor) return;
      const dom = getEditorDom(editor);
      if (!dom) return;
      const lastPage = Math.max(1, dom.querySelectorAll('.rm-page-break').length);
      const page = Math.min(lastPage, Math.max(1, target));

      const topbarHeight = document.querySelector<HTMLElement>('.writer-top')?.offsetHeight ?? 68;
      const toolbarHeight =
        document.querySelector<HTMLElement>('.editor-toolbar')?.offsetHeight ?? 60;
      const offset = topbarHeight + 12 + toolbarHeight + 24;

      let pageTop: number;
      if (page === 1) {
        pageTop = dom.getBoundingClientRect().top + window.scrollY;
      } else {
        const gaps = Array.from(dom.querySelectorAll<HTMLElement>('.rm-pagination-gap')).filter(
          (gap) => gap.getClientRects().length > 0,
        );
        const gap = gaps[page - 2];
        if (!gap) return;
        pageTop = gap.getBoundingClientRect().bottom + window.scrollY;
      }

      window.scrollTo({
        top: Math.max(0, pageTop - offset),
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
      setCurrentPage(page);
      setPageField(String(page));
    },
    [editor],
  );

  const commitPageField = useCallback(() => {
    const parsed = Number.parseInt(pageField, 10);
    if (Number.isInteger(parsed)) {
      const target = Math.min(pageCountRef.current, Math.max(1, parsed));
      jumpToPage(target);
      setPageField(String(target));
    } else {
      setPageField(String(currentPage));
    }
  }, [currentPage, jumpToPage, pageField]);

  return {
    pageCount,
    currentPage,
    pageField,
    setPageField,
    pageInputRef,
    jumpToPage,
    commitPageField,
  };
}
