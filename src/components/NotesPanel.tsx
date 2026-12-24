import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  Download,
  Highlighter,
  Pencil,
  Quote,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import {
  ANNOTATION_COLORS,
  DEFAULT_ANNOTATION_COLOR,
  getAnnotationColor,
  isPdfAnnotation,
  type AnnotationColor,
  type AnnotationPatch,
  type BookAnnotation,
} from '../../shared/types';
import { errorMessage } from '../lib/api';
import { foldForSearch } from '../lib/format';
import { useToast } from '../hooks/useToast';
import { ConfirmDialog } from './ConfirmDialog';
import { NoteEditorDialog } from './NoteEditorDialog';
import { QuoteCardDialog } from './QuoteCardDialog';
import { t } from '../lib/i18n';


interface NotesPanelProps {
  bookTitle: string;
  bookAuthor?: string;
  formatLabel: string;
  annotations: BookAnnotation[];
  chapterTitles?: string[];
  focusId: string | null;
  onClose: () => void;
  onJump: (annotation: BookAnnotation) => void;
  onUpdateAnnotation: (
    annotationId: string,
    patch: AnnotationPatch,
  ) => Promise<BookAnnotation>;
  onDeleteAnnotation: (annotationId: string) => Promise<void>;
}

interface NoteGroup {
  key: number;
  isPage: boolean;
  label: string;
  items: BookAnnotation[];
}

