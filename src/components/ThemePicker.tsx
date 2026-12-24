import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import { Check, Palette } from 'lucide-react';
import { useAppTheme } from '../hooks/useTheme';
import {
  LANGUAGE_OPTIONS,
  getLanguage,
  setLanguage,
  t,
} from '../lib/i18n';

interface ThemePickerProps {
  variant: 'library' | 'reader' | 'writer';
}

export function ThemePicker({ variant }: ThemePickerProps) {
  const {
    theme,
    themes,
    setThemeId,
    motionEnabled,
    setMotionEnabled,
    prefersReducedMotion,
  } = useAppTheme();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) setOpen(false);
  };

  const triggerClassName =
    variant === 'library'
      ? 'btn btn--soft theme-trigger theme-trigger--library'
      : `theme-trigger theme-trigger--${variant}`;

  return (
    <>
      <button
        type="button"
        className={triggerClassName}
        aria-label={t("Temayı değiştir")}
        aria-haspopup="dialog"
        title={t("Tema: {0}", [theme.name])}
        onClick={() => setOpen(true)}
      >
        <Palette size={16} aria-hidden="true" />
        {variant === 'library' && (
          <span className="btn-label btn-label--long">{t("Tema")}</span>
        )}
      </button>

      <dialog
        ref={dialogRef}
        className="modal theme-dialog-modal"
        aria-labelledby={titleId}
        onCancel={(event) => {
          event.preventDefault();
          setOpen(false);
        }}
        onClick={handleBackdropClick}
      >
        <div className="modal__card theme-dialog">
          <h2 id={titleId}>{t("Tema")}</h2>
          <p className="theme-dialog__lead">
            {t("Kitaplığının havasını seç. Renkler ve arka plan tüm uygulamada birlikte değişir; seçimin bu tarayıcıda hatırlanır.")}
          </p>

          <div
            className="theme-options"
            role="radiogroup"
            aria-label={t("Tema seçenekleri")}
          >
            {themes.map((option) => {
              const active = option.id === theme.id;
              const previewKind =
                option.scenery ?? option.effect?.type ?? 'plain';
              const previewStyle = {
                '--preview-bg': option.tokens['--bg'],
                '--preview-bg-start': option.tokens['--background-start'],
                '--preview-bg-end': option.tokens['--background-end'],
                '--preview-paper': option.tokens['--paper'],
                '--preview-ink': option.tokens['--ink'],
                '--preview-accent': option.tokens['--forest'],
                '--preview-gold': option.tokens['--gold'],
              } as unknown as CSSProperties;

              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`theme-option ${active ? 'is-active' : ''}`}
                  onClick={() => setThemeId(option.id)}
                >
                  <span
                    className={`theme-option__preview theme-option__preview--${previewKind}`}
                    style={previewStyle}
                    aria-hidden="true"
                  >
                    <span className="theme-option__preview-page" />
                    <span className="theme-option__preview-accent" />
                  </span>
                  <span className="theme-option__text">
                    <strong>{option.name}</strong>
                    <small>{option.tagline}</small>
                  </span>
                  <span className="theme-option__check" aria-hidden="true">
                    {active && <Check size={16} />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="theme-motion">
            {theme.effect ? (
              <>
                <div className="theme-motion__copy">
                  <strong>{theme.effect.label}</strong>
                  <small>{theme.effect.description}</small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={motionEnabled}
                  aria-label={t("{0} animasyonunu aç veya kapat", [theme.effect.label])}
                  className={`theme-motion__switch ${motionEnabled ? 'is-on' : ''}`}
                  disabled={prefersReducedMotion}
                  onClick={() => setMotionEnabled(!motionEnabled)}
                >
                  <span aria-hidden="true" />
                </button>
              </>
            ) : (
              <p className="theme-dialog__note">{t("Bu temada hareketli arka plan yok.")}</p>
            )}
          </div>

          {theme.effect && prefersReducedMotion && (
            <p className="theme-dialog__note">
              {t("Sistem ayarlarında hareket azaltma açık olduğu için buradaki arka plan animasyonu kapalı kalır.")}
            </p>
          )}

          <div className="theme-language">
            <div className="theme-language__head">
              <span className="theme-language__label">{t('Dil')}</span>
              <span className="theme-language__hint">
                {t('Arayüz dili bu tarayıcıda hatırlanır.')}
              </span>
            </div>
            <div
              className="theme-language__options"
              role="radiogroup"
              aria-label={t('Dil seçenekleri')}
            >
              {LANGUAGE_OPTIONS.map((option) => {
                const active = option.value === getLanguage();
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`theme-language__option ${
                      active ? 'is-active' : ''
                    }`}
                    onClick={() => {
                      if (!active) setLanguage(option.value);
                    }}
                  >
                    <span>{option.label}</span>
                    {active && <Check size={15} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="modal__actions">
            <button type="button" className="btn btn--primary" onClick={() => setOpen(false)}>
              {t('Tamam')}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
