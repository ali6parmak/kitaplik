import { useCallback, useRef, useState, type CSSProperties } from 'react';
import {
  Check,
  ChevronDown,
  Coffee,
  FileText,
  Moon,
  Palette,
  Paintbrush,
  RotateCcw,
} from 'lucide-react';
import {
  DEFAULT_READER_TYPOGRAPHY,
  READER_APPEARANCE_STRENGTH_OPTIONS,
  READER_FONT_FAMILY_OPTIONS,
  READER_FONT_SIZE_OPTIONS,
  READER_LINE_HEIGHT_OPTIONS,
  READER_MEASURE_OPTIONS,
  resolveReaderAppearancePalette,
  type ReaderAppearanceMode,
  type ReaderFontFamily,
  type ReaderFontSize,
  type ReaderLineHeight,
  type ReaderMeasure,
  type ReaderTypographySettings,
} from '../../shared/readerAppearance';
import { useAppTheme } from '../hooks/useTheme';
import { useDismiss } from '../hooks/useDismiss';
import { t } from '../lib/i18n';


const MODE_OPTIONS = [
  {
    mode: 'original',
    label: t("Belge"),
    description: t("Sayfayı olduğu gibi göster"),
    Icon: FileText,
  },
  {
    mode: 'theme',
    label: t("Temaya uyumlu"),
    description: t("Kâğıt ve yazı seçili temaya uyar"),
    Icon: Palette,
  },
  {
    mode: 'sepia',
    label: t("Sepya"),
    description: t("Sıcak, eski kâğıt tonu"),
    Icon: Coffee,
  },
  {
    mode: 'night',
    label: t("Gece"),
    description: t("Koyu zemin, açık yazı"),
    Icon: Moon,
  },
] as const;

