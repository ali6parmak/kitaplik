import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { RotateCcw } from 'lucide-react';
import { t } from '../lib/i18n';


interface SpacingControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue: number;
  unit?: string;
  onChange: (value: number) => void;
}

function roundToHundredths(value: number): number {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, roundToHundredths(value)));
}

function formatValue(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

function parseValue(text: string): number | null {
  const parsed = Number(text.trim().replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

export function SpacingControl({
  label,
  value,
  min,
  max,
  step = 0.01,
  defaultValue,
  unit,
  onChange,
}: SpacingControlProps) {
  const skipCommitRef = useRef(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(formatValue(value));
  const fill = max > min ? Math.round(((value - min) / (max - min)) * 100) : 0;

  useEffect(() => {
    if (!editing) setDraft(formatValue(value));
  }, [editing, value]);

  const applyValue = (next: number) => {
    if (next !== value) onChange(next);
  };

  const commitDraft = () => {
    const parsed = parseValue(draft);
    const next = parsed === null ? value : clamp(parsed, min, max);
    setEditing(false);
    setDraft(formatValue(next));
    applyValue(next);
  };

  return (
    <div className="spacing-control">
      <div className="spacing-control__head">
        <h2>{label}</h2>
        <div className="spacing-control__tools">
          <label className="spacing-control__field">
            <span className="sr-only">{label} {t("değeri")}</span>
            <input
              className="spacing-control__input"
              type="text"
              inputMode="decimal"
              value={draft}
              onChange={(event) => {
                const next = event.target.value;
                setDraft(next);
                const parsed = parseValue(next);
                if (parsed === null || parsed < min || parsed > max) return;
                const rounded = roundToHundredths(parsed);
                if (rounded >= min && rounded <= max) applyValue(rounded);
              }}
              onFocus={(event) => {
                setEditing(true);
                event.currentTarget.select();
              }}
              onBlur={() => {
                if (skipCommitRef.current) {
                  skipCommitRef.current = false;
                  setEditing(false);
                  return;
                }
                commitDraft();
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  skipCommitRef.current = true;
                  setDraft(formatValue(value));
                  setEditing(false);
                  event.currentTarget.blur();
                }
              }}
              aria-label={t("{0} değeri", [label])}
              autoComplete="off"
              spellCheck={false}
            />
            {unit && (
              <span className="spacing-control__unit" aria-hidden="true">
                {unit}
              </span>
            )}
          </label>
          <button
            type="button"
            className="spacing-control__reset"
            onClick={() => applyValue(defaultValue)}
            disabled={value === defaultValue}
            aria-label={t("{0} için varsayılan değere dön", [label])}
            title={t("Varsayılan: {0}{1}", [formatValue(defaultValue), unit ? ` ${unit}` : ''])}
          >
            <RotateCcw size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      <input
        className="spacing-slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => {
          const next = clamp(Number(event.target.value), min, max);
          applyValue(next);
        }}
        aria-label={t("{0} kaydırıcısı", [label])}
        aria-valuetext={formatValue(value)}
        style={{ '--fill': `${Math.min(100, Math.max(0, fill))}%` } as CSSProperties}
      />

      <div className="spacing-control__scale" aria-hidden="true">
        <span>{formatValue(min)}</span>
        <span>{formatValue(max)}</span>
      </div>
    </div>
  );
}
