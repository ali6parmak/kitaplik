import { useEffect, useState, type CSSProperties } from 'react';
import {
  bookFormatCoverLabel,
  getCoverTheme,
  type BookFormat,
  type CoverColor,
} from '../../shared/types';
import { t } from '../lib/i18n';


export interface CoverBook {
  format: BookFormat;
  title: string;
  author: string;
  coverColor: CoverColor;
  coverUrl: string | null;
}

interface BookCoverProps {
  book: CoverBook;
  className?: string;
  eager?: boolean;
}

function titleSize(title: string): 'normal' | 'long' | 'xlong' {
  const length = title.trim().length;
  if (length > 44) return 'xlong';
  if (length > 26) return 'long';
  return 'normal';
}

export function BookCover({ book, className = '', eager = false }: BookCoverProps) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [book.coverUrl]);

  const theme = getCoverTheme(book.coverColor);
  const showImage = book.format !== 'written' && Boolean(book.coverUrl) && !imageFailed;
  const displayTitle = book.title.trim() || t("İsimsiz kitap");
  const displayAuthor =
    book.author.trim() ||
    (book.format === 'written' ? t("İsimsiz yazar") : t("Kitaplık arşivi"));

  const style = {
    '--cover-theme': theme.background,
    '--cover-ink': theme.ink,
    '--cover-accent': theme.accent,
  } as CSSProperties;

  return (
    <div
      className={`book-cover ${showImage ? 'book-cover--image' : 'book-cover--designed'} book-cover--${book.format} ${className}`}
      style={style}
      data-theme={theme.id}
      data-title-size={titleSize(displayTitle)}
    >
      {showImage ? (
        <img
          className="book-cover__img"
          src={book.coverUrl ?? undefined}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <div className="book-cover__inner" aria-hidden="true">
          <span className="book-cover__imprint">
            {book.format === 'written'
              ? 'KİTAPLIK'
              : `${bookFormatCoverLabel(book.format)} · KİTAPLIK`}
          </span>
          <div className="book-cover__center">
            <svg className="book-cover__ornament" viewBox="0 0 56 14" fill="none">
              <path d="M25 2l3 5-3 5-3-5 3-5Z" fill="currentColor" />
              <path d="M2 7h18M36 7h18" stroke="currentColor" strokeWidth="1" opacity=".75" />
              <circle cx="22" cy="7" r="1.2" fill="currentColor" opacity=".8" />
              <circle cx="34" cy="7" r="1.2" fill="currentColor" opacity=".8" />
            </svg>
            <span className="book-cover__title">{displayTitle}</span>
          </div>
          <span className="book-cover__author">{displayAuthor}</span>
        </div>
      )}
      <span className="book-cover__spine" aria-hidden="true" />
    </div>
  );
}
