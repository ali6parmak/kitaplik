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
  ArrowUpDown,
  BookOpen,
  Check,
  CircleAlert,
  Feather,
  FolderInput,
  LoaderCircle,
  PenLine,
  RefreshCw,
  Search,
  SearchX,
  Star,
  Trash2,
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
import { api, errorMessage, uploadFiles } from '../lib/api';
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
import { BookInfoDialog, type BookInfoInput } from '../components/BookInfoDialog';
import { TagsDialog } from '../components/TagsDialog';
import { BulkMoveDialog } from '../components/BulkMoveDialog';
import {
  GlobalSearchDialog,
  type GlobalSearchTarget,
} from '../components/GlobalSearchDialog';

type Filter = 'all' | 'books' | 'documents' | 'written' | 'favorites';
type SortKey = 'recent' | 'title' | 'author' | 'progress';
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
  const [editingInfo, setEditingInfo] = useState<BookMeta | null>(null);
  const [infoBusy, setInfoBusy] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('recent');
  const [searchAllLibraries, setSearchAllLibraries] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [taggingBook, setTaggingBook] = useState<BookMeta | null>(null);
  const [tagBusy, setTagBusy] = useState(false);
  const [tagError, setTagError] = useState<string | null>(null);
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const [bulkMoveBusy, setBulkMoveBusy] = useState(false);
  const [bulkMoveError, setBulkMoveError] = useState<string | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteBusy, setBulkDeleteBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [pendingBackupFile, setPendingBackupFile] = useState<File | null>(null);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);

  const rememberedLibraryIdRef = useRef<string | null>(loadRememberedActiveLibrary());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupFileInputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        event.key.toLocaleLowerCase('en-US') === 'k'
      ) {
        event.preventDefault();
        setGlobalSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const openSearchTarget = useCallback(
    (target: GlobalSearchTarget) => {
      const params = new URLSearchParams();
      if (target.annotationId) params.set('annotation', target.annotationId);
      if (target.page !== undefined) params.set('page', String(target.page));
      if (target.chapter !== undefined) {
        params.set('chapter', String(target.chapter));
        if (target.offset !== undefined) params.set('offset', String(target.offset));
        if (target.endOffset !== undefined) params.set('end', String(target.endOffset));
      }
      const suffix = params.toString();
      navigate(
        `/read/${encodeURIComponent(target.bookId)}${suffix ? `?${suffix}` : ''}`,
      );
    },
    [navigate],
  );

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
    setSearchAllLibraries(false);
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, [activeLibraryId]);

  useEffect(() => {
    if (!query.trim()) setSearchAllLibraries(false);
  }, [query]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [activeLibraryId, filter, query, searchAllLibraries]);

  const completeMissingCovers = useCallback(
    async (uploaded: BookDetail[]) => {
      const needCover = uploaded.filter(
        (book) => book.format === 'pdf' && !book.coverUrl && book.fileUrl,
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
      const accepted = allFiles.filter((file) =>
        /\.(pdf|epub|cbz|md|markdown|txt)$/i.test(file.name),
      );
      const skipped = allFiles.length - accepted.length;

      if (skipped > 0) {
        notify(`${skipped} dosya desteklenen bir biçimde olmadığı için atlandı.`, 'error');
      }
      if (accepted.length === 0) {
        if (skipped === 0) notify('Yüklenecek bir dosya seç.', 'info');
        return;
      }

      const targetLibraryId = activeLibraryId;
      const targetLibraryName = activeLibraryName;
      setUploading({ count: accepted.length, percent: 0 });

      try {
        const result = await uploadFiles(accepted, targetLibraryId, (fraction) => {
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

  const exportBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const blob = await api.exportBackup();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `kitaplik-yedek-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      notify('Kitaplık yedeği indirildi.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBackupBusy(false);
    }
  };

  const requestBackupImport = () => {
    if (!backupBusy) backupFileInputRef.current?.click();
  };

  const onBackupFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!/\.zip$/i.test(file.name) && file.type !== 'application/zip') {
      notify('Geri yüklenecek dosya bir .zip yedeği olmalı.', 'error');
      return;
    }
    setPendingBackupFile(file);
  };

  const confirmBackupImport = async () => {
    if (!pendingBackupFile || backupBusy) return;
    const file = pendingBackupFile;
    setBackupBusy(true);
    try {
      const result = await api.importBackup(file);
      setPendingBackupFile(null);
      setQuery('');
      setFilter('all');
      setSearchAllLibraries(false);
      setSelectionMode(false);
      setSelectedIds(new Set());
      await loadData();
      notify(
        `Yedek geri yüklendi: ${formatNumber(result.books)} kitap, ${formatNumber(
          result.libraries,
        )} kütüphane.`,
        'success',
      );
    } catch (error) {
      setPendingBackupFile(null);
      notify(errorMessage(error), 'error');
    } finally {
      setBackupBusy(false);
    }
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

  const hasQuery = query.trim().length > 0;
  const globalSearch = hasQuery && searchAllLibraries;
  const visibleBooks = globalSearch ? books : activeBooks;

  const counts = useMemo(() => {
    const books = visibleBooks.filter(
      (book) =>
        book.format === 'pdf' || book.format === 'epub' || book.format === 'cbz',
    ).length;
    const documents = visibleBooks.filter(
      (book) => book.format === 'markdown' || book.format === 'txt',
    ).length;
    const favorites = visibleBooks.filter((book) => book.favorite).length;
    return {
      all: visibleBooks.length,
      books,
      documents,
      written: visibleBooks.filter((book) => book.format === 'written').length,
      favorites,
    };
  }, [visibleBooks]);

  const filteredBooks = useMemo(() => {
    const needle = foldForSearch(query.trim());
    return visibleBooks.filter((book) => {
      if (
        filter === 'books' &&
        book.format !== 'pdf' &&
        book.format !== 'epub' &&
        book.format !== 'cbz'
      ) {
        return false;
      }
      if (
        filter === 'documents' &&
        book.format !== 'markdown' &&
        book.format !== 'txt'
      ) {
        return false;
      }
      if (filter === 'written' && book.format !== 'written') return false;
      if (filter === 'favorites' && !book.favorite) return false;
      if (!needle) return true;
      return (
        foldForSearch(book.title).includes(needle) ||
        foldForSearch(book.author).includes(needle) ||
        book.tags.some((tag) => foldForSearch(tag).includes(needle))
      );
    });
  }, [filter, query, visibleBooks]);

  const sortedBooks = useMemo(() => {
    const list = [...filteredBooks];
    const byTitle = (a: BookMeta, b: BookMeta) =>
      foldForSearch(a.title).localeCompare(foldForSearch(b.title), 'tr');
    if (sortKey === 'title') return list.sort(byTitle);
    if (sortKey === 'author') {
      return list.sort(
        (a, b) =>
          foldForSearch(a.author || a.title).localeCompare(
            foldForSearch(b.author || b.title),
            'tr',
          ) || byTitle(a, b),
      );
    }
    if (sortKey === 'progress') {
      return list.sort(
        (a, b) => (b.progress ?? -1) - (a.progress ?? -1) || byTitle(a, b),
      );
    }
    return list.sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id),
    );
  }, [filteredBooks, sortKey]);

  const libraryNames = useMemo(
    () => Object.fromEntries(libraries.map((library) => [library.id, library.name])),
    [libraries],
  );

  const tagSuggestions = useMemo(() => {
    const unique = new Map<string, string>();
    for (const book of books) {
      for (const tag of book.tags) {
        const key = tag.toLocaleLowerCase('tr-TR');
        if (!unique.has(key)) unique.set(key, tag);
      }
    }
    return [...unique.values()].sort((a, b) => a.localeCompare(b, 'tr'));
  }, [books]);

  const selectedBooks = useMemo(
    () => books.filter((book) => selectedIds.has(book.id)),
    [books, selectedIds],
  );

  const bulkDestinations = useMemo(() => {
    const sourceLibraries = new Set(selectedBooks.map((book) => book.libraryId));
    if (sourceLibraries.size === 1) {
      const [only] = sourceLibraries;
      return libraries.filter((library) => library.id !== only);
    }
    return libraries;
  }, [libraries, selectedBooks]);

  const allVisibleSelected =
    sortedBooks.length > 0 && sortedBooks.every((book) => selectedIds.has(book.id));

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

  const toggleFavorite = async (book: BookMeta) => {
    const next = !book.favorite;
    setBooks((current) =>
      current.map((item) => (item.id === book.id ? { ...item, favorite: next } : item)),
    );
    try {
      await api.updateBook(book.id, { favorite: next });
      notify(
        next ? `“${book.title}” favorilere eklendi.` : `“${book.title}” favorilerden çıkarıldı.`,
        next ? 'success' : 'info',
      );
    } catch (error) {
      setBooks((current) =>
        current.map((item) =>
          item.id === book.id ? { ...item, favorite: book.favorite } : item,
        ),
      );
      notify(errorMessage(error), 'error');
    }
  };

  const openTags = (book: BookMeta) => {
    setTagError(null);
    setTaggingBook(book);
  };

  const handleTagsSubmit = async (tags: string[]) => {
    if (!taggingBook) return;
    const target = taggingBook;
    setTagBusy(true);
    setTagError(null);
    try {
      const updated = await api.updateBook(target.id, { tags });
      setBooks((current) =>
        current.map((book) => (book.id === updated.id ? { ...book, ...updated } : book)),
      );
      setTaggingBook(null);
      notify(
        tags.length > 0
          ? `“${target.title}” etiketleri güncellendi.`
          : `“${target.title}” etiketleri temizlendi.`,
        'success',
      );
    } catch (error) {
      setTagError(errorMessage(error));
    } finally {
      setTagBusy(false);
    }
  };

  const exitSelection = () => {
    setSelectionMode(false);
    setSelectedIds(new Set());
    setBulkMoveOpen(false);
    setBulkMoveError(null);
  };

  const toggleSelectionMode = () => {
    if (selectionMode) {
      exitSelection();
    } else {
      setSelectionMode(true);
      setSelectedIds(new Set());
    }
  };

  const toggleSelectBook = (book: BookMeta) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(book.id)) next.delete(book.id);
      else next.add(book.id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (sortedBooks.every((book) => next.has(book.id))) {
        for (const book of sortedBooks) next.delete(book.id);
      } else {
        for (const book of sortedBooks) next.add(book.id);
      }
      return next;
    });
  };

  const openBulkMove = () => {
    setBulkMoveError(null);
    setBulkMoveOpen(true);
  };

  const handleBulkMove = async (destinationId: string) => {
    if (selectedBooks.length === 0) return;
    setBulkMoveBusy(true);
    setBulkMoveError(null);
    const movedIds: string[] = [];
    try {
      for (const book of selectedBooks) {
        const updated = await api.updateBook(book.id, { libraryId: destinationId });
        movedIds.push(book.id);
        setBooks((current) =>
          current.map((item) =>
            item.id === book.id
              ? { ...item, libraryId: updated.libraryId, updatedAt: updated.updatedAt }
              : item,
          ),
        );
      }
      const destination = libraries.find((library) => library.id === destinationId);
      setBulkMoveOpen(false);
      exitSelection();
      notify(
        movedIds.length === 1
          ? `“${selectedBooks[0].title}” ${
              destination ? `“${destination.name}” kütüphanesine` : 'başka bir kütüphaneye'
            } taşındı.`
          : `${movedIds.length} kitap ${
              destination ? `“${destination.name}” kütüphanesine` : 'başka bir kütüphaneye'
            } taşındı.`,
        'success',
      );
    } catch (error) {
      if (movedIds.length > 0) await loadData(true);
      setBulkMoveError(errorMessage(error));
    } finally {
      setBulkMoveBusy(false);
    }
  };

  const confirmBulkDelete = async () => {
    if (selectedBooks.length === 0) return;
    const targets = selectedBooks;
    setBulkDeleteBusy(true);
    const deletedIds: string[] = [];
    try {
      for (const book of targets) {
        await api.deleteBook(book.id);
        deletedIds.push(book.id);
      }
      setBooks((current) => current.filter((book) => !deletedIds.includes(book.id)));
      setBulkDeleteOpen(false);
      exitSelection();
      notify(
        deletedIds.length === 1
          ? `“${targets[0].title}” rafından kaldırıldı.`
          : `${deletedIds.length} kitap raftan kaldırıldı.`,
        'info',
      );
    } catch (error) {
      if (deletedIds.length > 0) {
        setBooks((current) => current.filter((book) => !deletedIds.includes(book.id)));
      }
      setBulkDeleteOpen(false);
      exitSelection();
      notify(errorMessage(error), 'error');
      await loadData(true);
    } finally {
      setBulkDeleteBusy(false);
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

  const openBookInfo = (book: BookMeta) => {
    setInfoError(null);
    setEditingInfo(book);
  };

  const handleBookInfoSubmit = async (input: BookInfoInput) => {
    if (!editingInfo) return;
    const target = editingInfo;
    setInfoBusy(true);
    setInfoError(null);
    try {
      let saved = await api.updateBook(target.id, {
        title: input.title,
        author: input.author,
      });
      setBooks((current) =>
        current.map((book) => (book.id === saved.id ? { ...book, ...saved } : book)),
      );
      if (input.coverFile) {
        saved = await api.uploadCover(target.id, input.coverFile);
        setBooks((current) =>
          current.map((book) => (book.id === saved.id ? { ...book, ...saved } : book)),
        );
      }
      setEditingInfo(null);
      notify(`“${saved.title}” bilgileri güncellendi.`, 'success');
    } catch (error) {
      setInfoError(errorMessage(error));
    } finally {
      setInfoBusy(false);
    }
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

  const showShelf = status === 'ready' && sortedBooks.length > 0;
  const showToolbar = status !== 'error';
  const showLibraryEmpty = status === 'ready' && !globalSearch && activeBooks.length === 0;
  const showNoMatches =
    status === 'ready' && (globalSearch || activeBooks.length > 0) && sortedBooks.length === 0;
  const showCount = status === 'ready' && (globalSearch || activeBooks.length > 0);

  return (
    <div
      className={`library-page ${
        selectionMode && selectedIds.size > 0 ? 'has-bulk-bar' : ''
      }`}
    >
      <header className="site-header">
        <div className="site-header__inner container">
          <Brand to={libraryHref(activeLibraryId)} />
          <div className="site-header__actions">
            <button
              type="button"
              className="btn btn--soft site-header__search"
              onClick={() => setGlobalSearchOpen(true)}
              aria-label="Tüm içerikte ara"
              aria-keyshortcuts="Control+K Meta+K"
              title="Tüm içerikte ara (Ctrl+K)"
            >
              <Search size={17} aria-hidden="true" />
              <span className="btn-label btn-label--long">Ara</span>
              <span className="btn-label btn-label--short">Ara</span>
            </button>
            <ThemePicker variant="library" />
            <button
              type="button"
              className="btn btn--soft site-header__upload"
              onClick={openPicker}
              disabled={Boolean(uploading)}
              aria-label={uploading ? 'Dosyalar yükleniyor' : 'Kitap veya belge yükle'}
              title={
                uploading
                  ? undefined
                  : activeLibrary
                    ? `“${activeLibrary.name}” kütüphanesine PDF, EPUB, CBZ, Markdown veya TXT yükle`
                    : 'Kitap veya belge yükle'
              }
            >
              {uploading ? (
                <LoaderCircle size={17} className="spin" aria-hidden="true" />
              ) : (
                <Upload size={17} aria-hidden="true" />
              )}
              <span className="btn-label btn-label--long">
                {uploading ? 'Yükleniyor…' : 'Kitap Yükle'}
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
        accept=".pdf,.epub,.cbz,.md,.markdown,.txt,application/pdf,application/epub+zip,application/vnd.comicbook+zip,application/x-cbz,text/markdown,text/plain"
        multiple
        hidden
        onChange={onFileInputChange}
      />
      <input
        ref={backupFileInputRef}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={onBackupFileChange}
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
              backupBusy={backupBusy}
              onExportBackup={() => void exportBackup()}
              onImportBackup={requestBackupImport}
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
                    ['books', 'Kitaplar', counts.books],
                    ['documents', 'Belgeler', counts.documents],
                    ['written', 'Yazdıklarım', counts.written],
                    ['favorites', 'Favoriler', counts.favorites],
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

              <div className="library-toolbar__tools">
                <label className="search-field">
                  <Search size={17} aria-hidden="true" />
                  <span className="sr-only">Kitaplarda ara</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Kitap, yazar veya etiket ara"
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

                <label className="sort-field">
                  <ArrowUpDown size={15} aria-hidden="true" />
                  <span className="sr-only">Kitapları sırala</span>
                  <select
                    value={sortKey}
                    onChange={(event) => setSortKey(event.target.value as SortKey)}
                    aria-label="Kitapları sırala"
                  >
                    <option value="recent">Yeni eklenen</option>
                    <option value="title">Başlık A–Z</option>
                    <option value="author">Yazar A–Z</option>
                    <option value="progress">Okuma ilerlemesi</option>
                  </select>
                </label>

                <button
                  type="button"
                  className={`select-toggle ${selectionMode ? 'is-active' : ''}`}
                  onClick={toggleSelectionMode}
                  aria-pressed={selectionMode}
                  title={selectionMode ? 'Toplu seçimi kapat' : 'Toplu seçim yap'}
                >
                  <Check size={15} aria-hidden="true" />
                  {selectionMode ? 'Seçimi bitir' : 'Seç'}
                </button>
              </div>
            </div>
          )}

          {showToolbar && hasQuery && (
            <div className="search-scope-row">
              <span className="search-scope-row__label">Şurada ara:</span>
              <div className="search-scope" role="group" aria-label="Arama kapsamı">
                <button
                  type="button"
                  className={!searchAllLibraries ? 'is-active' : ''}
                  aria-pressed={!searchAllLibraries}
                  onClick={() => setSearchAllLibraries(false)}
                >
                  Bu kütüphane
                </button>
                <button
                  type="button"
                  className={searchAllLibraries ? 'is-active' : ''}
                  aria-pressed={searchAllLibraries}
                  onClick={() => setSearchAllLibraries(true)}
                >
                  Tüm kütüphaneler
                </button>
              </div>
              {globalSearch && (
                <span className="search-scope-row__hint">
                  Tüm kütüphanelerde aranıyor
                </span>
              )}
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

          {showLibraryEmpty && (
            <EmptyLibrary
              uploading={Boolean(uploading)}
              onUpload={openPicker}
              writeLink={writeLink}
            />
          )}

          {showNoMatches && (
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
              books={sortedBooks}
              onOpen={(book) => navigate(`/read/${book.id}`)}
              onEdit={(book) => navigate(`/write/${book.id}`)}
              onEditInfo={openBookInfo}
              onEditTags={openTags}
              onToggleFavorite={(book) => void toggleFavorite(book)}
              onMove={openMoveBook}
              onDelete={(book) => setPendingDelete(book)}
              canMove={libraries.length > 1}
              selectable={selectionMode}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelectBook}
              libraryNames={globalSearch ? libraryNames : undefined}
            />
          )}

          {showCount && (
            <p className="library-count" aria-live="polite">
              {hasQuery || filter !== 'all'
                ? `${formatNumber(sortedBooks.length)} kitap gösteriliyor`
                : `${formatNumber(visibleBooks.length)} kitap`}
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
            <strong>Kitaplarını ve belgelerini rafa bırak</strong>
            <span>
              {activeLibrary
                ? `“${activeLibrary.name}” kütüphanesine eklenecek`
                : 'PDF, EPUB, CBZ, Markdown veya TXT'}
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
                : `${uploading.count > 1 ? `${uploading.count} dosya` : 'Dosya'} yükleniyor…`}
            </span>
            <span className="upload-banner__bar" aria-hidden="true">
              <span style={{ width: `${Math.round(uploading.percent * 100)}%` }} />
            </span>
          </div>
          <strong>{Math.round(uploading.percent * 100)}%</strong>
        </div>
      )}

      {selectionMode && (
        <div
          className={`bulk-bar ${selectedIds.size > 0 ? 'is-active' : ''}`}
          role="region"
          aria-label="Toplu seçim işlemleri"
        >
          <div className="bulk-bar__inner">
            <span className="bulk-bar__count">
              <strong>{formatNumber(selectedIds.size)}</strong> kitap seçildi
            </span>
            <button
              type="button"
              className="bulk-bar__link"
              onClick={toggleSelectAllVisible}
              disabled={sortedBooks.length === 0}
            >
              {allVisibleSelected ? 'Seçimi temizle' : 'Görünenleri seç'}
            </button>
            <span className="bulk-bar__spacer" />
            <button
              type="button"
              className="btn btn--soft bulk-bar__btn"
              onClick={openBulkMove}
              disabled={selectedIds.size === 0 || bulkDestinations.length === 0}
              title={
                bulkDestinations.length === 0
                  ? 'Başka bir kütüphane yok.'
                  : undefined
              }
            >
              <FolderInput size={15} aria-hidden="true" />
              Taşı
            </button>
            <button
              type="button"
              className="btn btn--danger-ghost bulk-bar__btn"
              onClick={() => setBulkDeleteOpen(true)}
              disabled={selectedIds.size === 0}
            >
              <Trash2 size={15} aria-hidden="true" />
              Sil
            </button>
            <button
              type="button"
              className="btn btn--soft bulk-bar__btn"
              onClick={exitSelection}
            >
              Vazgeç
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={pendingDelete ? `“${pendingDelete.title}” silinsin mi?` : ''}
        description={
          pendingDelete?.format === 'written'
            ? 'Kitabın ve içindeki tüm yazılar bu bilgisayardan silinecek. Bu işlem geri alınamaz.'
            : 'Dosyası, kapağı, okuma ilerlemen ve notların bu bilgisayardan silinecek. Bu işlem geri alınamaz.'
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
        key={
          libraryDialog
            ? `library-dialog-${libraryDialog.mode}-${libraryDialog.library?.id ?? 'new'}`
            : 'library-dialog-closed'
        }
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
        key={movingBook ? `move-dialog-${movingBook.id}` : 'move-dialog-closed'}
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

      <BookInfoDialog
        key={editingInfo ? `book-info-${editingInfo.id}` : 'book-info-closed'}
        open={Boolean(editingInfo)}
        book={editingInfo}
        busy={infoBusy}
        error={infoError}
        onSubmit={(input) => void handleBookInfoSubmit(input)}
        onCancel={() => {
          if (!infoBusy) {
            setEditingInfo(null);
            setInfoError(null);
          }
        }}
      />

      <TagsDialog
        key={taggingBook ? `tags-${taggingBook.id}` : 'tags-dialog-closed'}
        open={Boolean(taggingBook)}
        bookTitle={taggingBook?.title ?? ''}
        initialTags={taggingBook?.tags ?? []}
        suggestions={tagSuggestions}
        busy={tagBusy}
        error={tagError}
        onSubmit={(tags) => void handleTagsSubmit(tags)}
        onCancel={() => {
          if (!tagBusy) {
            setTaggingBook(null);
            setTagError(null);
          }
        }}
      />

      <BulkMoveDialog
        key={bulkMoveOpen ? 'bulk-move-open' : 'bulk-move-closed'}
        open={bulkMoveOpen}
        count={selectedBooks.length}
        destinations={bulkDestinations}
        busy={bulkMoveBusy}
        error={bulkMoveError}
        onMove={(destinationId) => void handleBulkMove(destinationId)}
        onCancel={() => {
          if (!bulkMoveBusy) {
            setBulkMoveOpen(false);
            setBulkMoveError(null);
          }
        }}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        title={
          selectedIds.size === 1
            ? `“${selectedBooks[0]?.title ?? ''}” silinsin mi?`
            : `${formatNumber(selectedIds.size)} kitap silinsin mi?`
        }
        description="Seçili kitapların dosyaları, kapakları, yazıları ve okuma ilerlemeleri bu bilgisayardan silinecek. Bu işlem geri alınamaz."
        confirmLabel="Kitapları sil"
        cancelLabel="Vazgeç"
        tone="danger"
        busy={bulkDeleteBusy}
        onCancel={() => {
          if (!bulkDeleteBusy) setBulkDeleteOpen(false);
        }}
        onConfirm={() => void confirmBulkDelete()}
      />

      <ConfirmDialog
        open={Boolean(pendingBackupFile)}
        title="Kitaplık yedekten geri yüklensin mi?"
        description={
          pendingBackupFile
            ? `“${pendingBackupFile.name}” içindeki kütüphaneler, kitaplar, belgeler, dosyalar, yazılar, notlar ve kapaklar mevcut kitaplığın yerine geçecek. Önce mevcut kitaplığın güvenlik yedeği otomatik olarak alınır.`
            : ''
        }
        confirmLabel={backupBusy ? 'Geri yükleniyor…' : 'Yedekten geri yükle'}
        cancelLabel="Vazgeç"
        tone="danger"
        busy={backupBusy}
        onCancel={() => {
          if (!backupBusy) setPendingBackupFile(null);
        }}
        onConfirm={() => void confirmBackupImport()}
      />

      <GlobalSearchDialog
        open={globalSearchOpen}
        onClose={() => setGlobalSearchOpen(false)}
        onOpenTarget={openSearchTarget}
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
      <p>
        İlk kitabını ya da belgeni ekle — PDF, EPUB, CBZ, Markdown veya TXT — ya da
        kendi kitabını yazmaya başla.
      </p>
      <div className="empty-library__actions">
        <button type="button" className="btn btn--primary" onClick={onUpload} disabled={uploading}>
          {uploading ? (
            <LoaderCircle size={16} className="spin" aria-hidden="true" />
          ) : (
            <Upload size={16} aria-hidden="true" />
          )}
          Kitap Yükle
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

  if (filter === 'books') {
    return (
      <div className="state-panel">
        <span className="state-panel__icon">
          <Upload size={26} aria-hidden="true" />
        </span>
        <h2>Henüz kitabın yok</h2>
        <p>Elindeki bir PDF, EPUB veya CBZ dosyasını ekle, rafına yerleşsin.</p>
        <button type="button" className="btn btn--primary" onClick={onUpload}>
          <Upload size={16} aria-hidden="true" />
          Kitap Yükle
        </button>
      </div>
    );
  }

  if (filter === 'documents') {
    return (
      <div className="state-panel">
        <span className="state-panel__icon">
          <Upload size={26} aria-hidden="true" />
        </span>
        <h2>Henüz belgen yok</h2>
        <p>Bir Markdown veya TXT dosyası ekle, rafına yerleşsin.</p>
        <button type="button" className="btn btn--primary" onClick={onUpload}>
          <Upload size={16} aria-hidden="true" />
          Dosya Yükle
        </button>
      </div>
    );
  }

  if (filter === 'favorites') {
    return (
      <div className="state-panel">
        <span className="state-panel__icon">
          <Star size={26} aria-hidden="true" />
        </span>
        <h2>Henüz favori kitabın yok</h2>
        <p>Bir kitabın ⋯ menüsünden favorilere ekleyerek burada topla.</p>
        <button type="button" className="btn btn--soft" onClick={onClear}>
          Tüm kitapları göster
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
