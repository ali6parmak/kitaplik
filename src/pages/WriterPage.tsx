import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import { Placeholder } from '@tiptap/extensions';
import {
  ArrowLeft,
  Check,
  CircleAlert,
  CircleCheck,
  CircleDot,
  LoaderCircle,
  PenLine,
  Save,
} from 'lucide-react';
import {
  COVER_THEMES,
  DEFAULT_COVER_COLOR,
  DEFAULT_LINE_HEIGHT,
  DEFAULT_PARAGRAPH_SPACING,
  MAX_LINE_HEIGHT,
  MAX_PARAGRAPH_SPACING,
  MIN_LINE_HEIGHT,
  MIN_PARAGRAPH_SPACING,
  type BookDetail,
  type CoverColor,
  type LineHeightValue,
  type ParagraphSpacingValue,
} from '../../shared/types';
import { api, errorMessage } from '../lib/api';
import { countWords, formatNumber, readingMinutes } from '../lib/format';
import { libraryHref } from '../lib/libraryRoutes';
import { useToast } from '../hooks/useToast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { BookCover, type CoverBook } from '../components/BookCover';
import { EditorToolbar } from '../components/EditorToolbar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SpacingControl } from '../components/SpacingControl';

export default function WriterPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const initialLibraryId = searchParams.get('library');
  const gateLibraryHref = libraryHref(initialLibraryId);
  const [initialBook, setInitialBook] = useState<BookDetail | null | undefined>(
    id ? undefined : null,
  );
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;

    if (!id) {
      setInitialBook(null);
      setLoadError('');
      return;
    }

    setInitialBook(undefined);
    setLoadError('');

    void api
      .getBook(id)
      .then((book) => {
        if (!active) return;
        if (book.kind !== 'written') {
          setLoadError('Bu bir PDF kitap. Burada yalnızca kendi yazdıklarını düzenleyebilirsin.');
          setInitialBook(null);
          return;
        }
        setInitialBook(book);
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(errorMessage(error));
        setInitialBook(null);
      });

    return () => {
      active = false;
    };
  }, [id]);

  useDocumentTitle(
    initialBook?.title ? `${initialBook.title} — Kitaplık` : 'Yeni kitap — Kitaplık',
  );

  if (initialBook === undefined) {
    return (
      <div className="writer-gate">
        <div className="writer-gate__card" role="status" aria-live="polite">
          <LoaderCircle size={30} className="spin" aria-hidden="true" />
          <h1>Kitabın hazırlanıyor…</h1>
          <p>Sayfalar senin için hazırlanıyor.</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="writer-gate">
        <div className="writer-gate__card" role="alert">
          <span className="writer-gate__icon">
            <CircleAlert size={28} aria-hidden="true" />
          </span>
          <h1>Bu kitap düzenlenemedi</h1>
          <p>{loadError}</p>
          <div className="writer-gate__actions">
            <Link to={gateLibraryHref} className="btn btn--primary">
              <ArrowLeft size={16} aria-hidden="true" />
              Kitaplığa dön
            </Link>
            <Link to="/write" className="btn btn--soft">
              <PenLine size={16} aria-hidden="true" />
              Yeni kitap yaz
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <WriterWorkspace
      key={initialBook?.id ?? 'new'}
      initialBook={initialBook}
      initialLibraryId={initialLibraryId}
    />
  );
}

