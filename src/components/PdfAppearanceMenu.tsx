import { useCallback, useRef, useState, type CSSProperties } from 'react';
import {
  Check,
  ChevronDown,
  Coffee,
  FileText,
  Moon,
  Palette,
  Paintbrush,
} from 'lucide-react';
import {
  PDF_APPEARANCE_STRENGTH_OPTIONS,
  resolvePdfAppearancePalette,
  type PdfAppearanceMode,
} from '../../shared/pdfAppearance';
import { useAppTheme } from '../hooks/useTheme';
import { useDismiss } from '../hooks/useDismiss';

const MODE_OPTIONS = [
  {
    mode: 'original',
    label: 'Belge',
    description: 'Sayfayı olduğu gibi göster',
    Icon: FileText,
  },
  {
    mode: 'theme',
    label: 'Temaya uyumlu',
    description: 'Kâğıt ve yazı seçili temaya uyar',
    Icon: Palette,
  },
  {
    mode: 'sepia',
    label: 'Sepya',
    description: 'Sıcak, eski kâğıt tonu',
    Icon: Coffee,
  },
  {
    mode: 'night',
    label: 'Gece',
    description: 'Koyu zemin, açık yazı',
    Icon: Moon,
  },
] as const;

interface PdfAppearanceMenuProps {
  mode: PdfAppearanceMode;
  strength: number;
  onChangeMode: (mode: PdfAppearanceMode) => void;
  onChangeStrength: (strength: number) => void;
  onOpen?: () => void;
}

export function PdfAppearanceMenu({
  mode,
  strength,
  onChangeMode,
  onChangeStrength,
  onOpen,
}: PdfAppearanceMenuProps) {
  const { theme } = useAppTheme();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(rootRef, open, close);

  const current = MODE_OPTIONS.find((option) => option.mode === mode) ?? MODE_OPTIONS[0];
  const themeColors = {
    paper: theme.tokens['--paper'],
    ink: theme.tokens['--ink'],
  };
  const activeStrength =
    PDF_APPEARANCE_STRENGTH_OPTIONS.reduce((closest, option) =>
      Math.abs(option.value - strength) < Math.abs(closest.value - strength)
        ? option
        : closest,
    ).value;

  const toggle = () => {
    setOpen((currentOpen) => {
      if (!currentOpen) onOpen?.();
      return !currentOpen;
    });
  };

  return (
    <div className="reader-dropdown pdf-appearance" ref={rootRef}>
      <button
        type="button"
        className={`reader-notes-btn reader-mode-toggle pdf-appearance-toggle ${
          open ? 'is-open' : ''
        }`}
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Belge görünümü: ${current.label}`}
        title="Belge görünümü"
      >
        <Paintbrush size={15} aria-hidden="true" />
        <span className="reader-mode-toggle__label">Görünüm</span>
        <ChevronDown
          size={13}
          className="reader-mode-toggle__caret"
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          className="reader-dropdown__menu pdf-appearance-menu"
          role="dialog"
          aria-label="Belge görünümü"
        >
          <div className="pdf-appearance-menu__head">
            <strong>Belge görünümü</strong>
            <small>PDF sayfasının görünümü; dosya değişmez.</small>
          </div>

          <div
            className="pdf-appearance-options"
            role="radiogroup"
            aria-label="Belge görünümü seçenekleri"
          >
            {MODE_OPTIONS.map(({ mode: optionMode, label, description, Icon }) => {
              const active = mode === optionMode;
              const palette = resolvePdfAppearancePalette(optionMode, themeColors);
              const shownDescription =
                optionMode === 'theme'
                  ? `${theme.name} temasının kâğıt ve yazı renkleri`
                  : description;
              return (
                <button
                  key={optionMode}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`reader-dropdown__item pdf-appearance-option ${
                    active ? 'is-active' : ''
                  }`}
                  onClick={() => onChangeMode(optionMode)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span className="reader-dropdown__text">
                    <strong>{label}</strong>
                    <small>{shownDescription}</small>
                  </span>
                  <span
                    className="pdf-appearance-swatch"
                    style={
                      {
                        '--swatch-paper': palette.paper,
                        '--swatch-ink': palette.ink,
                      } as CSSProperties
                    }
                    aria-hidden="true"
                  >
                    Aa
                  </span>
                  {active && (
                    <Check
                      size={14}
                      className="pdf-appearance-option__check"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {mode !== 'original' && (
            <div className="pdf-appearance-menu__footer">
              <span className="pdf-appearance-strength__label">Tema yoğunluğu</span>
              <div
                className="pdf-appearance-strengths"
                role="radiogroup"
                aria-label="Tema yoğunluğu"
              >
                {PDF_APPEARANCE_STRENGTH_OPTIONS.map((option) => {
                  const active = Math.abs(option.value - activeStrength) < 0.01;
                  return (
                    <button
                      key={option.label}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`pdf-appearance-strength__option ${
                        active ? 'is-active' : ''
                      }`}
                      onClick={() => onChangeStrength(option.value)}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              <p className="pdf-appearance-menu__hint">
                Renkli görseller korunur; kâğıt ve yazı seçilen tona uyar.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
