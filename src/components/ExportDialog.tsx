import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import { CircleCheck, FileDown, LoaderCircle } from 'lucide-react';
import { BOOK_PAGE_SIZES, type BookPageSize } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { t } from '../lib/i18n';


interface ExportDialogProps {
  open: boolean;
  bookId: string | null;
  title: string;
  pageSize: BookPageSize;
  onClose: () => void;
}

interface SavePickerWritable {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
}

interface SavePickerHandle {
  name: string;
  createWritable(): Promise<SavePickerWritable>;
}

type SavePicker = (options: {
  suggestedName?: string;
  types?: { description?: string; accept: Record<string, string[]> }[];
}) => Promise<SavePickerHandle>;

interface ExportResult {
  name: string;
  mode: 'saved' | 'downloaded';
}

function suggestedFilename(title: string): string {
  const base =
    title
      .trim()
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .slice(0, 80)
      .trim() || 'kitap';
  return `${base}.pdf`;
}

function getSavePicker(): SavePicker | undefined {
  if (typeof window === 'undefined') return undefined;
  const host = window as unknown as { showSaveFilePicker?: SavePicker };
  return typeof host.showSaveFilePicker === 'function'
    ? host.showSaveFilePicker.bind(host)
    : undefined;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function isAbortError(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === 'AbortError';
}

function isSecurityError(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === 'SecurityError';
}

export function ExportDialog({
  open,
  bookId,
  title,
  pageSize,
  onClose,
}: ExportDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const errorId = useId();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);

  const filePickerAvailable = Boolean(getSavePicker());
  const filename = suggestedFilename(title);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setBusy(false);
      setError(null);
      setResult(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current && !busy) onClose();
  };

  const submit = async () => {
    if (!bookId || busy) return;

    // Ask for the destination first: the File System Access API needs the
    // original click as its user gesture, before we start the slow PDF render.
    let handle: SavePickerHandle | undefined;
    const picker = getSavePicker();
    if (picker) {
      try {
        handle = await picker({
          suggestedName: filename,
          types: [
            {
              description: t("PDF belgesi"),
              accept: { 'application/pdf': ['.pdf'] },
            },
          ],
        });
      } catch (pickerError) {
        if (isAbortError(pickerError)) return;
        if (!isSecurityError(pickerError)) {
          setError(errorMessage(pickerError));
          return;
        }
        // Embedded/restricted contexts can block the picker; fall back to a
        // regular browser download below.
        handle = undefined;
      }
    }

    setBusy(true);
    setError(null);
    try {
      const blob = await api.exportBookPdf(bookId);
      if (handle) {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        setResult({ name: handle.name, mode: 'saved' });
      } else {
        downloadBlob(blob, filename);
        setResult({ name: filename, mode: 'downloaded' });
      }
    } catch (exportError) {
      setError(errorMessage(exportError));
    } finally {
      setBusy(false);
    }
  };

  const size = BOOK_PAGE_SIZES[pageSize];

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
        {result ? (
          <>
            <span className="export-dialog__success" aria-hidden="true">
              <CircleCheck size={26} />
            </span>
            <h2 id={titleId}>
              {result.mode === 'saved' ? t("PDF kaydedildi") : t("PDF indirildi")}
            </h2>
            <p className="export-dialog__lead">
              {result.mode === 'saved'
                ? t("PDF seçtiğin konuma kaydedildi.")
                : t("PDF tarayıcının indirme klasörüne kaydedildi.")}
            </p>
            <code className="export-dialog__saved-path">{result.name}</code>
            <div className="modal__actions">
              <button type="button" className="btn btn--primary" onClick={onClose}>
                {t("Kapat")}
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id={titleId}>{t("PDF olarak dışa aktar")}</h2>
            <p className="export-dialog__lead">
              <strong>{title.trim() || t("Kitabın")}</strong> {t("kayıtlı hâliyle,")}{' '}
              {size.label} {t("boyutunda bir PDF dosyasına yazılacak.")}
            </p>

            <div className="export-dialog__meta">
              <span>
                <strong>{size.label}</strong> · {size.description}
              </span>
              <span>PDF</span>
            </div>

            <p className="export-dialog__filename">
              {t("Önerilen dosya adı:")} <code>{filename}</code>
            </p>
            <p className="export-dialog__hint">
              {filePickerAvailable
                ? t("Kaydet’e bastığında tarayıcının dosya kaydetme penceresi açılır; dosyanı istediğin klasöre kaydedebilirsin.")
                : t("Bu tarayıcı dosya konumu seçmeyi desteklemiyor; PDF tarayıcının indirme klasörüne kaydedilir.")}
            </p>

            {error && (
              <div className="field-error export-dialog__error" id={errorId} role="alert">
                {error}
              </div>
            )}

            <div className="modal__actions">
              <button type="button" className="btn btn--soft" onClick={onClose} disabled={busy}>
                {t("Vazgeç")}
              </button>
              <button type="submit" className="btn btn--primary" disabled={busy || !bookId}>
                {busy ? (
                  <LoaderCircle size={16} className="spin" aria-hidden="true" />
                ) : (
                  <FileDown size={16} aria-hidden="true" />
                )}
                {busy
                  ? t("Hazırlanıyor…")
                  : filePickerAvailable
                    ? t("Kaydet…")
                    : t("PDF indir")}
              </button>
            </div>
          </>
        )}
      </form>
    </dialog>
  );
}
