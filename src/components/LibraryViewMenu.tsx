import { useCallback, useRef, useState } from 'react';
import { ChevronDown, LayoutGrid, LibraryBig, List } from 'lucide-react';
import type { LibraryDensity, LibraryViewMode } from '../lib/libraryView';
import { useDismiss } from '../hooks/useDismiss';
import { t } from '../lib/i18n';

const VIEW_OPTIONS = [
  { id: 'shelf', label: 'Raf', Icon: LibraryBig },
  { id: 'grid', label: 'Izgara', Icon: LayoutGrid },
  { id: 'list', label: 'Liste', Icon: List },
] as const satisfies readonly {
  id: LibraryViewMode;
  label: string;
  Icon: typeof LibraryBig;
}[];

const DENSITY_OPTIONS = [
  { id: 'compact', label: 'Sık' },
  { id: 'normal', label: 'Normal' },
  { id: 'comfortable', label: 'Ferah' },
] as const satisfies readonly { id: LibraryDensity; label: string }[];

interface LibraryViewMenuProps {
  viewMode: LibraryViewMode;
  density: LibraryDensity;
  onChangeViewMode: (mode: LibraryViewMode) => void;
  onChangeDensity: (density: LibraryDensity) => void;
}

export function LibraryViewMenu({
  viewMode,
  density,
  onChangeViewMode,
  onChangeDensity,
}: LibraryViewMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(rootRef, open, close);

  const current =
    VIEW_OPTIONS.find((option) => option.id === viewMode) ?? VIEW_OPTIONS[0];
  const CurrentIcon = current.Icon;

  return (
    <div className="library-view-menu-wrap" ref={rootRef}>
      <button
        type="button"
        className={`library-view-trigger ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((currentOpen) => !currentOpen)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t("Kitaplık görünümü")}
        title={t("Kitaplık görünümü")}
      >
        <CurrentIcon size={15} aria-hidden="true" />
        <span>{t(current.label)}</span>
        <ChevronDown
          size={13}
          className="library-view-trigger__caret"
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          className="library-view-menu"
          role="dialog"
          aria-label={t("Kitaplık görünümü")}
        >
          <div className="library-view-menu__section">
            <span className="library-view-menu__label">{t("Görünüm türü")}</span>
            <div
              className="library-view-modes"
              role="radiogroup"
              aria-label={t("Görünüm seçenekleri")}
            >
              {VIEW_OPTIONS.map((option) => {
                const active = option.id === viewMode;
                const Icon = option.Icon;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`library-view-mode ${active ? 'is-active' : ''}`}
                    onClick={() => onChangeViewMode(option.id)}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span>{t(option.label)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="library-view-menu__section">
            <span className="library-view-menu__label">{t("Kitap boyutu")}</span>
            <div
              className="library-density-options"
              role="radiogroup"
              aria-label={t("Kitap boyutu seçenekleri")}
            >
              {DENSITY_OPTIONS.map((option) => {
                const active = option.id === density;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`library-density-option ${
                      active ? 'is-active' : ''
                    }`}
                    onClick={() => onChangeDensity(option.id)}
                  >
                    {t(option.label)}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="library-view-menu__hint">
            {t("Seçimler bu tarayıcıda hatırlanır.")}
          </p>
        </div>
      )}
    </div>
  );
}
