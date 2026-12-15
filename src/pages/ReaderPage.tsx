import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import {
  ArrowLeft,
  CircleAlert,
  LoaderCircle,
  Pencil,
} from 'lucide-react';
import type { BookDetail } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import {
  countWordsInHtml,
  formatDate,
  formatNumber,
  readingMinutes,
} from '../lib/format';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { PdfReader } from '../components/PdfReader';

type Status = 'loading' | 'ready' | 'error';

export default function ReaderPage() {
  const { id } = useParams<{ id: string }>();
  const [book, setBook] = useState<BookDetail | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');

  useDocumentTitle(book ? `${book.title} — Kitaplık` : 'Kitap — Kitaplık');

  const loadBook = useCallback(async () => {
    if (!id) {
      setError('Kitap bulunamadı.');
      setStatus('error');
      return;
    }

    setStatus('loading');
    try {
      const data = await api.getBook(id);
      setBook(data);
      setError('');
      setStatus('ready');
    } catch (loadError) {
      setBook(null);
      setError(errorMessage(loadError));
      setStatus('error');
    }
  }, [id]);

  useEffect(() => {
    void loadBook();
  }, [loadBook]);

  const handlePageCountKnown = useCallback(
    (pageCount: number) => {
      setBook((current) => {
        if (!current || current.kind !== 'pdf' || current.pageCount === pageCount) return current;
        return { ...current, pageCount };
      });

      if (id) {
        void api.updateBook(id, { pageCount }).catch((updateError) => {
          console.warn('[kitaplik] Sayfa sayısı kaydedilemedi:', updateError);
        });
      }
    },
    [id],
  );

  if (status === 'loading') {
    return (
      <div className="reader reader--message">
        <div className="reader-message" role="status" aria-live="polite">
          <LoaderCircle size={30} className="spin" aria-hidden="true" />
          <h1>Kitap açılıyor…</h1>
          <p>Sayfalar senin için hazırlanıyor.</p>
        </div>
      </div>
    );
  }

  if (status === 'error' || !book) {
    return (
      <div className="reader reader--message">
        <div className="reader-message" role="alert">
          <span className="reader-message__icon">
            <CircleAlert size={28} aria-hidden="true" />
          </span>
          <h1>Bu kitap açılamadı</h1>
          <p>{error || 'Kitap bulunamadı.'}</p>
          <Link to="/" className="reader-btn">
            <ArrowLeft size={16} aria-hidden="true" />
            Kitaplığa dön
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={`reader reader--${book.kind}`}>
      <header className="reader-top">
        <Link to="/" className="reader-top__back">
          <ArrowLeft size={18} aria-hidden="true" />
          <span>Kitaplık</span>
        </Link>

        <div className="reader-top__title">
          <strong>{book.title}</strong>
          {book.author && <span>{book.author}</span>}
        </div>

        <div className="reader-top__actions">
          {book.kind === 'written' ? (
            <Link to={`/write/${book.id}`} className="reader-btn reader-btn--accent">
              <Pencil size={15} aria-hidden="true" />
              Düzenle
            </Link>
          ) : (
            <span className="reader-chip">
              PDF{book.pageCount ? ` · ${book.pageCount} sayfa` : ''}
            </span>
          )}
        </div>
      </header>

      {book.kind === 'pdf' ? (
        <PdfReader key={book.id} book={book} onPageCountKnown={handlePageCountKnown} />
      ) : (
        <WrittenBook book={book} />
      )}
    </div>
  );
}

function WrittenBook({ book }: { book: BookDetail }) {
  const html = useMemo(() => DOMPurify.sanitize(book.content ?? ''), [book.content]);
  const words = useMemo(() => countWordsInHtml(html), [html]);
  const isEmpty = words === 0;

  return (
    <div className="written-reader">
      <article className="reader-paper">
        <header className="reader-paper__header">
          <span className="reader-paper__imprint">
            Kitaplık · {formatDate(book.createdAt)}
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

        {isEmpty ? (
          <div className="reader-paper__empty">
            <p>Bu kitabın sayfaları henüz boş. İlk cümleyi sen yaz.</p>
            <Link to={`/write/${book.id}`} className="btn btn--primary">
              <Pencil size={16} aria-hidden="true" />
              Yazmaya başla
            </Link>
          </div>
        ) : (
          <div
            className="prose reader-prose"
            // Stored HTML is sanitized on the server and again here.
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}

        <footer className="reader-paper__footer">
          <span className="reader-paper__end" aria-hidden="true">
            · son ·
          </span>
          <span className="reader-paper__meta">
            {formatNumber(words)} kelime
            {words > 0 ? ` · ${readingMinutes(words)} dk okuma` : ''} · Son düzenleme{' '}
            {formatDate(book.updatedAt)}
          </span>
        </footer>
      </article>
    </div>
  );
}
