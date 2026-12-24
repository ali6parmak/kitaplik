import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  BookMarked,
  Download,
  Ellipsis,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { DEFAULT_LIBRARY_ID, type Library } from '../../shared/types';
import { useDismiss } from '../hooks/useDismiss';
import { t } from '../lib/i18n';
import { displayLibraryName } from '../lib/libraryRoutes';


interface LibraryNavProps {
  libraries: Library[];
  activeLibraryId: string;
  counts: Record<string, number>;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onRename: (library: Library) => void;
  onDelete: (library: Library) => void;
  backupBusy?: boolean;
  onExportBackup: () => void;
  onImportBackup: () => void;
}

export function LibraryNav({
  libraries,
  activeLibraryId,
  counts,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  backupBusy = false,
  onExportBackup,
  onImportBackup,
}: LibraryNavProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [backupMenuOpen, setBackupMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const backupMenuRef = useRef<HTMLDivElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  useDismiss(menuRef, menuOpen, closeMenu);
  const closeBackupMenu = useCallback(() => setBackupMenuOpen(false), []);
  useDismiss(backupMenuRef, backupMenuOpen, closeBackupMenu);

  useEffect(() => {
    setMenuOpen(false);
    setBackupMenuOpen(false);
  }, [activeLibraryId]);

  const activeLibrary = libraries.find((library) => library.id === activeLibraryId);

  return (
    <section className="library-nav" aria-label={t("Kütüphaneler")}>
      <div className="library-nav__head">
        <span className="library-nav__label">{t("Kütüphaneler")}</span>
        <div className="library-nav__actions">
          <div className="library-nav__backup" ref={backupMenuRef}>
            <button
              type="button"
              className="library-new-btn library-backup-btn"
              onClick={() => setBackupMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={backupMenuOpen}
              disabled={backupBusy}
              title={t("Kütüphaneyi yedekle veya geri yükle")}
            >
              {backupBusy ? (
                <LoaderCircle size={15} className="spin" aria-hidden="true" />
              ) : (
                <Archive size={15} aria-hidden="true" />
              )}
              {backupBusy ? t("Yedek…") : t("Yedek")}
            </button>
            {backupMenuOpen && (
              <div
                className="book-menu library-backup-menu"
                role="menu"
                aria-label={t("Yedekleme seçenekleri")}
              >
                <button
                  type="button"
                  role="menuitem"
                  className="book-menu__item"
                  onClick={() => {
                    closeBackupMenu();
                    onExportBackup();
                  }}
                >
                  <Download size={15} aria-hidden="true" />
                  {t("Yedek indir (.zip)")}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="book-menu__item"
                  onClick={() => {
                    closeBackupMenu();
                    onImportBackup();
                  }}
                >
                  <Upload size={15} aria-hidden="true" />
                  {t("Yedekten geri yükle…")}
                </button>
              </div>
            )}
          </div>
          <button type="button" className="library-new-btn" onClick={onCreate}>
            <Plus size={15} aria-hidden="true" />
            {t("Yeni kütüphane")}
          </button>
        </div>
      </div>

      <div className="library-tabs" role="tablist" aria-label={t("Kütüphane seç")}>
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
                <span className="library-chip__name">{displayLibraryName(library.name)}</span>
                <span className="library-chip__count" aria-label={t("{0} kitap", [counts[library.id] ?? 0])}>
                  {counts[library.id] ?? 0}
                </span>
              </button>

              {active && (
                <div className="library-chip__menu" ref={menuRef}>
                  <button
                    type="button"
                    className="library-chip__menu-btn"
                    aria-label={t("{0} kütüphanesi seçenekleri", [displayLibraryName(library.name)])}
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
                      aria-label={t("{0} seçenekleri", [displayLibraryName(library.name)])}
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
                        {t("Adını değiştir")}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="book-menu__item book-menu__item--danger"
                        disabled={library.id === DEFAULT_LIBRARY_ID || (counts[library.id] ?? 0) > 0}
                        title={
                          library.id === DEFAULT_LIBRARY_ID
                            ? t("Bu varsayılan kütüphane silinemez.")
                            : (counts[library.id] ?? 0) > 0
                              ? t("Önce bu kütüphanedeki kitapları başka bir kütüphaneye taşı.")
                              : undefined
                        }
                        onClick={() => {
                          closeMenu();
                          onDelete(library);
                        }}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        {t("Kütüphaneyi sil")}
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
