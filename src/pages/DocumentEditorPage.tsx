import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  CircleDot,
  LoaderCircle,
  Save,
} from 'lucide-react';
import type { BookDetail } from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { countWords, formatNumber } from '../lib/format';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useToast } from '../hooks/useToast';
import { ThemePicker } from '../components/ThemePicker';
import { UnsavedChangesDialog } from '../components/UnsavedChangesDialog';

type EditorStatus = 'loading' | 'ready' | 'error';

export default function DocumentEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [book, setBook] = useState<BookDetail | null>(null);
  const [status, setStatus] = useState<EditorStatus>('loading');
  const [loadError, setLoadError] = useState('');
  const [originalText, setOriginalText] = useState('');
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const editable = book?.format === 'markdown' || book?.format === 'txt';
  const dirty = status === 'ready' && text !== originalText;
  const blocker = useBlocker(dirty);

  useDocumentTitle(
    book ? `${book.title} — Belgeyi düzenle — Kitaplık` : 'Belgeyi düzenle — Kitaplık',
  );

  useEffect(() => {
    let active = true;

    if (!id) {
      setStatus('error');
      setLoadError('Belge bulunamadı.');
      return;
    }

    setStatus('loading');
    setLoadError('');
    setSaveError(null);
    void (async () => {
      try {
        const loadedBook = await api.getBook(id);
        if (!active) return;
        if (loadedBook.format !== 'markdown' && loadedBook.format !== 'txt') {
          setBook(loadedBook);
          setLoadError('Yalnızca Markdown ve TXT belgeleri düzenlenebilir.');
          setStatus('error');
          return;
        }
        const source = await api.getDocumentSource(id);
        if (!active) return;
        setBook(loadedBook);
        setOriginalText(source.text);
        setText(source.text);
        setStatus('ready');
        window.requestAnimationFrame(() => textareaRef.current?.focus());
      } catch (error) {
        if (!active) return;
        setStatus('error');
        setLoadError(errorMessage(error));
      }
    })();

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  const saveDocument = useCallback(
    async (exitAfter: boolean): Promise<boolean> => {
      if (!id || !book || saving || status !== 'ready') return false;
      if (book.format !== 'markdown' && book.format !== 'txt') return false;
      const format = book.format;
      if (!text.trim()) {
        setSaveError('Belge metni boş olamaz.');
        return false;
      }

      setSaving(true);
      setSaveError(null);
      try {
        const result = await api.saveDocumentSource(id, text, format);
        setBook(result.book);
        setOriginalText(text);
        const notes: string[] = [];
        if (result.removedAnnotations > 0) {
          notes.push(
            `${formatNumber(result.removedAnnotations)} not/vurgu yeni metinde bulunamadığı için kaldırıldı`,
          );
        }
        if (result.removedBookmarks > 0) {
          notes.push(`${formatNumber(result.removedBookmarks)} yer imi kaldırıldı`);
        }
        notify(
          notes.length > 0 ? `Belge kaydedildi. ${notes.join('; ')}.` : 'Belge kaydedildi.',
          notes.length > 0 ? 'info' : 'success',
        );
        if (exitAfter) {
          if (blocker.state === 'blocked') blocker.proceed();
          else navigate(`/read/${id}`);
        }
        return true;
      } catch (error) {
        const message = errorMessage(error);
        setSaveError(message);
        notify(message, 'error');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [blocker, book, id, navigate, notify, saving, status, text],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLocaleLowerCase('tr-TR') === 's'
      ) {
        event.preventDefault();
        if (dirty && !saving) void saveDocument(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dirty, saveDocument, saving]);

  const annotationsCount = book?.annotations.length ?? 0;
  const bookmarksCount = book?.documentBookmarks.length ?? 0;
  const wordCount = useMemo(() => countWords(text), [text]);
  const lineCount = useMemo(() => text.split(/\r\n?|\n/).length, [text]);

  if (status === 'loading') {
    return (
      <div className="writer-gate">
        <div className="writer-gate__card" role="status" aria-live="polite">
          <LoaderCircle size={30} className="spin" aria-hidden="true" />
          <h1>Belge hazırlanıyor…</h1>
          <p>Kaynak metin okunuyor.</p>
        </div>
      </div>
    );
  }

  if (status === 'error' || !book || !editable) {
    const backHref = id && book ? `/read/${book.id}` : '/';
    return (
      <div className="writer-gate">
        <div className="writer-gate__card" role="alert">
          <span className="writer-gate__icon">
            <CircleAlert size={28} aria-hidden="true" />
          </span>
          <h1>Bu belge düzenlenemedi</h1>
          <p>{loadError || 'Belge bulunamadı.'}</p>
          <div className="writer-gate__actions">
            <Link to={backHref} className="btn btn--primary">
              <ArrowLeft size={16} aria-hidden="true" />
              {book ? 'Belgeye dön' : 'Kitaplığa dön'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const formatLabel = book.format === 'markdown' ? 'Markdown' : 'TXT';
  const formatHint =
    book.format === 'markdown'
      ? 'Markdown kaynağını doğrudan düzenle. Başlıklar, bağlantılar ve biçimlendirme kaydettiğinde yeniden oluşturulur.'
      : 'Düz metni doğrudan düzenle. Paragraflar boş satırlarla ayrılır.';
  const preservationNotes: string[] = [];
  if (annotationsCount > 0) {
    preservationNotes.push(
      `${formatNumber(annotationsCount)} not/vurgu yeni metinde bulunabildiği sürece korunur`,
    );
  }
  if (bookmarksCount > 0) {
    preservationNotes.push(`${formatNumber(bookmarksCount)} yer imi kaldırılır`);
  }
  const preservationHint =
    preservationNotes.length > 0
      ? `${preservationNotes.join('; ')}; okuma konumu başa alınır.`
      : 'Kaydettiğinde okuma konumu başa alınır.';
  const savingState = saving
    ? 'saving'
    : saveError
      ? 'error'
      : dirty
        ? 'dirty'
        : 'saved';

  return (
    <div className="writer-page document-editor-page">
      <header className="writer-top">
        <div className="writer-top__inner">
          <div className="writer-top__left">
            <Link
              to={`/read/${book.id}`}
              className="writer-back"
              aria-label="Okuyucuya dön"
            >
              <ArrowLeft size={18} aria-hidden="true" />
              <span>Okuyucuya dön</span>
            </Link>
            <span className="writer-top__divider" aria-hidden="true" />
            <span className="writer-top__label">{book.title}</span>
            <span className="document-editor-badge">{formatLabel}</span>
          </div>

          <div className="writer-top__right">
            <ThemePicker variant="writer" />
            <span
              className={`save-state save-state--${savingState}`}
              aria-live="polite"
              title={saveError ?? undefined}
            >
              {savingState === 'saving' && (
                <>
                  <LoaderCircle size={14} className="spin" aria-hidden="true" />
                  Kaydediliyor…
                </>
              )}
              {savingState === 'dirty' && (
                <>
                  <CircleDot size={13} aria-hidden="true" />
                  Kaydedilmedi
                </>
              )}
              {savingState === 'error' && (
                <>
                  <CircleAlert size={13} aria-hidden="true" />
                  Kaydedilemedi
                </>
              )}
              {savingState === 'saved' && (
                <>
                  <CircleCheck size={14} aria-hidden="true" />
                  Kaydedildi
                </>
              )}
            </span>
            <button
              type="button"
              className="btn btn--primary writer-save"
              onClick={() => void saveDocument(false)}
              disabled={!dirty || saving}
            >
              {saving ? (
                <LoaderCircle size={16} className="spin" aria-hidden="true" />
              ) : (
                <Save size={16} aria-hidden="true" />
              )}
              <span>{saving ? 'Kaydediliyor…' : 'Kaydet'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="document-editor-main">
        <div className="document-editor-card">
          <div className="document-editor-meta">
            <p className="document-editor-hint">{formatHint}</p>
            <p className="document-editor-note">{preservationHint}</p>
          </div>

          <label className="sr-only" htmlFor="document-editor-source">
            Belge metni
          </label>
          <textarea
            id="document-editor-source"
            ref={textareaRef}
            className={`document-editor-textarea ${saveError ? 'has-error' : ''}`}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              if (saveError) setSaveError(null);
            }}
            spellCheck={book.format === 'txt'}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="soft"
            aria-invalid={Boolean(saveError)}
          />

          {saveError && (
            <p className="field-error document-editor-error" role="alert">
              {saveError}
            </p>
          )}

          <footer className="document-editor-status">
            <span>{formatNumber(wordCount)} kelime</span>
            <span>{formatNumber(lineCount)} satır</span>
            <span>{formatNumber(text.length)} karakter</span>
            <span className="document-editor-shortcut">Ctrl/Cmd + S ile kaydet</span>
          </footer>
        </div>
      </main>

      {blocker.state === 'blocked' && (
        <UnsavedChangesDialog
          open
          saving={saving}
          onCancel={() => blocker.reset()}
          onDiscard={() => blocker.proceed()}
          onSaveAndExit={() => void saveDocument(true)}
        />
      )}
    </div>
  );
}