interface ChoiceGroupProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: ChoiceGroupProps<T>) {
  return (
    <div className="reader-appearance-section">
      <span className="reader-appearance-section__label">{label}</span>
      <div className="reader-appearance-choices" role="radiogroup" aria-label={label}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              className={`reader-appearance-choice ${active ? 'is-active' : ''}`}
              onClick={() => onChange(option.value)}
            >
              {t(option.label)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface ReaderAppearanceMenuProps {
  variant: 'pdf' | 'reflowable';
  mode: ReaderAppearanceMode;
  onChangeMode: (mode: ReaderAppearanceMode) => void;
  strength?: number;
  onChangeStrength?: (strength: number) => void;
  typography?: ReaderTypographySettings;
  onChangeTypography?: (typography: ReaderTypographySettings) => void;
  onOpen?: () => void;
}

export function ReaderAppearanceMenu({
  variant,
  mode,
  onChangeMode,
  strength = 1,
  onChangeStrength,
  typography,
  onChangeTypography,
  onOpen,
}: ReaderAppearanceMenuProps) {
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
    READER_APPEARANCE_STRENGTH_OPTIONS.reduce((closest, option) =>
      Math.abs(option.value - strength) < Math.abs(closest.value - strength)
        ? option
        : closest,
    ).value;
  const showStrength =
    variant === 'pdf' && mode !== 'original' && onChangeStrength !== undefined;
  const showTypography =
    variant === 'reflowable' && typography !== undefined && onChangeTypography !== undefined;
  const typographyIsDefault =
    !typography ||
    (typography.fontFamily === DEFAULT_READER_TYPOGRAPHY.fontFamily &&
      typography.fontSize === DEFAULT_READER_TYPOGRAPHY.fontSize &&
      typography.lineHeight === DEFAULT_READER_TYPOGRAPHY.lineHeight &&
      typography.measure === DEFAULT_READER_TYPOGRAPHY.measure &&
      typography.bionicReading === DEFAULT_READER_TYPOGRAPHY.bionicReading);

  const toggle = () => {
    setOpen((currentOpen) => {
      if (!currentOpen) onOpen?.();
      return !currentOpen;
    });
  };

  const updateTypography = (patch: Partial<ReaderTypographySettings>) => {
    if (!typography || !onChangeTypography) return;
    onChangeTypography({ ...typography, ...patch });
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
        aria-label={t("Belge görünümü: {0}", [current.label])}
        title={t("Belge görünümü")}
      >
        <Paintbrush size={15} aria-hidden="true" />
        <span className="reader-mode-toggle__label">{t("Görünüm")}</span>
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
          aria-label={t("Belge görünümü")}
        >
          <div className="pdf-appearance-menu__head">
            <strong>{t("Belge görünümü")}</strong>
            <small>
              {variant === 'pdf'
                ? t("PDF sayfasının görünümü; dosya değişmez.")
                : t("Okuma görünümü ve yazı ayarları; dosya değişmez.")}
            </small>
          </div>

          <div
            className="pdf-appearance-options"
            role="radiogroup"
            aria-label={t("Belge görünümü seçenekleri")}
          >
            {MODE_OPTIONS.map(({ mode: optionMode, label, description, Icon }) => {
              const active = mode === optionMode;
              const palette = resolveReaderAppearancePalette(optionMode, themeColors);
              const shownDescription =
                optionMode === 'theme'
                  ? t("{0} temasının kâğıt ve yazı renkleri", [theme.name])
                  : optionMode === 'original' && variant === 'reflowable'
                    ? t("Temadan bağımsız, sade beyaz sayfa")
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

          {showStrength && onChangeStrength && (
            <div className="pdf-appearance-menu__footer">
              <span className="pdf-appearance-strength__label">{t("Tema yoğunluğu")}</span>
              <div
                className="pdf-appearance-strengths"
                role="radiogroup"
                aria-label={t("Tema yoğunluğu")}
              >
                {READER_APPEARANCE_STRENGTH_OPTIONS.map((option) => {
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
                      {t(option.label)}
                    </button>
                  );
                })}
              </div>
              <p className="pdf-appearance-menu__hint">
                {t("Renkli görseller korunur; kâğıt ve yazı seçilen tona uyar.")}
              </p>
            </div>
          )}

          {showTypography && typography && onChangeTypography && (
            <div className="pdf-appearance-menu__footer reader-appearance-typography">
              <div className="reader-appearance-bionic">
                <div className="reader-appearance-bionic__copy">
                  <span className="reader-appearance-section__label">
                    {t("Bionic okuma")}
                  </span>
                  <span className="reader-appearance-bionic__hint">
                    {t("Kelimelerin ilk harflerini kalınlaştırarak satırı takip etmeyi kolaylaştırır.")}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={typography.bionicReading}
                  aria-label={t("Bionic okumayı aç veya kapat")}
                  className={`reader-appearance-switch ${
                    typography.bionicReading ? 'is-on' : ''
                  }`}
                  onClick={() =>
                    updateTypography({
                      bionicReading: !typography.bionicReading,
                    })
                  }
                >
                  <span aria-hidden="true" />
                </button>
              </div>
              <ChoiceGroup<ReaderFontFamily>
                label={t("Yazı tipi")}
                options={READER_FONT_FAMILY_OPTIONS}
                value={typography.fontFamily}
                onChange={(fontFamily) => updateTypography({ fontFamily })}
              />
              <ChoiceGroup<ReaderFontSize>
                label={t("Yazı boyutu")}
                options={READER_FONT_SIZE_OPTIONS}
                value={typography.fontSize}
                onChange={(fontSize) => updateTypography({ fontSize })}
              />
              <ChoiceGroup<ReaderLineHeight>
                label={t("Satır aralığı")}
                options={READER_LINE_HEIGHT_OPTIONS}
                value={typography.lineHeight}
                onChange={(lineHeight) => updateTypography({ lineHeight })}
              />
              <ChoiceGroup<ReaderMeasure>
                label={t("Sayfa genişliği")}
                options={READER_MEASURE_OPTIONS}
                value={typography.measure}
                onChange={(measure) => updateTypography({ measure })}
              />
              <button
                type="button"
                className="reader-appearance-reset"
                onClick={() =>
                  onChangeTypography({ ...DEFAULT_READER_TYPOGRAPHY })
                }
                disabled={typographyIsDefault}
              >
                <RotateCcw size={13} aria-hidden="true" />
                {t("Varsayılana dön")}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
