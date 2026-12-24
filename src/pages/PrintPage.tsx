import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import {
  DEFAULT_BOOK_PAGE_SIZE,
  DEFAULT_LINE_HEIGHT,
  DEFAULT_PARAGRAPH_SPACING,
  getWriterPrintPageCss,
  type BookDetail,
} from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { isLocalAppRuntime } from '../lib/runtime';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { t } from '../lib/i18n';


/**
 * Minimal, print-only rendering of a written book. The server opens this route
 * in headless Chromium to create exported PDFs with the app's fonts and styles.
 */
export default function PrintPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const autoPrint =
    searchParams.get('print') === '1' && isLocalAppRuntime();
  const printedRef = useRef(false);
  const [book, setBook] = useState<BookDetail | null>(null);
  const [error, setError] = useState('');

  useDocumentTitle(book?.title ?? t("Baskı"));

  useEffect(() => {
    let active = true;
    if (!id) {
      setError(t("Kitap bulunamadı."));
      return;
    }

    void api
      .getBook(id)
      .then((data) => {
        if (!active) return;
        if (data.format !== 'written') {
          setError(t("Yalnızca yazılmış kitaplar dışa aktarılabilir."));
          return;
        }
        setBook(data);
      })
      .catch((loadError) => {
        if (active) setError(errorMessage(loadError));
      });

    return () => {
      active = false;
    };
  }, [id]);

  const html = useMemo(() => DOMPurify.sanitize(book?.content ?? ''), [book?.content]);

  useEffect(() => {
    if (!book || !autoPrint || printedRef.current) return;
    let cancelled = false;
    const run = async () => {
      try {
        await document.fonts?.ready;
      } catch {
        // Printing can continue with fallback fonts.
      }
      if (cancelled) return;
      window.setTimeout(() => {
        if (cancelled || printedRef.current) return;
        printedRef.current = true;
        window.print();
      }, 250);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [autoPrint, book]);

  if (error) {
    return <div className="print-document print-document--message">{error}</div>;
  }

  if (!book) {
    return <div className="print-document print-document--message">{t("Hazırlanıyor…")}</div>;
  }

  return (
    <>
      <style>{getWriterPrintPageCss(book.pageSize ?? DEFAULT_BOOK_PAGE_SIZE)}</style>
      <div className="print-document">
        <div
          className="prose print-prose"
          style={
            {
              lineHeight: book.lineHeight ?? DEFAULT_LINE_HEIGHT,
              '--paragraph-gap': `${book.paragraphSpacing ?? DEFAULT_PARAGRAPH_SPACING}em`,
            } as CSSProperties
          }
          // Stored HTML is sanitized on the server and again here.
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </>
  );
}
