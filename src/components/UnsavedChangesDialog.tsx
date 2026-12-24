import { useEffect, useId, useRef, type MouseEvent } from 'react';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import { t } from '../lib/i18n';


interface UnsavedChangesDialogProps {
  open: boolean;
  saving?: boolean;
  onCancel: () => void;
  onDiscard: () => void;
  onSaveAndExit: () => void;
}

export function UnsavedChangesDialog({
  open,
  saving = false,
  onCancel,
  onDiscard,
  onSaveAndExit,
}: UnsavedChangesDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current && !saving) onCancel();
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onCancel();
      }}
      onClick={handleBackdropClick}
    >
      <div className="modal__card unsaved-dialog">
        <span className="unsaved-dialog__icon" aria-hidden="true">
          <CircleAlert size={22} />
        </span>
        <h2 id={titleId}>{t("Kaydedilmemiş değişiklikler var")}</h2>
        <p>
          {t("Yazdıkların henüz kaydedilmedi. Bu sayfadan çıkarsan son değişiklikler kaybolur.")}
        </p>
        <div className="modal__actions unsaved-dialog__actions">
          <button
            type="button"
            className="btn btn--soft"
            onClick={onCancel}
            disabled={saving}
            autoFocus
          >
            {t("Yazmaya devam et")}
          </button>
          <button
            type="button"
            className="btn btn--danger-ghost"
            onClick={onDiscard}
            disabled={saving}
          >
            {t("Kaydetmeden çık")}
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={onSaveAndExit}
            disabled={saving}
          >
            {saving && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
            {t("Kaydet ve çık")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
