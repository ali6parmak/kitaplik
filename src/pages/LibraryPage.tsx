import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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
import {
  DEFAULT_LIBRARY_ID,
  type BookDetail,
  type BookMeta,
  type Library,
} from '../../shared/types';
import { api, errorMessage, uploadPdfs } from '../lib/api';
import { foldForSearch, formatNumber } from '../lib/format';
import { generatePdfCover } from '../lib/pdf';
import {
  libraryHref,
  loadRememberedActiveLibrary,
  rememberActiveLibrary,
  writeHref,
} from '../lib/libraryRoutes';
import { useToast } from '../hooks/useToast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { Brand } from '../components/Brand';
import { Shelf } from '../components/Shelf';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LibraryNav } from '../components/LibraryNav';
import { LibraryDialog } from '../components/LibraryDialog';
import { MoveBookDialog } from '../components/MoveBookDialog';
import { ThemePicker } from '../components/ThemePicker';

type Filter = 'all' | 'pdf' | 'written';
type LoadStatus = 'loading' | 'ready' | 'error';

interface UploadingState {
  count: number;
  percent: number;
}

interface LibraryDialogState {
  mode: 'create' | 'rename';
  library?: Library;
}

export default function LibraryPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedLibraryId = searchParams.get('library');

  const [libraries, setLibraries] = useState<Library[]>([]);
  const [books, setBooks] = useState<BookMeta[]>([]);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [uploading, setUploading] = useState<UploadingState | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BookMeta | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [movingBook, setMovingBook] = useState<BookMeta | null>(null);
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [libraryDialog, setLibraryDialog] = useState<LibraryDialogState | null>(null);
  const [libraryBusy, setLibraryBusy] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [pendingLibraryDelete, setPendingLibraryDelete] = useState<Library | null>(null);
  const [libraryDeleting, setLibraryDeleting] = useState(false);

  const rememberedLibraryIdRef = useRef<string | null>(loadRememberedActiveLibrary());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setStatus('loading');
    try {
      const [nextLibraries, nextBooks] = await Promise.all([
        api.listLibraries(),
        api.listBooks(),
      ]);
      setLibraries(nextLibraries);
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
    void loadData();
  }, [loadData]);

  const activeLibrary = useMemo(() => {
    if (libraries.length === 0) return null;

    if (requestedLibraryId) {
      const fromUrl = libraries.find((library) => library.id === requestedLibraryId);
      if (fromUrl) return fromUrl;
    }

    const rememberedId = rememberedLibraryIdRef.current;
    if (rememberedId) {
      const fromMemory = libraries.find((library) => library.id === rememberedId);
      if (fromMemory) return fromMemory;
    }

    return libraries.find((library) => library.id === DEFAULT_LIBRARY_ID) ?? libraries[0];
  }, [libraries, requestedLibraryId]);

  const activeLibraryId = activeLibrary?.id ?? null;
  const activeLibraryName = activeLibrary?.name ?? '';
  const writeLink = writeHref(activeLibraryId);

  useDocumentTitle(
    activeLibrary ? `${activeLibrary.name} — Kitaplık` : 'Kitaplık — Kişisel kütüphanen',
  );

  // Keep the URL canonical (?library=<id>) and remember the last used library.
  useEffect(() => {
    if (!activeLibrary) return;
    rememberedLibraryIdRef.current = activeLibrary.id;
    rememberActiveLibrary(activeLibrary.id);
    if (requestedLibraryId !== activeLibrary.id) {
      setSearchParams({ library: activeLibrary.id }, { replace: true });
    }
  }, [activeLibrary, requestedLibraryId, setSearchParams]);

  useEffect(() => {
    setFilter('all');
    setQuery('');
  }, [activeLibraryId]);

  const completeMissingCovers = useCallback(
    async (uploaded: BookDetail[]) => {
      const needCover = uploaded.filter(
        (book) => book.kind === 'pdf' && !book.coverUrl && book.fileUrl,
      );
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
      if (changed) await loadData(true);
    },
    [loadData],
  );

  const handleFiles = useCallback(
    async (incoming: File[] | FileList) => {
      if (uploading) {
        notify('Önce devam eden yüklemenin bitmesini bekle.', 'info');
        return;
      }
      if (!activeLibraryId) {
        notify('Önce bir kütüphane seç.', 'info');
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

      const targetLibraryId = activeLibraryId;
      const targetLibraryName = activeLibraryName;
      setUploading({ count: pdfs.length, percent: 0 });

      try {
        const result = await uploadPdfs(pdfs, targetLibraryId, (fraction) => {
          setUploading((current) => (current ? { ...current, percent: fraction } : current));
        });

        for (const uploadError of result.errors) {
          notify(`${uploadError.filename}: ${uploadError.message}`, 'error');
        }

        if (result.books.length > 0) {
          notify(
            result.books.length === 1
              ? `“${result.books[0].title}” “${targetLibraryName}” kütüphanesine eklendi.`
              : `${result.books.length} kitap “${targetLibraryName}” kütüphanesine eklendi.`,
            'success',
          );
        }

        await loadData(true);
        if (result.books.length > 0) void completeMissingCovers(result.books);
      } catch (error) {
        notify(errorMessage(error), 'error');
      } finally {
        setUploading(null);
      }
    },
    [
      activeLibraryId,
      activeLibraryName,
      completeMissingCovers,
      loadData,
      notify,
      uploading,
    ],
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

  const selectLibrary = (id: string) => {
    if (id === activeLibraryId) return;
    setSearchParams({ library: id }, { replace: true });
  };

  const libraryCounts = useMemo(() => {
    const countsByLibrary: Record<string, number> = {};
    for (const library of libraries) countsByLibrary[library.id] = 0;
    for (const book of books) {
      countsByLibrary[book.libraryId] = (countsByLibrary[book.libraryId] ?? 0) + 1;
    }
    return countsByLibrary;
  }, [books, libraries]);

  const activeBooks = useMemo(
    () => (activeLibraryId ? books.filter((book) => book.libraryId === activeLibraryId) : []),
    [activeLibraryId, books],
  );

  const counts = useMemo(() => {
    const pdf = activeBooks.filter((book) => book.kind === 'pdf').length;
    return { all: activeBooks.length, pdf, written: activeBooks.length - pdf };
  }, [activeBooks]);

  const filteredBooks = useMemo(() => {
    const needle = foldForSearch(query.trim());
    return activeBooks.filter((book) => {
      if (filter === 'pdf' && book.kind !== 'pdf') return false;
      if (filter === 'written' && book.kind !== 'written') return false;
      if (!needle) return true;
      return (
        foldForSearch(book.title).includes(needle) ||
        foldForSearch(book.author).includes(needle)
      );
    });
  }, [activeBooks, filter, query]);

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

  const openCreateLibrary = () => {
    setLibraryError(null);
    setLibraryDialog({ mode: 'create' });
  };

  const openRenameLibrary = (library: Library) => {
    setLibraryError(null);
    setLibraryDialog({ mode: 'rename', library });
  };

  const openDeleteLibrary = (library: Library) => {
    setPendingLibraryDelete(library);
  };

  const handleLibraryDialogSubmit = async (name: string) => {
    if (!libraryDialog) return;

    setLibraryBusy(true);
    setLibraryError(null);

    try {
      if (libraryDialog.mode === 'create') {
        const created = await api.createLibrary(name);
        setLibraries((current) => [...current, created]);
        setLibraryDialog(null);
        setSearchParams({ library: created.id }, { replace: true });
        notify(`“${created.name}” kütüphanesi oluşturuldu.`, 'success');
      } else {
        const target = libraryDialog.library;
        if (!target) {
          setLibraryDialog(null);
          return;
        }
        const updated = await api.renameLibrary(target.id, name);
        setLibraries((current) =>
          current.map((library) => (library.id === updated.id ? updated : library)),
        );
        setLibraryDialog(null);
        notify(`Kütüphanenin adı “${updated.name}” olarak güncellendi.`, 'success');
      }
    } catch (error) {
      setLibraryError(errorMessage(error));
    } finally {
      setLibraryBusy(false);
    }
  };

  const confirmLibraryDelete = async () => {
    if (!pendingLibraryDelete) return;
    const target = pendingLibraryDelete;
    setLibraryDeleting(true);

    try {
      await api.deleteLibrary(target.id);
      const remaining = libraries.filter((library) => library.id !== target.id);
      setLibraries(remaining);
      setPendingLibraryDelete(null);

      if (activeLibraryId === target.id) {
        const fallback =
          remaining.find((library) => library.id === DEFAULT_LIBRARY_ID) ?? remaining[0];
        if (fallback) setSearchParams({ library: fallback.id }, { replace: true });
      }

      notify(`“${target.name}” kütüphanesi silindi.`, 'info');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setLibraryDeleting(false);
    }
  };

  const openMoveBook = (book: BookMeta) => {
    setMoveError(null);
    setMovingBook(book);
  };

  const handleMoveBook = async (destinationId: string) => {
    if (!movingBook) return;
    const source = movingBook;
    setMoving(true);
    setMoveError(null);

    try {
      const updated = await api.updateBook(source.id, { libraryId: destinationId });
      setBooks((current) =>
        current.map((book) =>
          book.id === updated.id
            ? { ...book, libraryId: updated.libraryId, updatedAt: updated.updatedAt }
            : book,
        ),
      );
      const destination = libraries.find((library) => library.id === destinationId);
      setMovingBook(null);
      notify(
        `“${source.title}” ${
          destination ? `“${destination.name}” kütüphanesine` : 'başka bir kütüphaneye'
        } taşındı.`,
        'success',
      );
    } catch (error) {
      setMoveError(errorMessage(error));
    } finally {
      setMoving(false);
    }
  };

  const hasQuery = query.trim().length > 0;
  const showShelf = status === 'ready' && filteredBooks.length > 0;
  const showToolbar = status !== 'error';

  return (
    <div className="library-page">
      <header className="site-header">
        <div className="site-header__inner container">
          <Brand to={libraryHref(activeLibraryId)} />
          <div className="site-header__actions">
            <ThemePicker variant="library" />
            <button
              type="button"
              className="btn btn--soft site-header__upload"
              onClick={openPicker}
              disabled={Boolean(uploading)}
              aria-label={uploading ? 'PDF yükleniyor' : 'PDF yükle'}
              title={
                uploading
                  ? undefined
                  : activeLibrary
                    ? `“${activeLibrary.name}” kütüphanesine PDF yükle`
                    : 'PDF yükle'
              }
            >
              {uploading ? (
                <LoaderCircle size={17} className="spin" aria-hidden="true" />
              ) : (
                <Upload size={17} aria-hidden="true" />
              )}
              <span className="btn-label btn-label--long">
                {uploading ? 'Yükleniyor…' : 'PDF Yükle'}
              </span>
              <span className="btn-label btn-label--short">
                {uploading ? '…' : 'Yükle'}
              </span>
            </button>
            <Link
              to={writeLink}
              className="btn btn--primary site-header__write"
              aria-label="Yeni kitap yaz"
              title="Yeni kitap yaz"
            >
              <Feather size={16} aria-hidden="true" />
              <span className="btn-label btn-label--long">Yeni Kitap Yaz</span>
              <span className="btn-label btn-label--short">Yaz</span>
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
        <h1 className="sr-only">
          {activeLibrary ? `${activeLibrary.name} kütüphanesi` : 'Kitaplık'}
        </h1>

        <div className="container library-nav-container">
          {status === 'loading' && libraries.length === 0 && <LibraryNavSkeleton />}
          {activeLibrary && (
            <LibraryNav
              libraries={libraries}
              activeLibraryId={activeLibrary.id}
              counts={libraryCounts}
              onSelect={selectLibrary}
              onCreate={openCreateLibrary}
              onRename={openRenameLibrary}
              onDelete={openDeleteLibrary}
            />
          )}
        </div>

        <section className="library-main container" aria-label="Kitaplarım">
          {showToolbar && (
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
          )}

          {status === 'loading' && <ShelfSkeleton />}

          {status === 'error' && (
            <div className="state-panel state-panel--standalone" role="alert">
              <span className="state-panel__icon">
                <CircleAlert size={26} aria-hidden="true" />
              </span>
              <h2>Kütüphanen açılamadı</h2>
              <p>{loadError}</p>
              <button type="button" className="btn btn--primary" onClick={() => void loadData()}>
                <RefreshCw size={16} aria-hidden="true" />
                Tekrar dene
              </button>
            </div>
          )}

          {status === 'ready' && activeBooks.length === 0 && (
            <EmptyLibrary
              uploading={Boolean(uploading)}
              onUpload={openPicker}
              writeLink={writeLink}
            />
          )}

          {status === 'ready' && activeBooks.length > 0 && filteredBooks.length === 0 && (
            <FilterEmpty
              filter={filter}
              hasQuery={hasQuery}
              onUpload={openPicker}
              writeLink={writeLink}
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
              onMove={openMoveBook}
              onDelete={(book) => setPendingDelete(book)}
              canMove={libraries.length > 1}
            />
          )}

          {status === 'ready' && activeBooks.length > 0 && (
            <p className="library-count" aria-live="polite">
              {hasQuery || filter !== 'all'
                ? `${formatNumber(filteredBooks.length)} kitap gösteriliyor`
                : `${formatNumber(activeBooks.length)} kitap`}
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
            <span>
              {activeLibrary
                ? `“${activeLibrary.name}” kütüphanesine eklenecek`
                : 'Birden fazla dosya seçebilirsin'}
            </span>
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

      <ConfirmDialog
        open={Boolean(pendingLibraryDelete)}
        title={
          pendingLibraryDelete
            ? `“${pendingLibraryDelete.name}” kütüphanesi silinsin mi?`
            : ''
        }
        description="Bu boş kütüphane kalıcı olarak silinecek. Bu işlem geri alınamaz."
        confirmLabel="Kütüphaneyi sil"
        cancelLabel="Vazgeç"
        tone="danger"
        busy={libraryDeleting}
        onCancel={() => {
          if (!libraryDeleting) setPendingLibraryDelete(null);
        }}
        onConfirm={() => void confirmLibraryDelete()}
      />

      <LibraryDialog
        key={libraryDialog ? `${libraryDialog.mode}-${libraryDialog.library?.id ?? 'new'}` : 'closed'}
        open={Boolean(libraryDialog)}
        mode={libraryDialog?.mode ?? 'create'}
        initialName={libraryDialog?.library?.name ?? ''}
        busy={libraryBusy}
        error={libraryError}
        onSubmit={(name) => void handleLibraryDialogSubmit(name)}
        onCancel={() => {
          if (!libraryBusy) {
            setLibraryDialog(null);
            setLibraryError(null);
          }
        }}
      />

      <MoveBookDialog
        key={movingBook?.id ?? 'closed'}
        open={Boolean(movingBook)}
        bookTitle={movingBook?.title ?? ''}
        libraries={libraries}
        currentLibraryId={movingBook?.libraryId ?? ''}
        busy={moving}
        error={moveError}
        onMove={(destinationId) => void handleMoveBook(destinationId)}
        onCancel={() => {
          if (!moving) {
            setMovingBook(null);
            setMoveError(null);
          }
        }}
      />
    </div>
  );
}

function LibraryNavSkeleton() {
  return (
    <section className="library-nav library-nav--skeleton" aria-hidden="true">
      <div className="library-nav__head">
        <span className="library-nav__label">Kütüphaneler</span>
      </div>
      <div className="library-tabs">
        {[0, 1].map((item) => (
          <span className="library-chip-skeleton" key={item} />
        ))}
      </div>
    </section>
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

function EmptyLibrary({
  uploading,
  onUpload,
  writeLink,
}: {
  uploading: boolean;
  onUpload: () => void;
  writeLink: string;
}) {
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
      <p>İlk PDF’ini yükle ya da kendi kitabını yazmaya başla.</p>
      <div className="empty-library__actions">
        <button type="button" className="btn btn--primary" onClick={onUpload} disabled={uploading}>
          {uploading ? (
            <LoaderCircle size={16} className="spin" aria-hidden="true" />
          ) : (
            <Upload size={16} aria-hidden="true" />
          )}
          PDF Yükle
        </button>
        <Link to={writeLink} className="btn btn--soft">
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
  writeLink,
  onClear,
}: {
  filter: Filter;
  hasQuery: boolean;
  onUpload: () => void;
  writeLink: string;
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
        <Link to={writeLink} className="btn btn--primary">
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
