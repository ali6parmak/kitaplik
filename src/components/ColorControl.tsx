import { useCallback, useRef, useState, type CSSProperties } from 'react';
import { ChevronDown, Highlighter, RotateCcw } from 'lucide-react';
import { useDismiss } from '../hooks/useDismiss';
import { t } from '../lib/i18n';


const TEXT_COLORS = [
  '#2b2118',
  '#5c4a3a',
  '#8c2f39',
  '#b4532a',
  '#2f5d50',
  '#2f4b7c',
  '#6b3f8a',
  '#b7791f',
  '#6b7280',
  '#111827',
];

const HIGHLIGHT_COLORS = [
  '#fdf0a6',
  '#ffd6a5',
  '#ffc9c9',
  '#d8f3dc',
  '#c5e4f7',
  '#e5d4ff',
  '#ffd6e8',
  '#e2e8f0',
];

const DEFAULTS = { text: '#2b2118', highlight: '#fdf0a6' } as const;

interface ColorControlProps {
  kind: 'text' | 'highlight';
  value: string | null;
  onSelect: (color: string) => void;
  onReset: () => void;
}

function toHexColor(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim().toLowerCase();

  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }

  // The browser serialises inline colors as rgb()/rgba(); bring them back to
  // hex so swatches and the native color input can match them.
  const rgb = trimmed.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)/,
  );
  if (rgb) {
    const channel = (raw: string) =>
      Math.max(0, Math.min(255, Math.round(Number(raw))))
        .toString(16)
        .padStart(2, '0');
    return `#${channel(rgb[1])}${channel(rgb[2])}${channel(rgb[3])}`;
  }

  return null;
}

export function ColorControl({ kind, value, onSelect, onReset }: ColorControlProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(rootRef, open, close);

  const palette = kind === 'text' ? TEXT_COLORS : HIGHLIGHT_COLORS;
  const fallback = DEFAULTS[kind];
  const activeColor = value || fallback;
  const activeHex = toHexColor(value);
  const label = kind === 'text' ? t("Yazı rengi") : t("Vurgu rengi");

  return (
    <div className={`color-control color-control--${kind}`} ref={rootRef}>
      <button
        type="button"
        className={`tool-btn color-trigger ${open ? 'is-open' : ''}`}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((current) => !current)}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
      >
        {kind === 'text' ? (
          <span className="color-trigger__text" style={{ borderBottomColor: activeColor }}>
            A
          </span>
        ) : (
          <span className="color-trigger__highlight">
            <Highlighter
              size={15}
              aria-hidden="true"
              style={{ color: activeHex === '#fdf0a6' ? '#b7791f' : activeColor }}
            />
          </span>
        )}
        <ChevronDown size={11} aria-hidden="true" />
      </button>

      {open && (
        <div className="color-popover" role="dialog" aria-label={t("{0} seç", [label])}>
          <div className="color-swatches">
            {palette.map((color) => (
              <button
                key={color}
                type="button"
                className={`color-swatch ${
                  activeHex === color ? 'is-selected' : ''
                }`}
                style={{ '--swatch': color } as CSSProperties}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onSelect(color);
                  close();
                }}
                aria-label={t("Renk {0}", [color])}
                title={color}
              >
                <span style={{ background: color }} />
              </button>
            ))}
          </div>

          <label className="color-popover__custom">
            <span>{t("Özel renk")}</span>
            <input
              type="color"
              value={activeHex ?? fallback}
              onChange={(event) => onSelect(event.target.value)}
              aria-label={t("Özel renk seç")}
            />
          </label>

          <button
            type="button"
            className="color-popover__reset"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onReset();
              close();
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            {kind === 'text' ? t("Varsayılan renge dön") : t("Vurguyu kaldır")}
          </button>
        </div>
      )}
    </div>
  );
}
