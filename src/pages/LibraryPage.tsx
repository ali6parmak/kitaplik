import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CircleAlert,
  Feather,
  LoaderCircle,
  PenLine,
  RefreshCw,
  Search,
  SearchX,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import type { BookDetail, BookMeta } from '../../shared/types';
import { api, errorMessage, uploadPdfs } from '../lib/api';
import { foldForSearch, formatNumber } from '../lib/format';
import { generatePdfCover } from '../lib/pdf';
import { useToast } from '../hooks/useToast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { Brand } from '../components/Brand';
import { Shelf } from '../components/Shelf';
import { ConfirmDialog } from '../components/ConfirmDialog';

type Filter = 'all' | 'pdf' | 'written';
type LoadStatus = 'loading' | 'ready' | 'error';

interface UploadingState {
  count: number;
  percent: number;
}

export default function LibraryPage() {
  useDocumentTitle('Kitaplık — Kişisel kütüphanen');
  const navigate = useNavigate();
  const { notify } = useToast();

  const [books, setBooks] = useState<BookMeta[]>([]);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState<UploadingState | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BookMeta | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  const loadBooks = useCallback(async (silent = false) => {
    if (!silent) setStatus('loading');
    try {
      const nextBooks = await api.listBooks();
      setBooks(nextBooks);
      setStatus('ready');
      setLoadError('');
    } catch (error) {
      if (!silent) {
        setStatus('error');
        setLoadError(errorMessage(error));
      }
    }
  }, []);

  useEffect(() => {
    void loadBooks();
  }, [loadBooks]);

  const completeMissingCovers = useCallback(
    async (uploaded: BookDetail[]) => {
      const needCover = uploaded.filter((book) => book.kind === 'pdf' && !book.coverUrl && book.fileUrl);
      if (needCover.length === 0) return;

      let changed = false;
      for (const book of needCover) {
        try {
          const { blob, pageCount } = await generatePdfCover(book.fileUrl!);
          await api.uploadCover(book.id, blob);
          if (!book.pageCount) await api.updateBook(book.id, { pageCount });
          changed = true;
        } catch (error) {
          console.warn('[kitaplik] Tarayıcıda kapak oluşturulamadı:', error);
        }
      }
      if (changed) await loadBooks(true);
    },
    [loadBooks],
  );

  const handleFiles = useCallback(
    async (incoming: File[] | FileList) => {
      if (uploading) {
        notify('Önce devam eden yüklemenin bitmesini bekle.', 'info');
        return;
      }

      const allFiles = Array.from(incoming);
      const pdfs = allFiles.filter(
        (file) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name),
      );
      const skipped = allFiles.length - pdfs.length;

      if (skipped > 0) {
        notify(`${skipped} dosya PDF olmadığı için atlandı.`, 'error');
      }
      if (pdfs.length === 0) {
        if (skipped === 0) notify('Yüklenecek bir PDF seç.', 'info');
        return;
      }

      setUploading({ count: pdfs.length, percent: 0 });

      try {
        const result = await uploadPdfs(pdfs, (fraction) => {
          setUploading((current) => (current ? { ...current, percent: fraction } : current));
        });

        for (const uploadError of result.errors) {
          notify(`${uploadError.filename}: ${uploadError.message}`, 'error');
        }

        if (result.books.length > 0) {
          notify(
            result.books.length === 1
              ? `“${result.books[0].title}” rafa eklendi.`
              : `${result.books.length} kitap rafa eklendi.`,
            'success',
          );
        }

        await loadBooks(true);
        if (result.books.length > 0) void completeMissingCovers(result.books);
      } catch (error) {
        notify(errorMessage(error), 'error');
      } finally {
        setUploading(null);
      }
    },
    [completeMissingCovers, loadBooks, notify, uploading],
  );

  const handleFilesRef = useRef(handleFiles);
  useEffect(() => {
    handleFilesRef.current = handleFiles;
  }, [handleFiles]);

  useEffect(() => {
    const hasFiles = (event: globalThis.DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes('Files');

    const handleDragEnter = (event: globalThis.DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current += 1;
      setDragging(true);
    };

    const handleDragOver = (event: globalThis.DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };

    const handleDragLeave = (event: globalThis.DragEvent) => {
      if (!hasFiles(event)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0 || event.relatedTarget === null) {
        dragDepth.current = 0;
        setDragging(false);
      }
    };

    const handleDrop = (event: globalThis.DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      if (event.dataTransfer?.files.length) {
        void handleFilesRef.current(event.dataTransfer.files);
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, []);

  const openPicker = () => {
    if (!uploading) fileInputRef.current?.click();
  };

  const onFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    if (input.files && input.files.length > 0) void handleFiles(input.files);
    input.value = '';
  };

  const counts = useMemo(() => {
    const pdf = books.filter((book) => book.kind === 'pdf').length;
    return { all: books.length, pdf, written: books.length - pdf };
  }, [books]);

  const filteredBooks = useMemo(() => {
    const needle = foldForSearch(query.trim());
    return books.filter((book) => {
      if (filter === 'pdf' && book.kind !== 'pdf') return false;
      if (filter === 'written' && book.kind !== 'written') return false;
      if (!needle) return true;
      return (
        foldForSearch(book.title).includes(needle) ||
        foldForSearch(book.author).includes(needle)
      );
    });
  }, [books, filter, query]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setDeleting(true);
    try {
      await api.deleteBook(target.id);
      setBooks((current) => current.filter((book) => book.id !== target.id));
      setPendingDelete(null);
      notify(`“${target.title}” rafından kaldırıldı.`, 'info');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const hasQuery = query.trim().length > 0;
  const showShelf = status === 'ready' && filteredBooks.length > 0;

  return (
    <div className="library-page">
      <header className="site-header">
        <div className="site-header__inner container">
          <Brand />
          <div className="site-header__actions">
            <button
              type="button"
              className="btn btn--soft site-header__upload"
              onClick={openPicker}
              disabled={Boolean(uploading)}
              aria-label={uploading ? 'PDF yükleniyor' : 'PDF yükle'}
              title={uploading ? undefined : 'PDF yükle'}
            >
              {uploading ? (
                <LoaderCircle size={17} className="spin" aria-hidden="true" />
              ) : (
                <Upload size={17} aria-hidden="true" />
              )}
              <span className="btn-label">
                {uploading ? 'Yükleniyor…' : 'PDF Yükle'}
              </span>
            </button>
            <Link
              to="/write"
              className="btn btn--primary site-header__write"
              aria-label="Yeni kitap yaz"
              title="Yeni kitap yaz"
            >
              <Feather size={16} aria-hidden="true" />
              <span className="btn-label">Yeni Kitap Yaz</span>
            </Link>
          </div>
        </div>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={onFileInputChange}
      />

      <main>
        <section className="hero container">
          <div className="hero__copy">
            <p className="eyebrow">
              <span className="eyebrow__line" aria-hidden="true" />
              Kişisel kütüphanen
            </p>
            <h1>
              Kitaplarının <em>evi.</em>
            </h1>
            <p className="hero__lede">
              PDF’lerini yükle, kaldığın yerden okumaya devam et. Kendi kitabını yaz,
              rafına ekle.
            </p>
            <div className="hero__actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={openPicker}
                disabled={Boolean(uploading)}
              >
                {uploading ? (
                  <LoaderCircle size={16} className="spin" aria-hidden="true" />
                ) : (
                  <Upload size={16} aria-hidden="true" />
                )}
                PDF Yükle
              </button>
              <Link to="/write" className="btn btn--soft">
                <Feather size={16} aria-hidden="true" />
                Kitap Yaz
              </Link>
            </div>
          </div>

          <aside className="library-card" aria-label="Kütüphane özeti">
            <div className="library-card__head">
              <span>KİTAPLIK</span>
              <span>ÖZEL KÜTÜPHANE</span>
            </div>
            <span className="library-card__rule" aria-hidden="true" />
            <div className="library-card__count-row">
              <span className="library-card__number">
                {status === 'loading' ? '···' : formatNumber(counts.all)}
              </span>
              <span className="library-card__count-label">
                kitap
                <br />
                rafında
              </span>
            </div>
            <span className="library-card__rule library-card__rule--dashed" aria-hidden="true" />
            <div className="library-card__row">
              <span>PDF kitapların</span>
              <strong>{status === 'loading' ? '·' : formatNumber(counts.pdf)}</strong>
            </div>
            <div className="library-card__row">
              <span>Kendi yazdıkların</span>
              <strong>{status === 'loading' ? '·' : formatNumber(counts.written)}</strong>
            </div>
            <span className="library-card__stamp" aria-hidden="true">
              K
            </span>
          </aside>
        </section>

        <section className="library-main container" aria-label="Kitaplarım">
          <div className="library-toolbar">
            <div className="filter-tabs" role="group" aria-label="Kitapları süz">
              {(
                [
                  ['all', 'Tümü', counts.all],
                  ['pdf', 'PDF’lerim', counts.pdf],
                  ['written', 'Yazdıklarım', counts.written],
                ] as const
              ).map(([value, label, count]) => (
                <button
                  key={value}
                  type="button"
                  className={`filter-tab ${filter === value ? 'is-active' : ''}`}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}
                  <span className="filter-tab__count">
                    {status === 'loading' ? '·' : formatNumber(count)}
                  </span>
                </button>
              ))}
            </div>

            <label className="search-field">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">Kitaplarda ara</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Kitap veya yazar ara"
                autoComplete="off"
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  className="search-field__clear"
                  onClick={() => setQuery('')}
                  aria-label="Aramayı temizle"
                >
                  <X size={15} />
                </button>
              )}
            </label>
          </div>

          {status === 'loading' && <ShelfSkeleton />}

          {status === 'error' && (
            <div className="state-panel" role="alert">
              <span className="state-panel__icon">
                <CircleAlert size={26} aria-hidden="true" />
              </span>
              <h2>Kütüphanen açılamadı</h2>
              <p>{loadError}</p>
              <button type="button" className="btn btn--primary" onClick={() => void loadBooks()}>
                <RefreshCw size={16} aria-hidden="true" />
                Tekrar dene
              </button>
            </div>
          )}

          {status === 'ready' && books.length === 0 && (
            <EmptyLibrary uploading={Boolean(uploading)} onUpload={openPicker} />
          )}

          {status === 'ready' && books.length > 0 && filteredBooks.length === 0 && (
            <FilterEmpty
              filter={filter}
              hasQuery={hasQuery}
              onUpload={openPicker}
              onClear={() => {
                setQuery('');
                setFilter('all');
              }}
            />
          )}

          {showShelf && (
            <Shelf
              books={filteredBooks}
              onOpen={(book) => navigate(`/read/${book.id}`)}
              onEdit={(book) => navigate(`/write/${book.id}`)}
              onDelete={(book) => setPendingDelete(book)}
            />
          )}

          {status === 'ready' && books.length > 0 && (
            <p className="library-count" aria-live="polite">
              {hasQuery || filter !== 'all'
                ? `${formatNumber(filteredBooks.length)} kitap gösteriliyor`
                : `${formatNumber(books.length)} kitap`}
            </p>
          )}
        </section>
      </main>

      <footer className="site-footer container">
        <span>Kitapların ve yazdıkların yalnızca bu bilgisayarda saklanır.</span>
        <span className="site-footer__mark" aria-hidden="true">
          ✦
        </span>
        <span>Kitaplık</span>
      </footer>

      {dragging && !uploading && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-overlay__panel">
            <UploadCloud size={54} strokeWidth={1.4} />
            <strong>PDF’lerini rafa bırak</strong>
            <span>Birden fazla dosya seçebilirsin</span>
          </div>
        </div>
      )}

      {uploading && (
        <div className="upload-banner" role="status" aria-live="polite">
          <LoaderCircle size={18} className="spin" aria-hidden="true" />
          <div className="upload-banner__body">
            <span>
              {uploading.percent >= 0.999
                ? 'Kitaplar rafa yerleştiriliyor…'
                : `${uploading.count > 1 ? `${uploading.count} PDF` : 'PDF'} yükleniyor…`}
            </span>
            <span className="upload-banner__bar" aria-hidden="true">
              <span style={{ width: `${Math.round(uploading.percent * 100)}%` }} />
            </span>
          </div>
          <strong>{Math.round(uploading.percent * 100)}%</strong>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete ? `“${pendingDelete.title}” silinsin mi?` : ''}
        description={
          pendingDelete?.kind === 'pdf'
            ? 'PDF dosyası, kapağı ve okuma ilerlemen bu bilgisayardan silinecek. Bu işlem geri alınamaz.'
            : 'Kitabın ve içindeki tüm yazılar bu bilgisayardan silinecek. Bu işlem geri alınamaz.'
        }
        confirmLabel="Sil"
        cancelLabel="Vazgeç"
        tone="danger"
        busy={deleting}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

function ShelfSkeleton() {
  return (
    <div className="shelves-skeleton" role="status" aria-live="polite">
      <span className="sr-only">Kitaplık yükleniyor…</span>
      {[0, 1].map((row) => (
        <div className="shelf" key={row} aria-hidden="true">
          <div className="shelves-skeleton__books">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <span className="shelf-book-skeleton" key={item} />
            ))}
          </div>
          <div className="shelf__plank" />
        </div>
      ))}
    </div>
  );
}

