import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BookMeta } from '../../shared/types';
import { BookItem } from './BookItem';
import {
  columnsForWidth,
  type LibraryDensity,
  type LibraryViewMode,
} from '../lib/libraryView';
import { t } from '../lib/i18n';


interface ShelfProps {
  books: BookMeta[];
  onOpen: (book: BookMeta) => void;
  onEdit: (book: BookMeta) => void;
  onEditInfo: (book: BookMeta) => void;
  onEditTags: (book: BookMeta) => void;
  onToggleFavorite: (book: BookMeta) => void;
  onMove: (book: BookMeta) => void;
  onDelete: (book: BookMeta) => void;
  canMove: boolean;
  selectable: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (book: BookMeta) => void;
  libraryNames?: Record<string, string>;
  viewMode: LibraryViewMode;
  density: LibraryDensity;
}

function chunk<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    rows.push(items.slice(index, index + size));
  }
  return rows;
}

export function Shelf({
  books,
  onOpen,
  onEdit,
  onEditInfo,
  onEditTags,
  onToggleFavorite,
  onMove,
  onDelete,
  canMove,
  selectable,
  selectedIds,
  onToggleSelect,
  libraryNames,
  viewMode,
  density,
}: ShelfProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(4);

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const update = () =>
      setColumns(columnsForWidth(element.clientWidth, viewMode, density));
    update();

    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [density, viewMode]);

  const rows = useMemo(() => chunk(books, columns), [books, columns]);

  const renderBook = (book: BookMeta, index: number) => (
    <BookItem
      key={book.id}
      book={book}
      index={index}
      onOpen={onOpen}
      onEdit={onEdit}
      onEditInfo={onEditInfo}
      onEditTags={onEditTags}
      onToggleFavorite={onToggleFavorite}
      onMove={onMove}
      onDelete={onDelete}
      canMove={canMove}
      selectable={selectable}
      selected={selectedIds.has(book.id)}
      onToggleSelect={onToggleSelect}
      libraryName={libraryNames?.[book.libraryId]}
    />
  );

  return (
    <div
      className={`shelves shelves--${viewMode}`}
      data-view={viewMode}
      data-density={density}
      ref={containerRef}
      style={
        viewMode === 'grid'
          ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }
          : undefined
      }
    >
      {viewMode === 'shelf'
        ? rows.map((row, rowIndex) => (
            <section
              className="shelf"
              key={row[0]?.id ?? rowIndex}
              aria-label={t("Kitap rafı")}
            >
              <div
                className="shelf__books"
                style={{
                  gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                }}
              >
                {row.map((book, index) =>
                  renderBook(book, rowIndex * columns + index),
                )}
              </div>
              <div className="shelf__plank" aria-hidden="true" />
            </section>
          ))
        : books.map((book, index) => renderBook(book, index))}
    </div>
  );
}
