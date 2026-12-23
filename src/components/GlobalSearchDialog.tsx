import { useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  CircleAlert,
  LoaderCircle,
  Search,
  SearchX,
  X,
} from 'lucide-react';
import {
  MIN_GLOBAL_SEARCH_QUERY_LENGTH,
  type GlobalSearchResponse,
} from '../../shared/search';
import {
  getAnnotationColor,
  type BookAnnotation,
  type BookFormat,
} from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { formatNumber } from '../lib/format';
import { BookCover } from './BookCover';

type SearchScope = 'all' | 'books' | 'annotations' | 'content';

export interface GlobalSearchTarget {
  bookId: string;
  annotationId?: string;
  page?: number;
  chapter?: number;
  offset?: number;
  endOffset?: number;
}

interface GlobalSearchDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenTarget: (target: GlobalSearchTarget) => void;
}

function formatLabel(format: BookFormat): string {
  switch (format) {
    case 'pdf':
      return 'PDF';
    case 'epub':
      return 'EPUB';
    case 'cbz':
      return 'CBZ';
    case 'markdown':
      return 'Markdown';
    case 'txt':
      return 'TXT';
    case 'written':
      return 'Kendi kitabın';
  }
}

function Snippet({
  before,
  match,
  after,
  note = false,
}: {
  before: string;
  match: string;
  after: string;
  note?: boolean;
}) {
  return (
    <span className={`global-search-snippet ${note ? 'is-note' : ''}`}>
      {before}
      <mark>{match}</mark>
      {after}
    </span>
  );
}

function annotationTarget(
  bookId: string,
  annotationId: string,
): GlobalSearchTarget {
  return { bookId, annotationId };
}