function EmptyLibrary({ uploading, onUpload }: { uploading: boolean; onUpload: () => void }) {
  return (
    <div className="empty-library">
      <div className="empty-library__shelf" aria-hidden="true">
        <span className="empty-spot empty-spot--one">
          <Upload size={22} />
        </span>
        <span className="empty-spot empty-spot--two">
          <PenLine size={22} />
        </span>
        <span className="empty-spot empty-spot--three">
          <BookOpen size={22} />
        </span>
        <span className="empty-library__plank" />
      </div>
      <h2>Rafın henüz boş</h2>
      <p>
        Elindeki bir PDF ile başla ya da ilk kitabını yaz. Kitapların burada, senin
        kütüphanende seni bekleyecek.
      </p>
      <div className="empty-library__actions">
        <button type="button" className="btn btn--primary" onClick={onUpload} disabled={uploading}>
          {uploading ? (
            <LoaderCircle size={16} className="spin" aria-hidden="true" />
          ) : (
            <Upload size={16} aria-hidden="true" />
          )}
          PDF Yükle
        </button>
        <Link to="/write" className="btn btn--soft">
          <Feather size={16} aria-hidden="true" />
          Yeni Kitap Yaz
        </Link>
      </div>
    </div>
  );
}

function FilterEmpty({
  filter,
  hasQuery,
  onUpload,
  onClear,
}: {
  filter: Filter;
  hasQuery: boolean;
  onUpload: () => void;
  onClear: () => void;
}) {
  if (hasQuery) {
    return (
      <div className="state-panel">
        <span className="state-panel__icon">
          <SearchX size={26} aria-hidden="true" />
        </span>
        <h2>Bu aramaya uyan bir kitap yok</h2>
        <p>Farklı bir kelime dene ya da aramayı temizle.</p>
        <button type="button" className="btn btn--soft" onClick={onClear}>
          Süzgeçleri temizle
        </button>
      </div>
    );
  }

  if (filter === 'written') {
    return (
      <div className="state-panel">
        <span className="state-panel__icon">
          <Feather size={26} aria-hidden="true" />
        </span>
        <h2>Henüz kendi kitabını yazmadın</h2>
        <p>Bir günlük, bir öykü, bir deneme… İlk cümleyi yazmakla başlar.</p>
        <Link to="/write" className="btn btn--primary">
          <Feather size={16} aria-hidden="true" />
          Yeni Kitap Yaz
        </Link>
      </div>
    );
  }

  if (filter === 'pdf') {
    return (
      <div className="state-panel">
        <span className="state-panel__icon">
          <Upload size={26} aria-hidden="true" />
        </span>
        <h2>Henüz PDF kitabın yok</h2>
        <p>Elindeki bir PDF’yi yükle, rafına yerleşsin.</p>
        <button type="button" className="btn btn--primary" onClick={onUpload}>
          <Upload size={16} aria-hidden="true" />
          PDF Yükle
        </button>
      </div>
    );
  }

  return (
    <div className="state-panel">
      <span className="state-panel__icon">
        <SearchX size={26} aria-hidden="true" />
      </span>
      <h2>Burada bir şey yok</h2>
      <p>Süzgeçleri temizleyip tüm kitaplarına dön.</p>
      <button type="button" className="btn btn--soft" onClick={onClear}>
        Süzgeçleri temizle
      </button>
    </div>
  );
}
