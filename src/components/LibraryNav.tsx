import { useCallback, useEffect, useRef, useState } from 'react';
import { BookMarked, Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react';
import { DEFAULT_LIBRARY_ID, type Library } from '../../shared/types';
import { useDismiss } from '../hooks/useDismiss';

interface LibraryNavProps {
  libraries: Library[];
  activeLibraryId: string;
  counts: Record<string, number>;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onRename: (library: Library) => void;
  onDelete: (library: Library) => void;
}

export function LibraryNav({
  libraries,
  activeLibraryId,
  counts,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: LibraryNavProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useDismiss(menuRef, menuOpen, closeMenu);

  useEffect(() => {
    setMenuOpen(false);
  }, [activeLibraryId]);

  const activeLibrary = libraries.find((library) => library.id === activeLibraryId);

  return (
    <section className="library-nav" aria-label="Kütüphaneler">
      <div className="library-nav__head">
        <span className="library-nav__label">Kütüphaneler</span>
        <button type="button" className="library-new-btn" onClick={onCreate}>
          <Plus size={15} aria-hidden="true" />
          Yeni kütüphane
        </button>
      </div>

      <div className="library-tabs" role="tablist" aria-label="Kütüphane seç">
        {libraries.map((library) => {
          const active = library.id === activeLibraryId;
          return (
            <div
              key={library.id}
              className={`library-chip ${active ? 'is-active' : ''}`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                className="library-chip__select"
                onClick={() => onSelect(library.id)}
              >
                <BookMarked size={15} aria-hidden="true" />
                <span className="library-chip__name">{library.name}</span>
                <span className="library-chip__count" aria-label={`${counts[library.id] ?? 0} kitap`}>
                  {counts[library.id] ?? 0}
                </span>
              </button>

              {active && (
                <div className="library-chip__menu" ref={menuRef}>
                  <button
                    type="button"
                    className="library-chip__menu-btn"
                    aria-label={`${library.name} kütüphanesi seçenekleri`}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((open) => !open)}
                  >
                    <Ellipsis size={16} />
                  </button>

                  {menuOpen && activeLibrary && (
                    <div
                      className="book-menu library-menu"
                      role="menu"
                      aria-label={`${library.name} seçenekleri`}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        className="book-menu__item"
                        onClick={() => {
                          closeMenu();
                          onRename(library);
                        }}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        Adını değiştir
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="book-menu__item book-menu__item--danger"
                        disabled={library.id === DEFAULT_LIBRARY_ID || (counts[library.id] ?? 0) > 0}
                        title={
                          library.id === DEFAULT_LIBRARY_ID
                            ? 'Bu varsayılan kütüphane silinemez.'
                            : (counts[library.id] ?? 0) > 0
                              ? 'Önce bu kütüphanedeki kitapları başka bir kütüphaneye taşı.'
                              : undefined
                        }
                        onClick={() => {
                          closeMenu();
                          onDelete(library);
                        }}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        Kütüphaneyi sil
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
