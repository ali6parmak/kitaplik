import { Component, type ErrorInfo, type ReactNode } from 'react';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { BrandMark } from './Brand';
import { t } from '../lib/i18n';


interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches render and lazy-chunk failures so a broken route never leaves a
 * blank page. The boundary is keyed by pathname and resets on navigation.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[kitaplik] Arayüz hatası:', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;

    return (
      <div className="error-boundary" role="alert">
        <div className="error-boundary__card">
          <BrandMark size={38} />
          <span className="error-boundary__icon" aria-hidden="true">
            <CircleAlert size={24} />
          </span>
          <h1>{t("Bu sayfa açılamadı")}</h1>
          <p>
            {t("Beklenmeyen bir sorun oluştu. Kitapların ve yazdıkların güvende; sayfayı yenileyerek tekrar deneyebilirsin.")}
          </p>
          <div className="error-boundary__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => window.location.reload()}
            >
              <RefreshCw size={16} aria-hidden="true" />
              {t("Sayfayı yenile")}
            </button>
            <a className="btn btn--soft" href="/">
              {t("Kitaplığa dön")}
            </a>
          </div>
        </div>
      </div>
    );
  }
}
