import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import { t } from '../lib/i18n';


interface LibraryDialogProps {
  open: boolean;
  mode: 'create' | 'rename';
  initialName?: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}

export function LibraryDialog({
  open,
  mode,
  initialName = '',
  busy = false,
  error,
  onSubmit,
  onCancel,
}: LibraryDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initialName);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setName(initialName);
      setLocalError(null);
      if (!dialog.open) dialog.showModal();
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, initialName]);

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current && !busy) onCancel();
  };

  const shownError = localError ?? error;

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={handleBackdropClick}
      aria-labelledby="library-dialog-title"
    >
      <form
        className="modal__card modal__card--form"
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = name.replace(/\s+/g, ' ').trim();
          if (!trimmed) {
            setLocalError(t("Kütüphaneye bir ad ver."));
            inputRef.current?.focus();
            return;
          }
          setLocalError(null);
          onSubmit(trimmed);
        }}
      >
        <h2 id="library-dialog-title">
          {mode === 'create' ? t("Yeni kütüphane") : t("Kütüphaneyi yeniden adlandır")}
        </h2>

        <label className="field">
          <span className="field__label">{t("Kütüphane adı")}</span>
          <input
            ref={inputRef}
            className={`text-input ${shownError ? 'has-error' : ''}`}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (localError) setLocalError(null);
            }}
            maxLength={60}
            placeholder={t("örn. technical")}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={Boolean(shownError)}
            aria-describedby={shownError ? 'library-dialog-error' : undefined}
          />
        </label>

        {shownError && (
          <p className="field-error" id="library-dialog-error" role="alert">
            {shownError}
          </p>
        )}

        <div className="modal__actions">
          <button type="button" className="btn btn--soft" onClick={onCancel} disabled={busy}>
            {t("Vazgeç")}
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
            {mode === 'create' ? t("Oluştur") : t("Kaydet")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