export function GlobalSearchDialog({
  open,
  onClose,
  onOpenTarget,
}: GlobalSearchDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [results, setResults] = useState<GlobalSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedQuery = query.trim();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setQuery('');
      setScope('all');
      setResults(null);
      setLoading(false);
      setError(null);
      if (!dialog.open) dialog.showModal();
      window.requestAnimationFrame(() => inputRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (trimmedQuery.length < MIN_GLOBAL_SEARCH_QUERY_LENGTH) {
      setResults(null);
      setLoading(false);
      setError(null);
      return;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      setLoading(true);
      setError(null);
      void api
        .searchGlobal(trimmedQuery)
        .then((data) => {
          if (!active) return;
          setResults(data);
          setLoading(false);
        })
        .catch((searchError) => {
          if (!active) return;
          setError(errorMessage(searchError));
          setLoading(false);
          setResults(null);
        });
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, trimmedQuery]);

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) onClose();
  };

  const counts = results?.totals ?? { books: 0, annotations: 0, content: 0 };
  const allCount = counts.books + counts.annotations + counts.content;
  const tabs: readonly { id: SearchScope; label: string; count: number }[] = [
    { id: 'all', label: 'Tümü', count: allCount },
    { id: 'books', label: 'Kitaplar', count: counts.books },
    { id: 'annotations', label: 'Notlar', count: counts.annotations },
    { id: 'content', label: 'Metin', count: counts.content },
  ];

  const openTarget = (target: GlobalSearchTarget) => {
    onOpenTarget(target);
    onClose();
  };

  const showIntro = trimmedQuery.length < MIN_GLOBAL_SEARCH_QUERY_LENGTH;
  const showEmpty =
    !showIntro && !loading && !error && results !== null && allCount === 0;
  const scopeEmpty =
    !showIntro &&
    !loading &&
    !error &&
    results !== null &&
    allCount > 0 &&
    ((scope === 'books' && results.books.length === 0) ||
      (scope === 'annotations' && results.annotations.length === 0) ||
      (scope === 'content' && results.content.length === 0));

  const renderBooks = (limit?: number) => {
    if (!results || results.books.length === 0) return null;
    const items = limit ? results.books.slice(0, limit) : results.books;
    return (
      <section className="global-search-section" aria-label="Kitap sonuçları">
        <div className="global-search-section__head">
          <h3>Kitaplar</h3>
          <span>{formatNumber(counts.books)} sonuç</span>
        </div>
        <div className="global-search-list">
          {items.map(({ book, libraryName, matchedFields }) => (
            <button
              key={book.id}
              type="button"
              className="global-search-result global-search-result--book"
              onClick={() => openTarget({ bookId: book.id })}
            >
              <span className="global-search-result__cover" aria-hidden="true">
                <BookCover book={book} />
              </span>
              <span className="global-search-result__body">
                <span className="global-search-result__title">{book.title}</span>
                <span className="global-search-result__meta">
                  {[
                    book.author,
                    formatLabel(book.format),
                    libraryName,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {matchedFields.length > 0 && (
                  <span className="global-search-result__hint">
                    {matchedFields.join(' · ')}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
        {limit && counts.books > items.length && (
          <button
            type="button"
            className="global-search-more"
            onClick={() => setScope('books')}
          >
            Tüm kitap sonuçlarını gör ({formatNumber(counts.books)})
          </button>
        )}
      </section>
    );
  };

  const renderAnnotations = (limit?: number) => {
    if (!results || results.annotations.length === 0) return null;
    const items = limit
      ? results.annotations.slice(0, limit)
      : results.annotations;
    return (
      <section className="global-search-section" aria-label="Not sonuçları">
        <div className="global-search-section__head">
          <h3>Notlar ve vurgular</h3>
          <span>{formatNumber(counts.annotations)} sonuç</span>
        </div>
        <div className="global-search-list">
          {items.map((result) => {
            const annotation: BookAnnotation = result.annotation;
            const color = getAnnotationColor(annotation.color);
            return (
              <button
                key={`${result.book.id}-${annotation.id}`}
                type="button"
                className="global-search-result global-search-result--annotation"
                onClick={() =>
                  openTarget(annotationTarget(result.book.id, annotation.id))
                }
              >
                <span className="global-search-result__body">
                  <span className="global-search-result__meta">
                    <span
                      className={`global-search-kind global-search-kind--${annotation.kind}`}
                    >
                      {annotation.kind === 'note' ? 'Not' : 'Vurgu'}
                    </span>
                    <span
                      className="global-search-color"
                      style={{ background: color.value }}
                      title={color.label}
                      aria-hidden="true"
                    />
                    <span className="global-search-result__book">
                      {result.book.title}
                    </span>
                    {result.locationLabel !== result.book.title && (
                      <span>{result.locationLabel}</span>
                    )}
                  </span>
                  {result.textSnippet ? (
                    <Snippet
                      before={result.textSnippet.before}
                      match={result.textSnippet.match}
                      after={result.textSnippet.after}
                    />
                  ) : (
                    <span className="global-search-snippet is-plain">
                      {annotation.text}
                    </span>
                  )}
                  {result.noteSnippet && (
                    <Snippet
                      before={result.noteSnippet.before}
                      match={result.noteSnippet.match}
                      after={result.noteSnippet.after}
                      note
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
        {limit && counts.annotations > items.length && (
          <button
            type="button"
            className="global-search-more"
            onClick={() => setScope('annotations')}
          >
            Tüm not sonuçlarını gör ({formatNumber(counts.annotations)})
          </button>
        )}
      </section>
    );
  };

  const renderContent = (limit?: number) => {
    if (!results || results.content.length === 0) return null;
    const items = limit ? results.content.slice(0, limit) : results.content;
    return (
      <section className="global-search-section" aria-label="Metin sonuçları">
        <div className="global-search-section__head">
          <h3>Kitap metinleri</h3>
          <span>{formatNumber(counts.content)} sonuç</span>
        </div>
        <div className="global-search-list">
          {items.map((result, index) => (
            <button
              key={`${result.book.id}-${result.page ?? result.chapter ?? 'x'}-${result.start ?? index}-${index}`}
              type="button"
              className="global-search-result global-search-result--content"
              onClick={() =>
                openTarget({
                  bookId: result.book.id,
                  page: result.page,
                  chapter: result.chapter,
                  offset: result.start,
                  endOffset: result.end,
                })
              }
            >
              <span className="global-search-result__body">
                <span className="global-search-result__meta">
                  <span className="global-search-result__book">
                    {result.book.title}
                  </span>
                  <span>{formatLabel(result.book.format)}</span>
                  {result.locationLabel !== result.book.title &&
                    result.locationLabel !== formatLabel(result.book.format) && (
                      <span>{result.locationLabel}</span>
                    )}
                </span>
                <Snippet
                  before={result.snippet.before}
                  match={result.snippet.match}
                  after={result.snippet.after}
                />
              </span>
            </button>
          ))}
        </div>
        {limit && counts.content > items.length && (
          <button
            type="button"
            className="global-search-more"
            onClick={() => setScope('content')}
          >
            Tüm metin sonuçlarını gör ({formatNumber(counts.content)})
          </button>
        )}
      </section>
    );
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal global-search-modal"
      aria-label="Tüm içerikte ara"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
      onClick={handleBackdropClick}
    >
      <div className="modal__card global-search">
        <div className="global-search__head">
          <Search size={19} aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            className="global-search__input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Kitaplarda, notlarda ve metinlerde ara…"
            aria-label="Tüm içerikte ara"
            autoComplete="off"
            spellCheck={false}
          />
          {loading && (
            <LoaderCircle
              size={17}
              className="spin global-search__spinner"
              aria-hidden="true"
            />
          )}
          <button
            type="button"
            className="global-search__close"
            onClick={onClose}
            aria-label="Aramayı kapat"
            title="Kapat"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {!showIntro && (
          <div
            className="global-search__scopes"
            role="group"
            aria-label="Arama kapsamı"
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`global-search__scope ${
                  scope === tab.id ? 'is-active' : ''
                }`}
                aria-pressed={scope === tab.id}
                onClick={() => setScope(tab.id)}
              >
                {tab.label}
                <span className="global-search__scope-count">
                  {formatNumber(tab.count)}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="global-search__body">
          {showIntro && (
            <div className="global-search__intro">
              <span className="global-search__intro-icon">
                <Search size={24} aria-hidden="true" />
              </span>
              <h3>Tüm kütüphanende ara</h3>
              <p>
                Kitap adı, yazar, etiket, not ve vurgular ile EPUB, Markdown,
                TXT, PDF ve kendi yazdığın kitapların metinlerinde ara.
              </p>
              <span className="global-search__hint">
                Aramaya başlamak için en az {MIN_GLOBAL_SEARCH_QUERY_LENGTH} harf
                yaz.
              </span>
            </div>
          )}

          {loading && (
            <div className="global-search__state" role="status" aria-live="polite">
              <LoaderCircle size={24} className="spin" aria-hidden="true" />
              <span>Kitaplar, notlar ve metinler taranıyor…</span>
            </div>
          )}

          {!loading && error && (
            <div className="global-search__state global-search__state--error" role="alert">
              <CircleAlert size={24} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {showEmpty && (
            <div className="global-search__state">
              <SearchX size={26} aria-hidden="true" />
              <strong>Sonuç bulunamadı</strong>
              <span>Farklı bir kelime ya da daha kısa bir ifade dene.</span>
            </div>
          )}

          {scopeEmpty && (
            <div className="global-search__state">
              <SearchX size={24} aria-hidden="true" />
              <span>Bu kategoride sonuç yok.</span>
            </div>
          )}

          {!showIntro && !loading && !error && results && allCount > 0 && (
            <>
              {(scope === 'all' || scope === 'books') &&
                renderBooks(scope === 'all' ? 4 : undefined)}
              {(scope === 'all' || scope === 'annotations') &&
                renderAnnotations(scope === 'all' ? 4 : undefined)}
              {(scope === 'all' || scope === 'content') &&
                renderContent(scope === 'all' ? 4 : undefined)}
              {scope !== 'all' && (
                <p className="global-search__truncated">
                  {scope === 'books' &&
                    counts.books > results.books.length &&
                    `İlk ${formatNumber(results.books.length)} kitap sonucu gösteriliyor.`}
                  {scope === 'annotations' &&
                    counts.annotations > results.annotations.length &&
                    `İlk ${formatNumber(results.annotations.length)} not sonucu gösteriliyor.`}
                  {scope === 'content' &&
                    counts.content > results.content.length &&
                    `İlk ${formatNumber(results.content.length)} metin sonucu gösteriliyor.`}
                </p>
              )}
            </>
          )}
        </div>

        <div className="global-search__footer">
          <span>
            <kbd>Esc</kbd> kapat
          </span>
          <span>Sonucu seçmek için tıkla</span>
        </div>
      </div>
    </dialog>
  );
}
