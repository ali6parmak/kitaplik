import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { Highlighter, LoaderCircle, Plus, Trash2 } from 'lucide-react';
import {
  ANNOTATION_COLORS,
  DEFAULT_ANNOTATION_COLOR,
  MAX_TRACKED_TERMS,
  MAX_TRACKED_TERM_LENGTH,
  getAnnotationColor,
  normalizeTrackedTermText,
  type AnnotationColor,
  type TrackedTerm,
} from '../../shared/types';
import { normalizeTrackedTermKey } from '../../shared/termMatching';
import { t } from '../lib/i18n';

interface TrackedTermsDialogProps {
  open: boolean;
  terms: TrackedTerm[];
  initialText?: string;
  busy?: boolean;
  error?: string | null;
  onSave: (terms: TrackedTerm[]) => void;
  onClose: () => void;
}

function createTermId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `term-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function TrackedTermsDialog({
  open,
  terms,
  initialText = '',
  busy = false,
  error,
  onSave,
  onClose,
}: TrackedTermsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();

  const [draft, setDraft] = useState<TrackedTerm[]>(() =>
    terms.map((term) => ({ ...term })),
  );
  const [text, setText] = useState('');
  const [color, setColor] = useState<AnnotationColor>(DEFAULT_ANNOTATION_COLOR);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setDraft(terms.map((term) => ({ ...term })));
      setText(normalizeTrackedTermText(initialText));
      setColor(DEFAULT_ANNOTATION_COLOR);
      setLocalError(null);
      if (!dialog.open) dialog.showModal();
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [initialText, open, terms]);

  const shownError = localError ?? error;

  const appendTerm = (current: TrackedTerm[], rawText: string): TrackedTerm[] | null => {
    const nextText = normalizeTrackedTermText(rawText);
    if (!nextText) {
      setLocalError(t("Kelimeni yaz."));
      inputRef.current?.focus();
      return null;
    }
    if (current.length >= MAX_TRACKED_TERMS) {
      setLocalError(t("En fazla {0} kelime izlenebilir.", [MAX_TRACKED_TERMS]));
      return null;
    }
    const key = normalizeTrackedTermKey(nextText);
    if (current.some((term) => normalizeTrackedTermKey(term.text) === key)) {
      setLocalError(t("Bu kelime zaten izleniyor."));
      inputRef.current?.focus();
      return null;
    }
    const now = new Date().toISOString();
    setLocalError(null);
    return [
      ...current,
      {
        id: createTermId(),
        text: nextText,
        color,
        createdAt: now,
        updatedAt: now,
      },
    ];
  };

  const addCurrentText = () => {
    if (busy) return;
    const next = appendTerm(draft, text);
    if (!next) return;
    setDraft(next);
    setText('');
    inputRef.current?.focus();
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    addCurrentText();
  };

  const removeTerm = (termId: string) => {
    setDraft((current) => current.filter((term) => term.id !== termId));
    setLocalError(null);
  };

  const changeTermColor = (termId: string, nextColor: AnnotationColor) => {
    const now = new Date().toISOString();
    setDraft((current) =>
      current.map((term) =>
        term.id === termId
          ? { ...term, color: nextColor, updatedAt: now }
          : term,
      ),
    );
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    let next = draft;
    if (text.trim()) {
      const appended = appendTerm(next, text);
      if (!appended) return;
      next = appended;
      setDraft(next);
      setText('');
    }
    onSave(next);
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current && !busy) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal tracked-terms-modal"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={handleBackdropClick}
      aria-labelledby={titleId}
    >
      <form className="modal__card modal__card--form tracked-terms-dialog" onSubmit={handleSubmit}>
        <div className="tracked-terms-dialog__head">
          <div>
            <h2 id={titleId}>
              <Highlighter size={21} aria-hidden="true" />
              {t("İzlenen kelimeler")}
            </h2>
            <p className="tracked-terms-dialog__lead">
              {t("Kitap boyunca aynı kelimeyi seçtiğin renkte işaretle.")}
            </p>
          </div>
          <span className="tracked-terms-dialog__count" aria-label={t("{0} / {1} kelime", [draft.length, MAX_TRACKED_TERMS])}>
            {draft.length}/{MAX_TRACKED_TERMS}
          </span>
        </div>

        <div className="tracked-terms-dialog__composer">
          <label className="field tracked-terms-dialog__field" htmlFor={inputId}>
            <span className="field__label">{t("Kelime veya ad")}</span>
            <input
              ref={inputRef}
              id={inputId}
              className="text-input"
              type="text"
              value={text}
              maxLength={MAX_TRACKED_TERM_LENGTH}
              placeholder={t("Örn. Ali Veli")}
              onChange={(event) => {
                setText(event.target.value);
                if (localError) setLocalError(null);
              }}
              onKeyDown={handleInputKeyDown}
              aria-describedby={hintId}
              disabled={busy}
            />
          </label>
          <div className="tracked-terms-color-picker" role="group" aria-label={t("Renk")}>
            {ANNOTATION_COLORS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`tracked-term-swatch ${color === option.id ? 'is-selected' : ''}`}
                style={{ '--swatch': option.value } as CSSProperties}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setColor(option.id)}
                disabled={busy}
                aria-label={t("{0} ile işaretle", [t(option.label)])}
                aria-pressed={color === option.id}
                title={t(option.label)}
              >
                <span aria-hidden="true" />
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn--soft tracked-terms-dialog__add"
            onClick={addCurrentText}
            disabled={busy || !text.trim()}
          >
            <Plus size={15} aria-hidden="true" />
            {t("Ekle")}
          </button>
        </div>

        {shownError && (
          <p id={errorId} className="field-error" role="alert">
            {shownError}
          </p>
        )}

        <div className="tracked-terms-list" role="list" aria-label={t("İzlenen kelimeler")}>
          {draft.length === 0 ? (
            <p className="tracked-terms-empty">
              {t("Henüz izlenen kelime yok. Bir karakter adı ya da sık geçen bir terim ekleyebilirsin.")}
            </p>
          ) : (
            draft.map((term) => (
              <div className="tracked-term-row" role="listitem" key={term.id}>
                <span
                  className="tracked-term-row__marker"
                  style={{ '--swatch': getAnnotationColor(term.color).value } as CSSProperties}
                  aria-hidden="true"
                />
                <span className="tracked-term-row__text">{term.text}</span>
                <div className="tracked-term-row__colors" role="group" aria-label={t("{0} rengi", [term.text])}>
                  {ANNOTATION_COLORS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className={`tracked-term-swatch tracked-term-swatch--small ${
                        term.color === option.id ? 'is-selected' : ''
                      }`}
                      style={{ '--swatch': option.value } as CSSProperties}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => changeTermColor(term.id, option.id)}
                      disabled={busy}
                      aria-label={t("{0} olarak ayarla", [t(option.label)])}
                      aria-pressed={term.color === option.id}
                      title={t(option.label)}
                    >
                      <span aria-hidden="true" />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="tracked-term-row__remove"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => removeTerm(term.id)}
                  disabled={busy}
                  aria-label={t("{0} kelimesini kaldır", [term.text])}
                  title={t("Kaldır")}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            ))
          )}
        </div>

        <p id={hintId} className="tracked-terms-dialog__hint">
          {t("Eşleşmeler büyük/küçük harf ve Türkçe karakter farkı gözetmeden, tam kelime olarak işaretlenir.")}
        </p>

        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>
            {t("Vazgeç")}
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy && <LoaderCircle size={15} className="spin" aria-hidden="true" />}
            {t("Kaydet")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