function WriterWorkspace({
  initialBook,
  initialLibraryId,
}: {
  initialBook: BookDetail | null;
  initialLibraryId: string | null;
}) {
  const navigate = useNavigate();
  const { notify } = useToast();
  const titleRef = useRef<HTMLInputElement>(null);
  const revisionRef = useRef(0);

  const [bookId, setBookId] = useState<string | null>(initialBook?.id ?? null);
  const [libraryId, setLibraryId] = useState<string | null>(
    initialBook?.libraryId ?? initialLibraryId,
  );
  const [title, setTitle] = useState(initialBook?.title ?? '');
  const [author, setAuthor] = useState(initialBook?.author ?? '');
  const [coverColor, setCoverColor] = useState<CoverColor>(
    initialBook?.coverColor ?? DEFAULT_COVER_COLOR,
  );
  const [lineHeight, setLineHeight] = useState<LineHeightValue>(
    initialBook?.lineHeight ?? DEFAULT_LINE_HEIGHT,
  );
  const [paragraphSpacing, setParagraphSpacing] = useState<ParagraphSpacingValue>(
    initialBook?.paragraphSpacing ?? DEFAULT_PARAGRAPH_SPACING,
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(
    initialBook ? new Date(initialBook.updatedAt) : null,
  );
  const [titleError, setTitleError] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);

  const touch = useCallback(() => {
    revisionRef.current += 1;
    setDirty(true);
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: false,
        code: false,
        codeBlock: false,
      }),
      TextStyle,
      Color.configure({ types: ['textStyle'] }),
      FontFamily.configure({ types: ['textStyle'] }),
      FontSize,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Highlight.configure({ multicolor: true }),
      Placeholder.configure({ placeholder: 'İlk cümleni buraya yaz…' }),
    ],
    content: initialBook?.content ?? '',
    editorProps: {
      attributes: {
        class: 'prose writer-editor',
        spellcheck: 'true',
        'aria-label': 'Kitap metni',
      },
    },
    onUpdate: () => touch(),
  });

  useEffect(() => {
    if (!initialBook) titleRef.current?.focus();
  }, [initialBook]);

  useEffect(() => {
    if (!dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  const save = useCallback(async () => {
    if (!editor || saving) return;

    const nextTitle = title.trim();
    if (!nextTitle) {
      setTitleError(true);
      titleRef.current?.focus();
      notify('Kitabına bir isim vermeden rafa koyamayız.', 'error');
      return;
    }

    const savedRevision = revisionRef.current;
    setSaving(true);

    try {
      const content = editor.getHTML();
      const nextAuthor = author.trim();

      if (bookId) {
        const updated = await api.updateBook(bookId, {
          title: nextTitle,
          author: nextAuthor,
          content,
          coverColor,
          lineHeight,
          paragraphSpacing,
        });
        setSavedAt(new Date(updated.updatedAt));
        if (revisionRef.current === savedRevision) setDirty(false);
        notify('Kitabın kaydedildi.', 'success');
      } else {
        const created = await api.createBook({
          title: nextTitle,
          author: nextAuthor,
          content,
          coverColor,
          lineHeight,
          paragraphSpacing,
          libraryId: libraryId ?? undefined,
        });
        setBookId(created.id);
        setLibraryId(created.libraryId);
        setSavedAt(new Date(created.updatedAt));
        if (revisionRef.current === savedRevision) setDirty(false);
        window.history.replaceState(window.history.state, '', `/write/${created.id}`);
        notify('Kitabın rafa eklendi.', 'success');
      }

      setTitleError(false);
      document.title = `${nextTitle} — Kitaplık`;
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  }, [
    author,
    bookId,
    coverColor,
    editor,
    libraryId,
    lineHeight,
    notify,
    paragraphSpacing,
    saving,
    title,
  ]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [save]);

  const handleBackClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (dirty) {
      event.preventDefault();
      setExitOpen(true);
    }
  };

  const backHref = libraryHref(libraryId);

  const previewBook: CoverBook = {
    kind: 'written',
    title: title.trim() || 'Kitabının adı',
    author: author.trim() || 'Yazar adı',
    coverColor,
    coverUrl: null,
  };

  const savingState = saving
    ? 'saving'
    : dirty
      ? 'dirty'
      : savedAt
        ? 'saved'
        : 'draft';

  return (
    <div className="writer-page">
      <header className="writer-top">
        <div className="writer-top__inner">
          <div className="writer-top__left">
            <Link to={backHref} className="writer-back" onClick={handleBackClick}>
              <ArrowLeft size={18} aria-hidden="true" />
              <span>Kitaplık</span>
            </Link>
            <span className="writer-top__divider" aria-hidden="true" />
            <span className="writer-top__label">
              {bookId ? 'Kitabını düzenle' : 'Yeni kitap'}
            </span>
          </div>

          <div className="writer-top__right">
            <span className={`save-state save-state--${savingState}`} aria-live="polite">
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
              {savingState === 'saved' && (
                <>
                  <CircleCheck size={14} aria-hidden="true" />
                  Kaydedildi
                </>
              )}
              {savingState === 'draft' && (
                <>
                  <CircleDot size={13} aria-hidden="true" />
                  Taslak
                </>
              )}
            </span>

            <button
              type="button"
              className="btn btn--primary writer-save"
              onClick={() => void save()}
              disabled={saving || !editor}
            >
              {saving ? (
                <LoaderCircle size={16} className="spin" aria-hidden="true" />
              ) : (
                <Save size={16} aria-hidden="true" />
              )}
              <span>{saving ? 'Kaydediliyor…' : bookId ? 'Kaydet' : 'Rafa Koy'}</span>
            </button>
          </div>
        </div>
      </header>

      <div className="writer-layout">
        <main className="writer-main">
          {editor ? (
            <EditorToolbar editor={editor} />
          ) : (
            <div className="editor-toolbar editor-toolbar--loading" aria-hidden="true" />
          )}

          <div className="writer-paper">
            <input
              ref={titleRef}
              className={`writer-title ${titleError ? 'has-error' : ''}`}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (titleError) setTitleError(false);
                touch();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  editor?.commands.focus('start');
                }
              }}
              placeholder="Kitabına bir ad ver…"
              aria-label="Kitap adı"
              aria-invalid={titleError}
              maxLength={180}
              autoComplete="off"
            />
            {titleError && (
              <p className="writer-title-error" role="alert">
                Kitabına bir isim vermeden rafa koyamayız.
              </p>
            )}

            <input
              className="writer-author"
              value={author}
              onChange={(event) => {
                setAuthor(event.target.value);
                touch();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  editor?.commands.focus('start');
                }
              }}
              placeholder="Yazar adı (isteğe bağlı)"
              aria-label="Yazar adı"
              maxLength={120}
              autoComplete="off"
            />

            <svg
              className="writer-ornament"
              viewBox="0 0 56 14"
              fill="none"
              aria-hidden="true"
            >
              <path d="M25 2l3 5-3 5-3-5 3-5Z" fill="currentColor" />
              <path d="M2 7h18M36 7h18" stroke="currentColor" strokeWidth="1" opacity=".7" />
              <circle cx="22" cy="7" r="1.2" fill="currentColor" />
              <circle cx="34" cy="7" r="1.2" fill="currentColor" />
            </svg>

            {editor ? (
              <div
                className="writer-editor-wrap"
                style={
                  {
                    lineHeight,
                    '--paragraph-gap': `${paragraphSpacing}em`,
                  } as CSSProperties
                }
              >
                <EditorContent editor={editor} />
              </div>
            ) : (
              <div className="writer-editor-loading" aria-hidden="true" />
            )}
          </div>

          {editor && <EditorFooter editor={editor} />}
        </main>

        <aside className="writer-aside" aria-label="Kitap ayarları">
          <div className="cover-preview">
            <p className="aside-label">Kapak</p>
            <div className="cover-preview__book">
              <BookCover book={previewBook} />
            </div>
            <p className="aside-hint">Rafındaki görünüm</p>
          </div>

          <div className="cover-themes">
            <h2>Kapak rengi</h2>
            <div className="cover-theme-grid">
              {COVER_THEMES.map((theme) => {
                const active = coverColor === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    className={`cover-theme ${active ? 'is-active' : ''}`}
                    onClick={() => {
                      if (theme.id === coverColor) return;
                      setCoverColor(theme.id);
                      touch();
                    }}
                    aria-pressed={active}
                    title={theme.label}
                  >
                    <span
                      className="cover-theme__swatch"
                      style={
                        {
                          '--swatch-bg': theme.background,
                          '--swatch-ink': theme.ink,
                        } as CSSProperties
                      }
                      aria-hidden="true"
                    >
                      Aa
                    </span>
                    <span className="cover-theme__name">{theme.label}</span>
                    {active && <Check size={15} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="spacing-settings">
            <SpacingControl
              label="Satır aralığı"
              value={lineHeight}
              min={MIN_LINE_HEIGHT}
              max={MAX_LINE_HEIGHT}
              step={0.01}
              defaultValue={DEFAULT_LINE_HEIGHT}
              onChange={(value) => {
                if (value === lineHeight) return;
                setLineHeight(value);
                touch();
              }}
            />
            <SpacingControl
              label="Paragraf aralığı"
              value={paragraphSpacing}
              min={MIN_PARAGRAPH_SPACING}
              max={MAX_PARAGRAPH_SPACING}
              step={0.01}
              defaultValue={DEFAULT_PARAGRAPH_SPACING}
              unit="em"
              onChange={(value) => {
                if (value === paragraphSpacing) return;
                setParagraphSpacing(value);
                touch();
              }}
            />
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={exitOpen}
        title="Kaydedilmemiş değişiklikler var"
        description="Yazdıkların henüz kaydedilmedi. Bu sayfadan çıkarsan son değişiklikler kaybolur."
        confirmLabel="Kaydetmeden çık"
        cancelLabel="Yazmaya devam et"
        tone="danger"
        onCancel={() => setExitOpen(false)}
        onConfirm={() => {
          setExitOpen(false);
          setDirty(false);
          navigate(backHref);
        }}
      />
    </div>
  );
}

function EditorFooter({ editor }: { editor: Editor }) {
  const stats = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const words = countWords(current.state.doc.textContent);
      return { words, minutes: readingMinutes(words) };
    },
  });

  return (
    <div className="writer-underbar">
      <span>
        {stats.words === 0
          ? 'Henüz kelime yok'
          : `${formatNumber(stats.words)} kelime · ${stats.minutes} dk okuma`}
      </span>
      <span className="writer-underbar__hint">
        <kbd>Ctrl</kbd>
        <span>+</span>
        <kbd>S</kbd>
        <span>ile kaydet</span>
      </span>
    </div>
  );
}
