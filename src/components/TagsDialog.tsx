import { useEffect, useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import { LoaderCircle, Plus, Tag, X } from 'lucide-react';
import {
  MAX_BOOK_TAGS,
  MAX_TAG_LENGTH,
  normalizeBookTags,
} from '../../shared/types';
import { t } from '../lib/i18n';


interface TagsDialogProps {
  open: boolean;
  bookTitle: string;
  initialTags: string[];
  suggestions: string[];
  busy?: boolean;
  error?: string | null;
  onSubmit: (tags: string[]) => void;
  onCancel: () => void;
}

export function TagsDialog({
  open,
  bookTitle,
  initialTags,
  suggestions,
  busy = false,
  error,
  onSubmit,
  onCancel,
}: TagsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const [tags, setTags] = useState<string[]>(initialTags);
  const [input, setInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setTags(initialTags);
      setInput('');
      setLocalError(null);
      if (!dialog.open) dialog.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (dialog.open) {
      dialog.close();
    }
  }, [initialTags, open]);

  const suggestionList = useMemo(() => {
    const current = new Set(tags.map((tag) => tag.toLocaleLowerCase('tr-TR')));
    return suggestions.filter((tag) => !current.has(tag.toLocaleLowerCase('tr-TR'))).slice(0, 12);
  }, [suggestions, tags]);

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current && !busy) onCancel();
  };

  const addTags = (raw: string) => {
    const incoming = raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (incoming.length === 0) return;
    const next = normalizeBookTags([...tags, ...incoming]);
    if (next.length === tags.length) {
      setInput('');
      return;
    }
    setTags(next);
    setInput('');
    setLocalError(null);
  };

  const removeTag = (tag: string) => {
    setTags((current) => current.filter((value) => value !== tag));
    setLocalError(null);
  };

  const submit = () => {
    const finalTags = normalizeBookTags(input.trim() ? [...tags, ...input.split(',')] : tags);
    onSubmit(finalTags);
  };

  const shownError = localError ?? error;

  return (
    <dialog
      ref={dialogRef}
      className="modal tags-dialog-modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={handleBackdropClick}
    >
      <form
        className="modal__card modal__card--form tags-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <h2 id={titleId}>{t("Etiketler")}</h2>
        <p className="tags-dialog__lead">
          “{bookTitle}{t("” için etiket ekle. Etiketler aramada da bulunur.")}
        </p>

        <div className="tags-dialog__list" aria-label={t("Kitabın etiketleri")}>
          {tags.length === 0 ? (
            <span className="tags-dialog__empty">
              <Tag size={15} aria-hidden="true" />
              {t("Henüz etiket yok")}
            </span>
          ) : (
            tags.map((tag) => (
              <span key={tag} className="tag-chip tag-chip--removable">
                {tag}
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  aria-label={t("{0} etiketini kaldır", [tag])}
                  title={t("Etiketi kaldır")}
                  disabled={busy}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </span>
            ))
          )}
        </div>

        <div className="tags-dialog__add">
          <input
            ref={inputRef}
            className="text-input tags-dialog__input"
            value={input}
            onChange={(event) => {
              setInput(event.target.value);
              if (localError) setLocalError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ',') {
                event.preventDefault();
                if (tags.length >= MAX_BOOK_TAGS) {
                  setLocalError(t("En fazla {0} etiket ekleyebilirsin.", [MAX_BOOK_TAGS]));
                  return;
                }
                addTags(input);
              }
            }}
            maxLength={MAX_TAG_LENGTH * 2}
            placeholder={t("Etiket yaz ve Enter’a bas…")}
            aria-label={t("Yeni etiket")}
            autoComplete="off"
            disabled={busy}
          />
          <button
            type="button"
            className="btn btn--soft tags-dialog__add-btn"
            onClick={() => {
              if (tags.length >= MAX_BOOK_TAGS) {
                setLocalError(t("En fazla {0} etiket ekleyebilirsin.", [MAX_BOOK_TAGS]));
                return;
              }
              addTags(input);
            }}
            disabled={busy || !input.trim()}
          >
            <Plus size={15} aria-hidden="true" />
            {t("Ekle")}
          </button>
        </div>

        {suggestionList.length > 0 && (
          <div className="tags-dialog__suggestions">
            <span className="field__label">{t("Kitaplığındaki etiketler")}</span>
            <div className="tags-dialog__suggestion-list">
              {suggestionList.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="tag-chip tag-chip--button"
                  onClick={() => {
                    if (tags.length >= MAX_BOOK_TAGS) {
                      setLocalError(t("En fazla {0} etiket ekleyebilirsin.", [MAX_BOOK_TAGS]));
                      return;
                    }
                    addTags(tag);
                  }}
                  disabled={busy}
                >
                  <Plus size={11} aria-hidden="true" />
                  {tag}
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="tags-dialog__hint">
          {t("En fazla")} {MAX_BOOK_TAGS} {t("etiket · her etiket en fazla")} {MAX_TAG_LENGTH} {t("karakter.")}
        </p>

        {shownError && (
          <p className="field-error" role="alert">
            {shownError}
          </p>
        )}

        <div className="modal__actions">
          <button type="button" className="btn btn--soft" onClick={onCancel} disabled={busy}>
            {t("Vazgeç")}
          </button>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
            {t("Kaydet")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
