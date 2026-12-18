import { useEffect, useId, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import { ImagePlus, LoaderCircle } from 'lucide-react';
import {
  DEFAULT_COVER_COLOR,
  type BookMeta,
} from '../../shared/types';
import { BookCover, type CoverBook } from './BookCover';

export const MAX_COVER_BYTES = 6 * 1024 * 1024;
const COVER_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface BookInfoInput {
  title: string;
  author: string;
  coverFile: File | null;
}

interface BookInfoDialogProps {
  open: boolean;
  book: BookMeta | null;
  busy?: boolean;
  error?: string | null;
  onSubmit: (input: BookInfoInput) => void;
  onCancel: () => void;
}

export function BookInfoDialog({
  open,
  book,
  busy = false,
  error,
  onSubmit,
  onCancel,
}: BookInfoDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const titleId = useId();
  const coverInputId = useId();

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const revokePreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  };

  useEffect(() => () => revokePreview(), []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && book) {
      revokePreview();
      setTitle(book.title);
      setAuthor(book.author);
      setCoverFile(null);
      setCoverPreview(null);
      setLocalError(null);
      if (!dialog.open) dialog.showModal();
      requestAnimationFrame(() => {
        titleRef.current?.focus();
        titleRef.current?.select();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [book, open]);

  if (!book) return null;

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current && !busy) onCancel();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!COVER_TYPES.has(file.type)) {
      setLocalError('Kapak için JPEG, PNG veya WebP bir görsel seç.');
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      setLocalError('Kapak görseli 6 MB sınırını aşıyor.');
      return;
    }
    revokePreview();
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setCoverFile(file);
    setCoverPreview(url);
    setLocalError(null);
  };

  const shownError = localError ?? error;
  const previewBook: CoverBook = {
    format: book.format,
    title: title.trim() || book.title,
    author: author.trim() || book.author,
    coverColor: book.coverColor ?? DEFAULT_COVER_COLOR,
    coverUrl: coverPreview ?? book.coverUrl,
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal book-info-modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={handleBackdropClick}
    >
      <form
        className="modal__card modal__card--form book-info-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          const nextTitle = title.replace(/\s+/g, ' ').trim();
          if (!nextTitle) {
            setLocalError('Kitabına bir isim ver.');
            titleRef.current?.focus();
            return;
          }
          setLocalError(null);
          onSubmit({
            title: nextTitle,
            author: author.replace(/\s+/g, ' ').trim(),
            coverFile,
          });
        }}
      >
        <h2 id={titleId}>Kitap bilgileri</h2>
        <p className="book-info-dialog__lead">
          Dosyadan gelen başlık, yazar ve kapağı rafına yakışacak şekilde düzenle.
        </p>

        <div className="book-info-layout">
          <div className="book-info-preview">
            <div className="book-info-preview__book">
              <BookCover book={previewBook} />
            </div>
            <span className="aside-hint">Rafındaki görünüm</span>
          </div>

          <div className="book-info-fields">
            <label className="field">
              <span className="field__label">Kitap adı</span>
              <input
                ref={titleRef}
                className="text-input"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  if (localError) setLocalError(null);
                }}
                maxLength={180}
                autoComplete="off"
                aria-invalid={Boolean(shownError) && !title.trim()}
              />
            </label>

            <label className="field">
              <span className="field__label">Yazar</span>
              <input
                className="text-input"
                value={author}
                onChange={(event) => setAuthor(event.target.value)}
                maxLength={120}
                placeholder="Yazar adı (isteğe bağlı)"
                autoComplete="off"
              />
            </label>

            <div className="field">
              <span className="field__label">Kapak</span>
              <input
                ref={fileInputRef}
                id={coverInputId}
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
              />
              <div className="book-info-cover-actions">
                <button
                  type="button"
                  className="btn btn--soft book-info-cover-btn"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy}
                >
                  <ImagePlus size={15} aria-hidden="true" />
                  {book.coverUrl || coverFile ? 'Kapağı değiştir' : 'Kapak görseli seç'}
                </button>
                {(coverFile || book.coverUrl) && (
                  <span className="book-info-cover-name">
                    {coverFile ? coverFile.name : 'Mevcut kapak'}
                  </span>
                )}
              </div>
              <p className="book-info-cover-hint">JPEG, PNG veya WebP · en fazla 6 MB</p>
            </div>
          </div>
        </div>

        {shownError && (
          <p className="field-error" role="alert">
            {shownError}
          </p>
        )}

        <div className="modal__actions">
          <button type="button" className="btn btn--soft" onClick={onCancel} disabled={busy}>
            Vazgeç
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
            Kaydet
          </button>
        </div>
      </form>
    </dialog>
  );
}
