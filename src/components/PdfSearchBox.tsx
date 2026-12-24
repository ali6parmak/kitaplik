import { useCallback } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { findTextMatches, foldQuery } from '../lib/textSearch';
import {
  ReaderSearchBox,
  type ReaderSearchHit,
  type ReaderSearchSink,
} from './ReaderSearchBox';
import { t } from '../lib/i18n';


interface PdfSearchHit extends ReaderSearchHit {
  page: number;
}

const MAX_SEARCH_RESULTS = 80;
const MAX_RESULTS_PER_PAGE = 3;

interface PdfSearchBoxProps {
  pdfDocument: PDFDocumentProxy | null;
  onJumpToPage: (page: number) => void;
  onOpen?: () => void;
}

export function PdfSearchBox({ pdfDocument, onJumpToPage, onOpen }: PdfSearchBoxProps) {
  const run = useCallback(
    async (query: string, sink: ReaderSearchSink<PdfSearchHit>) => {
      if (!pdfDocument) return;
      const foldedQuery = foldQuery(query);
      if (!foldedQuery) return;
      const total = pdfDocument.numPages;
      const found: PdfSearchHit[] = [];
      sink.setProgress(0, total);

      try {
        for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
          if (sink.cancelled()) return;
          const page = await pdfDocument.getPage(pageNumber);
          const content = await page.getTextContent();
          const rawText = content.items
            .map((item) => ('str' in item ? item.str : ''))
            .join(' ');
          const matches = findTextMatches(rawText, foldedQuery, MAX_RESULTS_PER_PAGE);
          matches.forEach((match, index) => {
            found.push({
              id: `pdf-${pageNumber}-${index}-${match.start}`,
              locationLabel: t("Sayfa {0}", [pageNumber]),
              page: pageNumber,
              before: match.before,
              match: match.match,
              after: match.after,
            });
          });
          if (matches.length > 0) sink.setResults([...found]);
          if (pageNumber % 3 === 0 || pageNumber === total) {
            sink.setProgress(pageNumber, total);
          }
          if (found.length >= MAX_SEARCH_RESULTS) break;
        }
        sink.setProgress(total, total);
      } catch (error) {
        console.warn('[kitaplik] PDF içinde arama başarısız:', error);
        throw error;
      }
    },
    [pdfDocument],
  );

  return (
    <ReaderSearchBox<PdfSearchHit>
      disabled={!pdfDocument}
      placeholder={t("PDF içinde ara…")}
      openLabel={t("PDF içinde ara")}
      progressLabel={(scanned, total) => t("{0} / {1} sayfa tarandı…", [scanned, total])}
      onOpen={onOpen}
      run={run}
      onSelect={(hit) => onJumpToPage(hit.page)}
    />
  );
}
