import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import { CircleCheck, FileDown, LoaderCircle } from 'lucide-react';
import { BOOK_PAGE_SIZES, type BookPageSize } from '../../shared/types';
import { api, errorMessage } from '../lib/api';

interface ExportDialogProps {
  open: boolean;
  bookId: string | null;
  title: string;
  pageSize: BookPageSize;
  onClose: () => void;
}

function suggestedPath(title: string): string {
  const filename =
    title
      .trim()
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .slice(0, 80)
      .trim() || 'kitap';
  return `~/${filename}.pdf`;
}

export function ExportDialog({
  open,
  bookId,
  title,
  pageSize,
  onClose,
}: ExportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pathInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const pathId = useId();
  const errorId = useId();

  const [path, setPath] = useState('');
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [exportedPath, setExportedPath] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setPath(suggestedPath(title));
      setOverwrite(false);
      setBusy(false);
      setError(null);
      setLocalError(null);
      setExportedPath(null);
      if (!dialog.open) dialog.showModal();
      requestAnimationFrame(() => pathInputRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
    }
      // Only reset the form when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current && !busy) onClose();
  };

  const submit = async () => {
    if (!bookId || busy) return;
    const targetPath = path.trim();
    if (!targetPath) {
      setLocalError('Kaydetmek istediğin dosya yolunu yaz.');
      pathInputRef.current?.focus();
      return;
    }

    setBusy(true);
    setError(null);
    setLocalError(null);
    try {
      const result = await api.exportBookPdf(bookId, {
        path: targetPath,
        overwrite,
      });
      setExportedPath(result.path);
    } catch (exportError) {
      setError(errorMessage(exportError));
    } finally {
      setBusy(false);
    }
  };

  const size = BOOK_PAGE_SIZES[pageSize];
  const shownError = localError ?? error;

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={handleBackdropClick}
    >
      <form
        className="modal__card modal__card--form export-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {exportedPath ? (
          <>
            <span className="export-dialog__success" aria-hidden="true">
              <CircleCheck size={26} />
            </span>
            <h2 id={titleId}>PDF kaydedildi</h2>
            <p className="export-dialog__lead">
              Kitabın dışa aktarıldı ve seçtiğin konuma yazıldı.
            </p>
            <code className="export-dialog__saved-path">{exportedPath}</code>
            <div className="modal__actions">
              <button type="button" className="btn btn--primary" onClick={onClose}>
                Kapat
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id={titleId}>PDF olarak dışa aktar</h2>
            <p className="export-dialog__lead">
              <strong>{title.trim() || 'Kitabın'}</strong> kayıtlı hâliyle,
              seçtiğin sayfa boyutunda bir PDF dosyasına yazılacak.
            </p>

            <div className="export-dialog__meta">
              <span>
                <strong>{size.label}</strong> · {size.description}
              </span>
              <span>PDF</span>
            </div>

            <label className="field" htmlFor={pathId}>
              <span className="field__label">Kaydedilecek dosya yolu</span>
              <input
                ref={pathInputRef}
                id={pathId}
                className={`text-input export-dialog__path ${shownError ? 'has-error' : ''}`}
                value={path}
                onChange={(event) => {
                  setPath(event.target.value);
                  if (localError) setLocalError(null);
                  if (error) setError(null);
                }}
                placeholder="~/Kitap.pdf"
                spellCheck={false}
                autoComplete="off"
                disabled={busy}
                aria-invalid={Boolean(shownError)}
                aria-describedby={shownError ? errorId : undefined}
              />
            </label>
            <p className="export-dialog__hint">
              <code>~</code> ev klasörünü ifade eder; tam bir yol da yazabilirsin.
              Bir klasör yazarsan dosya otomatik adlandırılır.
            </p>

            <label className="export-dialog__overwrite">
              <input
                type="checkbox"
                checked={overwrite}
                onChange={(event) => setOverwrite(event.target.checked)}
                disabled={busy}
              />
              <span>Dosya zaten varsa üzerine yaz</span>
            </label>

            {shownError && (
              <div className="field-error export-dialog__error" id={errorId} role="alert">
                {shownError}
              </div>
            )}

            <div className="modal__actions">
              <button type="button" className="btn btn--soft" onClick={onClose} disabled={busy}>
                Vazgeç
              </button>
              <button type="submit" className="btn btn--primary" disabled={busy}>
                {busy ? (
                  <LoaderCircle size={16} className="spin" aria-hidden="true" />
                ) : (
                  <FileDown size={16} aria-hidden="true" />
                )}
                {busy ? 'Dışa aktarılıyor…' : 'PDF oluştur'}
              </button>
            </div>
          </>
        )}
      </form>
    </dialog>
  );
}