export function NotesPanel({
  bookTitle,
  bookAuthor = '',
  formatLabel,
  annotations,
  chapterTitles,
  focusId,
  onClose,
  onJump,
  onUpdateAnnotation,
  onDeleteAnnotation,
}: NotesPanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  const { notify } = useToast();
  const [focusedId, setFocusedId] = useState<string | null>(focusId);
  const [editing, setEditing] = useState<BookAnnotation | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BookAnnotation | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [quoteTarget, setQuoteTarget] = useState<BookAnnotation | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'note' | 'highlight'>('all');
  const [colorFilter, setColorFilter] = useState<AnnotationColor | 'all'>('all');

  useEffect(() => {
    setFocusedId(focusId);
    if (!focusId) return;
    setFilterQuery('');
    setKindFilter('all');
    setColorFilter('all');

    const scrollTimer = window.setTimeout(() => {
      const cards = panelRef.current?.querySelectorAll<HTMLElement>('[data-note-id]');
      const target = Array.from(cards ?? []).find((card) => card.dataset.noteId === focusId);
      target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 80);
    const clearTimer = window.setTimeout(() => {
      setFocusedId((current) => (current === focusId ? null : current));
    }, 2800);

    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [focusId]);

  const groupNumber = (annotation: BookAnnotation) =>
    isPdfAnnotation(annotation) ? annotation.page : annotation.chapter;

  const locationLabel = (annotation: BookAnnotation) =>
    isPdfAnnotation(annotation)
      ? t("Sayfa {0}", [annotation.page])
      : chapterTitles?.[annotation.chapter]?.trim() ||
        t("Bölüm {0}", [annotation.chapter + 1]);

  const sorted = useMemo(
    () =>
      [...annotations].sort(
        (a, b) =>
          groupNumber(a) - groupNumber(b) ||
          Date.parse(a.createdAt) - Date.parse(b.createdAt) ||
          a.id.localeCompare(b.id),
      ),
    [annotations],
  );

  const foldedFilterQuery = foldForSearch(filterQuery.trim());
  const filteredSorted = useMemo(
    () =>
      sorted.filter((annotation) => {
        if (kindFilter !== 'all' && annotation.kind !== kindFilter) return false;
        if (colorFilter !== 'all' && annotation.color !== colorFilter) return false;
        if (!foldedFilterQuery) return true;
        return (
          foldForSearch(annotation.text).includes(foldedFilterQuery) ||
          Boolean(
            annotation.note &&
              foldForSearch(annotation.note).includes(foldedFilterQuery),
          )
        );
      }),
    [colorFilter, foldedFilterQuery, kindFilter, sorted],
  );

  const groups = useMemo(() => {
    const result: NoteGroup[] = [];
    for (const annotation of filteredSorted) {
      const key = groupNumber(annotation);
      const last = result[result.length - 1];
      if (last && last.key === key) last.items.push(annotation);
      else {
        result.push({
          key,
          isPage: isPdfAnnotation(annotation),
          label: locationLabel(annotation),
          items: [annotation],
        });
      }
    }
    return result;
  }, [chapterTitles, filteredSorted]);

  const noteCount = annotations.filter((annotation) => annotation.kind === 'note').length;
  const highlightCount = annotations.length - noteCount;
  const hasFilters =
    filterQuery.trim().length > 0 || kindFilter !== 'all' || colorFilter !== 'all';
  const clearFilters = () => {
    setFilterQuery('');
    setKindFilter('all');
    setColorFilter('all');
  };

  const handleSaveEdit = async (note: string, color: AnnotationColor) => {
    if (!editing) return;
    setEditBusy(true);
    setEditError(null);
    try {
      await onUpdateAnnotation(editing.id, { note, color });
      setEditing(null);
      notify(t("Not güncellendi."), 'success');
    } catch (error) {
      setEditError(errorMessage(error));
    } finally {
      setEditBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setDeleteBusy(true);
    try {
      await onDeleteAnnotation(target.id);
      setPendingDelete(null);
      notify(target.kind === 'note' ? t("Not silindi.") : t("Vurgu kaldırıldı."), 'info');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const exportMarkdown = () => {
    const lines: string[] = [
      t("# {0} — Notlar ve vurgular", [bookTitle]),
      '',
      t("{0} not · {1} vurgu", [noteCount, highlightCount]),
    ];
    let currentKey: number | null = null;

    for (const annotation of sorted) {
      const key = groupNumber(annotation);
      if (key !== currentKey) {
        currentKey = key;
        lines.push('', `## ${locationLabel(annotation)}`, '');
      }
      lines.push(annotation.kind === 'note' ? '### Not' : '### Vurgu');
      for (const line of annotation.text.split('\n')) lines.push(`> ${line}`);
      if (annotation.kind === 'note' && annotation.note) {
        lines.push('', annotation.note);
      }
      lines.push('', t("_Renk: {0}_", [t(getAnnotationColor(annotation.color).label)]), '');
    }

    const safeTitle =
      bookTitle
        .trim()
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .slice(0, 80)
        .trim() || 'kitap';
    const blob = new Blob([`${lines.join('\n').trimEnd()}\n`], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeTitle}-notlar.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    notify(t("Notlar Markdown olarak indirildi."), 'success');
  };

  return (
    <aside
      id="reader-notes-panel"
      ref={panelRef}
      className="notes-panel"
      aria-label={t("Notlar ve vurgular")}
    >
      <header className="notes-panel__header">
        <div>
          <span className="notes-panel__eyebrow">{formatLabel}</span>
          <h2>{t("Notlar ve vurgular")}</h2>
          <p className="notes-panel__summary">
            {annotations.length === 0
              ? t("Henüz kayıt yok")
              : t("{0} not · {1} vurgu", [noteCount, highlightCount])}
          </p>
        </div>
        <div className="notes-panel__header-actions">
          {annotations.length > 0 && (
            <button
              type="button"
              className="notes-panel__close"
              onClick={exportMarkdown}
              aria-label={t("Notları Markdown olarak indir")}
              title={t("Markdown olarak indir")}
            >
              <Download size={17} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="notes-panel__close"
            onClick={onClose}
            aria-label={t("Notlar panelini kapat")}
            title={t("Kapat")}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="notes-panel__body">
        {annotations.length === 0 ? (
          <div className="notes-panel__empty">
            <span className="notes-panel__empty-icon">
              <StickyNote size={24} aria-hidden="true" />
            </span>
            <h3>{t("Henüz not ya da vurgu yok")}</h3>
            <p>
              {t("Bir metin seç. Açılan araç çubuğundan bir renge tıklayarak notsuz işaretle,")} <strong>{t("Alıntı")}</strong> {t("ile kart oluştur ya da")}{' '}
              <strong>{t("Not ekle")}</strong> {t("ile notunu yaz; boş bırakırsan boş bir not işareti kaydedilir.")}
            </p>
          </div>
        ) : (
          <>
            <div className="notes-filters">
              <label className="notes-filter-search">
                <Search size={14} aria-hidden="true" />
                <span className="sr-only">{t("Notlarda ara")}</span>
                <input
                  type="search"
                  value={filterQuery}
                  onChange={(event) => setFilterQuery(event.target.value)}
                  placeholder={t("Notlarda ve vurgularda ara")}
                  autoComplete="off"
                  spellCheck={false}
                />
                {filterQuery && (
                  <button
                    type="button"
                    className="notes-filter-search__clear"
                    onClick={() => setFilterQuery('')}
                    aria-label={t("Not aramasını temizle")}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                )}
              </label>
              <div className="notes-filter-row">
                <div
                  className="notes-filter-group"
                  role="group"
                  aria-label={t("Kayıt türü")}
                >
                  {(
                    [
                      ['all', t("Tümü")],
                      ['note', t("Notlar")],
                      ['highlight', t("Vurgular")],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={`notes-filter-chip ${
                        kindFilter === value ? 'is-active' : ''
                      }`}
                      aria-pressed={kindFilter === value}
                      onClick={() => setKindFilter(value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div
                  className="notes-filter-colors"
                  role="group"
                  aria-label={t("Renk filtresi")}
                >
                  <button
                    type="button"
                    className={`notes-filter-color notes-filter-color--all ${
                      colorFilter === 'all' ? 'is-active' : ''
                    }`}
                    aria-label={t("Tüm renkler")}
                    aria-pressed={colorFilter === 'all'}
                    title={t("Tüm renkler")}
                    onClick={() => setColorFilter('all')}
                  >
                    <span aria-hidden="true" />
                  </button>
                  {ANNOTATION_COLORS.map((color) => (
                    <button
                      key={color.id}
                      type="button"
                      className={`notes-filter-color ${
                        colorFilter === color.id ? 'is-active' : ''
                      }`}
                      style={{ '--swatch': color.value } as CSSProperties}
                      aria-label={t("{0} rengi", [t(color.label)])}
                      aria-pressed={colorFilter === color.id}
                      title={t(color.label)}
                      onClick={() => setColorFilter(color.id)}
                    >
                      <span style={{ background: color.value }} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
              <div className="notes-filter-meta" aria-live="polite">
                <span>
                  {hasFilters
                    ? t("{0} / {1} kayıt gösteriliyor", [filteredSorted.length, annotations.length])
                    : t("{0} kayıt", [annotations.length])}
                </span>
                {hasFilters && (
                  <button
                    type="button"
                    className="notes-filter-clear"
                    onClick={clearFilters}
                  >
                    {t("Filtreleri temizle")}
                  </button>
                )}
              </div>
            </div>

            {filteredSorted.length === 0 ? (
              <div className="notes-panel__empty notes-panel__empty--compact">
                <span className="notes-panel__empty-icon">
                  <Search size={20} aria-hidden="true" />
                </span>
                <h3>{t("Eşleşen kayıt yok")}</h3>
                <p>{t("Filtreleri değiştirip yeniden dene.")}</p>
              </div>
            ) : (
              groups.map((group) => (
                <section
                  className="notes-group"
                  key={`${group.isPage ? 'p' : 'c'}-${group.key}`}
                >
                  <h3 className="notes-group__title">{group.label}</h3>
                  {group.items.map((annotation) => {
                    const color = getAnnotationColor(annotation.color);
                    const focused = focusedId === annotation.id;
                    return (
                      <article
                        key={annotation.id}
                        className={`note-card note-card--${annotation.kind} ${
                          focused ? 'is-focused' : ''
                        }`}
                        data-note-id={annotation.id}
                        style={{ '--annotation-color': color.value } as CSSProperties}
                      >
                        <button
                          type="button"
                          className="note-card__main"
                          onClick={() => onJump(annotation)}
                          title={t("Konuma git")}
                        >
                          <span className="note-card__meta">
                            <span className="note-card__kind">
                              {annotation.kind === 'note' ? (
                                <>
                                  <StickyNote size={12} aria-hidden="true" />
                                  {t("Not")}
                                </>
                              ) : (
                                <>
                                  <Highlighter size={12} aria-hidden="true" />
                                  {t("Vurgu")}
                                </>
                              )}
                            </span>
                            <span className="note-card__dot" aria-hidden="true" />
                          </span>
                          <span className="note-card__quote">{annotation.text}</span>
                          {annotation.kind === 'note' && annotation.note && (
                            <span className="note-card__note">{annotation.note}</span>
                          )}
                        </button>

                        <div className="note-card__actions">
                          <button
                            type="button"
                            className="note-card__action"
                            onClick={() => {
                              setEditError(null);
                              setEditing(annotation);
                            }}
                            aria-label={t("{0} kaydını düzenle", [annotation.text.slice(0, 50)])}
                            title={
                              annotation.kind === 'note'
                                ? t("Notu düzenle")
                                : t("Vurguyu düzenle")
                            }
                          >
                            <Pencil size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="note-card__action"
                            onClick={() => setQuoteTarget(annotation)}
                            aria-label={t("{0} için alıntı kartı oluştur", [annotation.text.slice(0, 50)])}
                            title={t("Alıntı kartı oluştur")}
                          >
                            <Quote size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="note-card__action note-card__action--danger"
                            onClick={() => setPendingDelete(annotation)}
                            aria-label={t("{0} kaydını sil", [annotation.text.slice(0, 50)])}
                            title={
                              annotation.kind === 'note' ? t("Notu sil") : t("Vurguyu kaldır")
                            }
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </section>
              ))
            )}
          </>
        )}
      </div>

      <QuoteCardDialog
        open={Boolean(quoteTarget)}
        excerpt={quoteTarget?.text ?? ''}
        bookTitle={bookTitle}
        bookAuthor={bookAuthor}
        onClose={() => setQuoteTarget(null)}
      />

      <NoteEditorDialog
        key={editing?.id ?? 'edit-closed'}
        open={Boolean(editing)}
        mode="edit"
        excerpt={editing?.text ?? ''}
        initialNote={editing?.note ?? ''}
        initialColor={editing?.color ?? DEFAULT_ANNOTATION_COLOR}
        title={editing?.kind === 'note' ? t("Notu düzenle") : t("Vurguyu düzenle")}
        submitLabel={editing?.kind === 'note' ? t("Notu güncelle") : t("Kaydet")}
        allowEmptyNote
        busy={editBusy}
        error={editError}
        onSave={(note, color) => void handleSaveEdit(note, color)}
        onCancel={() => {
          if (!editBusy) {
            setEditing(null);
            setEditError(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title={
          pendingDelete?.kind === 'note'
            ? t("Bu not silinsin mi?")
            : t("Bu vurgu kaldırılsın mı?")
        }
        description={
          pendingDelete?.kind === 'note'
            ? t("Seçili metindeki not ve vurgu kaldırılacak. Bu işlem geri alınamaz.")
            : t("Seçili metindeki vurgu kaldırılacak. Bu işlem geri alınamaz.")
        }
        confirmLabel={pendingDelete?.kind === 'note' ? t("Notu sil") : t("Vurguyu kaldır")}
        cancelLabel={t("Vazgeç")}
        tone="danger"
        busy={deleteBusy}
        onCancel={() => {
          if (!deleteBusy) setPendingDelete(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </aside>
  );
}
