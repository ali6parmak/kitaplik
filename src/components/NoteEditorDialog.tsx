import { useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import {
  ANNOTATION_COLORS,
  DEFAULT_ANNOTATION_COLOR,
  MAX_ANNOTATION_NOTE_LENGTH,
  getAnnotationColor,
  type AnnotationColor,
} from '../../shared/types';
import { t } from '../lib/i18n';


interface NoteEditorDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  excerpt: string;
  initialNote?: string;
  initialColor?: AnnotationColor;
  title?: string;
  submitLabel?: string;
  allowEmptyNote?: boolean;
  busy?: boolean;
  error?: string | null;
  onSave: (note: string, color: AnnotationColor) => void;
  onCancel: () => void;
}

export function NoteEditorDialog({
  open,
  mode,
  excerpt,
  initialNote = '',
  initialColor = DEFAULT_ANNOTATION_COLOR,
  title,
  submitLabel,
  allowEmptyNote = false,
  busy = false,
  error,
  onSave,
  onCancel,
}: NoteEditorDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const noteId = useId();
  const errorId = useId();

  const [note, setNote] = useState(initialNote);
  const [color, setColor] = useState<AnnotationColor>(initialColor);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setNote(initialNote);
      setColor(initialColor);
      setLocalError(null);
      if (!dialog.open) dialog.showModal();
      requestAnimationFrame(() => textareaRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
    }
  }, [initialColor, initialNote, open]);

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
      aria-labelledby={titleId}
    >
      <form
        className="modal__card modal__card--form note-editor"
        onSubmit={(event) => {
          event.preventDefault();
          if (busy) return;
          const trimmed = note.trim();
          if (!trimmed && !allowEmptyNote) {
            setLocalError(t("Notuna bir şeyler yaz."));
            textareaRef.current?.focus();
            return;
          }
          setLocalError(null);
          onSave(trimmed, color);
        }}
      >
        <h2 id={titleId}>
          {mode === 'create' ? t("Not ekle") : (title ?? t("Notu düzenle"))}
        </h2>

        <blockquote
          className="note-editor__excerpt"
          style={{ '--annotation-color': getAnnotationColor(color).value } as CSSProperties}
        >
          {excerpt}
        </blockquote>

        <label className="field note-editor__field" htmlFor={noteId}>
          <span className="field__label">{t("Notun")}</span>
          <textarea
            id={noteId}
            ref={textareaRef}
            className={`note-editor__textarea ${shownError ? 'has-error' : ''}`}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              if (localError) setLocalError(null);
            }}
            onKeyDown={(event) => {
              if (!busy && (event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            rows={4}
            maxLength={MAX_ANNOTATION_NOTE_LENGTH}
            placeholder={t("Bu bölümle ilgili notunu yaz…")}
            aria-invalid={Boolean(shownError)}
            aria-describedby={shownError ? errorId : undefined}
          />
        </label>

        {mode === 'edit' && allowEmptyNote && (
          <p className="note-editor__hint">
            {t("Not alanını boş bırakırsan bu kayıt yalnızca renkli bir vurgu olarak kalır.")}
          </p>
        )}
        {mode === 'create' && allowEmptyNote && (
          <p className="note-editor__hint">
            {t("Not alanını boş bırakırsan seçim, not metni olmayan boş bir not işareti olarak kaydedilir. Yalnızca renkli vurgu için araç çubuğundaki renklerden birini seçebilirsin.")}
          </p>
        )}

        <fieldset className="note-editor__colors">
          <legend>{t("Vurgu rengi")}</legend>
          <div className="note-color-picker">
            {ANNOTATION_COLORS.map((option) => {
              const active = color === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`note-color ${active ? 'is-active' : ''}`}
                  onClick={() => setColor(option.id)}
                  aria-pressed={active}
                  aria-label={t(option.label)}
                  title={t(option.label)}
                >
                  <span style={{ background: option.value }} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </fieldset>

        {shownError && (
          <div className="field-error" id={errorId} role="alert">
            {shownError}
          </div>
        )}

        <div className="modal__actions">
          <button type="button" className="btn btn--soft" onClick={onCancel} disabled={busy}>
            {t("Vazgeç")}
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
            {mode === 'create' ? t("Notu kaydet") : (submitLabel ?? t("Notu güncelle"))}
          </button>
        </div>
      </form>
    </dialog>
  );
}
