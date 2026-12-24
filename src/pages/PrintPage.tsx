import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import {
  DEFAULT_LINE_HEIGHT,
  DEFAULT_PARAGRAPH_SPACING,
  type BookDetail,
} from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { t } from '../lib/i18n';


/**
 * Minimal, print-only rendering of a written book. The server opens this route
 * in headless Chromium to create exported PDFs with the app's fonts and styles.
 */
export default function PrintPage() {
  const { id } = useParams<{ id: string }>();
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

  if (error) {
    return <div className="print-document print-document--message">{error}</div>;
  }

  if (!book) {
    return <div className="print-document print-document--message">{t("Hazırlanıyor…")}</div>;
  }

  return (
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
  );
}
