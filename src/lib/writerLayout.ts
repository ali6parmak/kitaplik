import {
  BOOK_PAGE_SIZES,
  WRITER_PAGE_LAYOUT,
  type BookPageSize,
} from '../../shared/types';

export interface WriterPageFrame {
  pageWidth: number;
  pageHeight: number;
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  contentMarginTop: number;
  contentMarginBottom: number;
}

/**
 * Pages always keep their real paper geometry. Narrow screens scale this
 * frame visually instead of reflowing text, so the page count in the editor
 * matches the read-only view and the exported PDF.
 */
export function getWriterPageFrame(pageSize: BookPageSize): WriterPageFrame {
  const page = BOOK_PAGE_SIZES[pageSize];
  return {
    pageWidth: page.pageWidth,
    pageHeight: page.pageHeight,
    marginTop: page.marginTop,
    marginBottom: page.marginBottom,
    marginLeft: page.marginLeft,
    marginRight: page.marginRight,
    contentMarginTop: WRITER_PAGE_LAYOUT.contentMarginTop,
    contentMarginBottom: WRITER_PAGE_LAYOUT.contentMarginBottom,
  };
}

export function writerFrameKey(frame: WriterPageFrame): string {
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

export function getWriterFitScale(stageWidth: number, pageWidth: number): number {
  if (stageWidth <= 0 || pageWidth <= 0) return 1;
  return Math.min(1, Math.max(0.25, (stageWidth - 4) / pageWidth));
}

export const MIN_WRITER_ZOOM = 1;
export const MAX_WRITER_ZOOM = 2.5;

export function clampWriterZoom(value: number): number {
  return Math.min(MAX_WRITER_ZOOM, Math.max(MIN_WRITER_ZOOM, Math.round(value * 100) / 100));
}
