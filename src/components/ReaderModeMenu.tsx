import { useCallback, useRef, useState } from 'react';
import { BookOpen, Check, ChevronDown, File, Rows3 } from 'lucide-react';
import type { PdfViewMode } from '../lib/readerPrefs';
import { useDismiss } from '../hooks/useDismiss';
import { t } from '../lib/i18n';


const VIEW_OPTIONS = [
  {
    mode: 'single',
    label: t("Tek sayfa"),
    short: t("Tek"),
    description: t("Sayfaları tek tek oku"),
    Icon: File,
  },
  {
    mode: 'continuous',
    label: t("Kesintisiz kaydırma"),
    short: t("Kaydır"),
    description: t("Tüm sayfaları kaydırarak oku"),
    Icon: Rows3,
  },
  {
    mode: 'spread',
    label: t("Çift sayfa"),
    short: t("Çift"),
    description: t("İki sayfayı yan yana gör"),
    Icon: BookOpen,
  },
] as const;

interface ReaderModeMenuProps {
  value: PdfViewMode;
  onChange: (mode: PdfViewMode) => void;
}

export function ReaderModeMenu({ value, onChange }: ReaderModeMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(rootRef, open, close);

  const current = VIEW_OPTIONS.find((option) => option.mode === value) ?? VIEW_OPTIONS[0];
  const CurrentIcon = current.Icon;

  return (
    <div className="reader-dropdown" ref={rootRef}>
      <button
        type="button"
        className={`reader-notes-btn reader-mode-toggle ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((currentOpen) => !currentOpen)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("Görüntüleme biçimi: {0}", [current.label])}
        title={t("Görüntüleme biçimi")}
      >
        <CurrentIcon size={15} aria-hidden="true" />
        <span className="reader-mode-toggle__label">{current.short}</span>
        <ChevronDown size={13} className="reader-mode-toggle__caret" aria-hidden="true" />
      </button>

      {open && (
        <div className="reader-dropdown__menu" role="menu" aria-label={t("Görüntüleme biçimi")}>
          {VIEW_OPTIONS.map(({ mode, label, description, Icon }) => {
            const active = value === mode;
            return (
              <button
                key={mode}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`reader-dropdown__item ${active ? 'is-active' : ''}`}
                onClick={() => {
                  onChange(mode);
                  setOpen(false);
                }}
              >
                <Icon size={16} aria-hidden="true" />
                <span className="reader-dropdown__text">
                  <strong>{label}</strong>
                  <small>{description}</small>
                </span>
                {active && <Check size={15} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
