import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BookMeta } from '../../shared/types';
import { BookItem } from './BookItem';

interface ShelfProps {
  books: BookMeta[];
  onOpen: (book: BookMeta) => void;
  onEdit: (book: BookMeta) => void;
  onMove: (book: BookMeta) => void;
  onDelete: (book: BookMeta) => void;
  canMove: boolean;
}

function columnsForWidth(width: number): number {
  if (width >= 1140) return 6;
  if (width >= 920) return 5;
  if (width >= 710) return 4;
  if (width >= 500) return 3;
  return 2;
}

function chunk<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    rows.push(items.slice(index, index + size));
  }
  return rows;
}

export function Shelf({ books, onOpen, onEdit, onMove, onDelete, canMove }: ShelfProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(4);

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const update = () => setColumns(columnsForWidth(element.clientWidth));
    update();

    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const rows = useMemo(() => chunk(books, columns), [books, columns]);

  return (
    <div className="shelves" ref={containerRef}>
      {rows.map((row, rowIndex) => (
        <section className="shelf" key={row[0]?.id ?? rowIndex} aria-label="Kitap rafı">
          <div
            className="shelf__books"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {row.map((book, index) => (
              <BookItem
                key={book.id}
                book={book}
                index={rowIndex * columns + index}
                onOpen={onOpen}
                onEdit={onEdit}
                onMove={onMove}
                onDelete={onDelete}
                canMove={canMove}
              />
            ))}
          </div>
          <div className="shelf__plank" aria-hidden="true" />
        </section>
      ))}
    </div>
  );
}
