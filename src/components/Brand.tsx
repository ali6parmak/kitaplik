import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../lib/i18n';


export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span className="brand-mark" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 32 32" fill="none">
        <path
          d="M6 8.6c3.5-.9 6.8-.3 10 1.8 3.2-2.1 6.5-2.7 10-1.8v14.4c-3.5-.9-6.8-.3-10 1.8-3.2-2.1-6.5-2.7-10-1.8V8.6Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M16 10.4v14.4" stroke="var(--gold-soft)" strokeWidth="1.7" />
        <circle cx="23.4" cy="7.7" r="1.5" fill="var(--gold-soft)" />
      </svg>
    </span>
  );
}

interface BrandProps {
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  subtitle?: string;
  to?: string;
}

export function Brand({ onClick, subtitle, to = '/' }: BrandProps) {
  return (
    <Link to={to} className="brand" onClick={onClick} aria-label={t("Kitaplık ana sayfa")}>
      <BrandMark />
      <span className="brand__text">
        <span className="brand__name">Kitaplık</span>
        {subtitle && <span className="brand__sub">{subtitle}</span>}
      </span>
    </Link>
  );
}
