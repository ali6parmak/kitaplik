import { useCallback, useRef, useState, type CSSProperties } from 'react';
import { BookOpen, Ellipsis, FolderInput, Pencil, Trash2 } from 'lucide-react';
import type { BookMeta } from '../../shared/types';
import { readingProgressPercent } from '../lib/format';
import { useDismiss } from '../hooks/useDismiss';
import { BookCover } from './BookCover';

interface BookItemProps {
  book: BookMeta;
  index: number;
  onOpen: (book: BookMeta) => void;
  onEdit: (book: BookMeta) => void;
  onMove: (book: BookMeta) => void;
  onDelete: (book: BookMeta) => void;
  canMove: boolean;
}

export function BookItem({
  book,
  index,
  onOpen,
  onEdit,
  onMove,
  onDelete,
  canMove,
}: BookItemProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useDismiss(menuRef, menuOpen, closeMenu);

  const progressPercent = readingProgressPercent(book.progress);
  const hasProgress = book.kind === 'pdf' && book.currentPage > 1 && progressPercent > 0;
  const kindLabel =
    book.kind === 'pdf'
      ? book.pageCount
        ? `PDF · ${book.pageCount} sayfa`
        : 'PDF'
      : 'Kendi kitabın';
  const tilt = index % 2 === 0 ? '-0.4deg' : '0.35deg';

  return (
    <article
      className={`shelf-book ${menuOpen ? 'is-menu-open' : ''}`}
      style={{ '--tilt': tilt } as CSSProperties}
    >
      <button
        type="button"
        className="shelf-book__open"
        onClick={() => onOpen(book)}
        aria-label={`${book.title}${book.author ? `, ${book.author}` : ''} — oku`}
      >
        <span className="shelf-book__cover-wrap">
          <span className="shelf-book__cover">
            <BookCover book={book} />
          </span>
          <span className="shelf-book__info" aria-hidden="true">
            <span className="shelf-book__kind">
              {kindLabel}
              {hasProgress ? ` · %${progressPercent}` : ''}
            </span>
            <span className="shelf-book__title">{book.title}</span>
            {book.author && <span className="shelf-book__author">{book.author}</span>}
          </span>
          {hasProgress && (
            <span className="shelf-book__progress" aria-hidden="true">
              <span style={{ width: `${progressPercent}%` }} />
            </span>
          )}
        </span>
      </button>

      <div className="shelf-book__menu" ref={menuRef}>
        <button
          type="button"
          className="shelf-book__menu-btn"
          aria-label={`${book.title} için seçenekler`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Ellipsis size={18} />
        </button>

        {menuOpen && (
          <div className="book-menu" role="menu" aria-label={`${book.title} seçenekleri`}>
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
              Oku
            </button>
            {book.kind === 'written' && (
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
                Düzenle
              </button>
            )}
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
                Taşı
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
              Sil
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
