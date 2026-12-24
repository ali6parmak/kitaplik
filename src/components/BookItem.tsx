import { useCallback, useRef, useState, type CSSProperties } from 'react';
import {
  BookOpen,
  Check,
  Ellipsis,
  FolderInput,
  Pencil,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import type { BookMeta } from '../../shared/types';
import { readingProgressPercent } from '../lib/format';
import { useDismiss } from '../hooks/useDismiss';
import { BookCover } from './BookCover';
import { t } from '../lib/i18n';


interface BookItemProps {
  book: BookMeta;
  index: number;
  onOpen: (book: BookMeta) => void;
  onEdit: (book: BookMeta) => void;
  onEditInfo: (book: BookMeta) => void;
  onEditTags: (book: BookMeta) => void;
  onToggleFavorite: (book: BookMeta) => void;
  onMove: (book: BookMeta) => void;
  onDelete: (book: BookMeta) => void;
  canMove: boolean;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (book: BookMeta) => void;
  libraryName?: string;
}

export function BookItem({
  book,
  index,
  onOpen,
  onEdit,
  onEditInfo,
  onEditTags,
  onToggleFavorite,
  onMove,
  onDelete,
  canMove,
  selectable = false,
  selected = false,
  onToggleSelect,
  libraryName,
}: BookItemProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useDismiss(menuRef, menuOpen, closeMenu);

  const progressPercent = readingProgressPercent(book.progress);
  const isPaginated = book.format === 'pdf' || book.format === 'cbz';
  const hasProgress =
    (isPaginated ? book.currentPage > 1 : book.format !== 'written') &&
    progressPercent > 0;
  let kindLabel: string;
  switch (book.format) {
    case 'pdf':
      kindLabel = book.pageCount ? t("PDF · {0} sayfa", [book.pageCount]) : 'PDF';
      break;
    case 'cbz':
      kindLabel = book.pageCount ? t("CBZ · {0} sayfa", [book.pageCount]) : 'CBZ';
      break;
    case 'epub':
      kindLabel = 'EPUB';
      break;
    case 'markdown':
      kindLabel = 'Markdown';
      break;
    case 'txt':
      kindLabel = 'TXT';
      break;
    default:
      kindLabel = t("Kendi kitabın");
  }
  const tilt = index % 2 === 0 ? '-0.4deg' : '0.35deg';

  return (
    <article
      className={`shelf-book ${menuOpen ? 'is-menu-open' : ''} ${
        selectable ? 'is-selectable' : ''
      } ${selected ? 'is-selected' : ''}`}
      style={{ '--tilt': tilt } as CSSProperties}
    >
      <button
        type="button"
        className="shelf-book__open"
        onClick={() => (selectable ? onToggleSelect?.(book) : onOpen(book))}
        aria-label={
          selectable
            ? t("{0}{1} — seç", [book.title, selected ? ', seçili' : ''])
            : t("{0}{1} — oku", [book.title, book.author ? `, ${book.author}` : ''])
        }
        aria-pressed={selectable ? selected : undefined}
      >
        <span className="shelf-book__cover-wrap">
          <span className="shelf-book__cover">
            <BookCover book={book} />
          </span>
          {selectable ? (
            <span className="shelf-book__check" aria-hidden="true">
              {selected && <Check size={15} strokeWidth={3} />}
            </span>
          ) : (
            book.favorite && (
              <span className="shelf-book__favorite" aria-hidden="true">
                <Star size={12} fill="currentColor" />
              </span>
            )
          )}
          <span className="shelf-book__info" aria-hidden="true">
            <span className="shelf-book__kind">
              {kindLabel}
              {hasProgress ? ` · %${progressPercent}` : ''}
              {libraryName ? ` · ${libraryName}` : ''}
            </span>
            <span className="shelf-book__title">{book.title}</span>
            {book.author && <span className="shelf-book__author">{book.author}</span>}
            {book.tags.length > 0 && (
              <span className="shelf-book__tags">
                {book.tags
                  .slice(0, 2)
                  .map((tag) => `#${tag}`)
                  .join(' ')}
                {book.tags.length > 2 ? ` +${book.tags.length - 2}` : ''}
              </span>
            )}
          </span>
          {hasProgress && (
            <span className="shelf-book__progress" aria-hidden="true">
              <span style={{ width: `${progressPercent}%` }} />
            </span>
          )}
        </span>
      </button>

      {!selectable && (
      <div className="shelf-book__menu" ref={menuRef}>
        <button
          type="button"
          className="shelf-book__menu-btn"
          aria-label={t("{0} için seçenekler", [book.title])}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Ellipsis size={18} />
        </button>

        {menuOpen && (
          <div className="book-menu" role="menu" aria-label={t("{0} seçenekleri", [book.title])}>
            <button
              type="button"
              role="menuitem"
              className="book-menu__item"
              onClick={() => {
                closeMenu();
                onOpen(book);
              }}
            >
              <BookOpen size={15} aria-hidden="true" />
              {t("Oku")}
            </button>
            {book.format === 'written' && (
              <button
                type="button"
                role="menuitem"
                className="book-menu__item"
                onClick={() => {
                  closeMenu();
                  onEdit(book);
                }}
              >
                <Pencil size={15} aria-hidden="true" />
                {t("Düzenle")}
              </button>
            )}
            {book.format !== 'written' && (
              <button
                type="button"
                role="menuitem"
                className="book-menu__item"
                onClick={() => {
                  closeMenu();
                  onEditInfo(book);
                }}
              >
                <Pencil size={15} aria-hidden="true" />
                {t("Bilgileri düzenle")}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="book-menu__item"
              onClick={() => {
                closeMenu();
                onToggleFavorite(book);
              }}
            >
              <Star size={15} fill={book.favorite ? 'currentColor' : 'none'} aria-hidden="true" />
              {book.favorite ? t("Favorilerden çıkar") : t("Favorilere ekle")}
            </button>
            <button
              type="button"
              role="menuitem"
              className="book-menu__item"
              onClick={() => {
                closeMenu();
                onEditTags(book);
              }}
            >
              <Tag size={15} aria-hidden="true" />
              {t("Etiketler")}
            </button>
            {canMove && (
              <button
                type="button"
                role="menuitem"
                className="book-menu__item"
                onClick={() => {
                  closeMenu();
                  onMove(book);
                }}
              >
                <FolderInput size={15} aria-hidden="true" />
                {t("Taşı")}
              </button>
            )}
            <span className="book-menu__divider" role="separator" />
            <button
              type="button"
              role="menuitem"
              className="book-menu__item book-menu__item--danger"
              onClick={() => {
                closeMenu();
                onDelete(book);
              }}
            >
              <Trash2 size={15} aria-hidden="true" />
              {t("Sil")}
            </button>
          </div>
        )}
      </div>
      )}
    </article>
  );
}
