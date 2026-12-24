import { useCallback, useEffect, useRef, useState } from 'react';
import { LoaderCircle, Search, X } from 'lucide-react';
import { useDismiss } from '../hooks/useDismiss';
import { t } from '../lib/i18n';


export interface ReaderSearchHit {
  id: string;
  locationLabel: string;
  before: string;
  match: string;
  after: string;
}

export interface ReaderSearchSink<T extends ReaderSearchHit> {
  cancelled: () => boolean;
  setResults: (items: T[]) => void;
  setProgress: (scanned: number, total: number) => void;
}

interface ReaderSearchBoxProps<T extends ReaderSearchHit> {
  disabled: boolean;
  placeholder: string;
  openLabel?: string;
  progressLabel?: (scanned: number, total: number) => string;
  onOpen?: () => void;
  run: (query: string, sink: ReaderSearchSink<T>) => Promise<void>;
  onSelect: (hit: T) => void;
}

export function ReaderSearchBox<T extends ReaderSearchHit>({
  disabled,
  placeholder,
  openLabel = t("İçerikte ara"),
  progressLabel,
  onOpen,
  run,
  onSelect,
}: ReaderSearchBoxProps<T>) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<T[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchDone, setSearchDone] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [progress, setProgress] = useState({ scanned: 0, total: 0 });
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const runRef = useRef(0);

  const closeSearch = useCallback(() => {
    runRef.current += 1;
    setExpanded(false);
    setQuery('');
    setResults([]);
    setSearching(false);
    setSearchDone(false);
    setSearchError(null);
    setProgress({ scanned: 0, total: 0 });
  }, []);

  useDismiss(rootRef, expanded, closeSearch);

  useEffect(
    () => () => {
      runRef.current += 1;
    },
    [],
  );

  useEffect(() => {
    if (!expanded) return;
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [expanded]);

  const openSearch = () => {
    if (expanded) return;
    setExpanded(true);
    onOpen?.();
  };

  const handleQueryChange = (value: string) => {
    runRef.current += 1;
    setQuery(value);
    setSearching(false);
    setResults([]);
    setSearchDone(false);
    setSearchError(null);
    setProgress({ scanned: 0, total: 0 });
  };

  const startSearch = async () => {
    if (disabled) return;
    const trimmed = query.trim();
    if (!trimmed) return;

    const runId = ++runRef.current;
    setResults([]);
    setProgress({ scanned: 0, total: 0 });
    setSearchDone(false);
    setSearchError(null);
    setSearching(true);

    try {
      await run(trimmed, {
        cancelled: () => runRef.current !== runId,
        setResults: (items) => {
          if (runRef.current === runId) setResults(items);
        },
        setProgress: (scanned, total) => {
          if (runRef.current === runId) setProgress({ scanned, total });
        },
      });
      if (runRef.current === runId) {
        setSearching(false);
        setSearchDone(true);
      }
    } catch (error) {
      console.warn('[kitaplik] Arama başarısız:', error);
      if (runRef.current === runId) {
        setSearching(false);
        setSearchDone(true);
        setSearchError(t("Arama yapılamadı."));
      }
    }
  };

  const jump = (hit: T) => {
    runRef.current += 1;
    onSelect(hit);
    closeSearch();
  };

  const showPanel =
    expanded && (searching || searchDone || results.length > 0 || Boolean(searchError));

  return (
    <div ref={rootRef} className={`pdf-search ${expanded ? 'is-expanded' : ''}`}>
      {!expanded ? (
        <button
          type="button"
          className="reader-notes-btn pdf-search__toggle"
          onClick={openSearch}
          aria-label={openLabel}
          title={openLabel}
        >
          <Search size={15} aria-hidden="true" />
        </button>
      ) : (
        <form
          className="pdf-search__form"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            void startSearch();
          }}
        >
          <Search size={15} className="pdf-search__icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            className="pdf-search__input"
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            placeholder={disabled ? t("İçerik hazırlanıyor…") : placeholder}
            aria-label={openLabel}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="search"
            disabled={disabled}
          />
          {searching && (
            <LoaderCircle size={15} className="spin pdf-search__spinner" aria-hidden="true" />
          )}
          <button
            type="button"
            className="pdf-search__close"
            onClick={closeSearch}
            aria-label={t("Aramayı kapat")}
            title={t("Kapat")}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </form>
      )}

      {showPanel && (
        <div className="pdf-search__panel" role="region" aria-label={t("Arama sonuçları")}>
          {searchError && (
            <p className="field-error" role="alert">
              {searchError}
            </p>
          )}

          {searching && (
            <p className="pdf-search__status" role="status">
              <LoaderCircle size={14} className="spin" aria-hidden="true" />
              {progressLabel
                ? progressLabel(progress.scanned, progress.total)
                : t("{0} / {1} taranıyor…", [progress.scanned, progress.total])}
            </p>
          )}

          {!searching && searchDone && results.length === 0 && !searchError && (
            <div className="pdf-search__empty">
              <Search size={24} aria-hidden="true" />
              <h3>{t("Sonuç bulunamadı")}</h3>
              <p>“{query.trim()}{t("” için eşleşen bir metin yok.")}</p>
            </div>
          )}

          {results.length > 0 && (
            <>
              <p className="study-results__meta" aria-live="polite">
                {searching
                  ? t("{0} sonuç bulundu, taranıyor…", [results.length])
                  : results.length >= 80
                    ? t("İlk 80 sonuç gösteriliyor")
                    : t("{0} sonuç", [results.length])}
              </p>
              <ul className="study-results">
                {results.map((result) => (
                  <li key={result.id}>
                    <button
                      type="button"
                      className="study-result"
                      onClick={() => jump(result)}
                      title={t("{0} konumuna git", [result.locationLabel])}
                    >
                      <span className="study-result__page">{result.locationLabel}</span>
                      <span className="study-result__snippet">
                        {result.before && `${result.before} `}
                        <mark>{result.match}</mark>
                        {result.after && ` ${result.after}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
