import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { DownloadCloud, LoaderCircle, RefreshCw, X } from 'lucide-react';
import { t } from '../lib/i18n';
import { isHttpLocalRuntime } from '../lib/runtime';
import {
  fetchLocalUpdateStatus,
  prepareTauriUpdate,
  shouldUseTauriUpdater,
  type PreparedTauriUpdate,
} from '../lib/updateService';

export function UpdateBanner() {
  const location = useLocation();
  const hidden = location.pathname.startsWith('/print/');
  const [linuxStatus, setLinuxStatus] =
    useState<Awaited<ReturnType<typeof fetchLocalUpdateStatus>>>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [downloadingVersion, setDownloadingVersion] = useState<string | null>(
    null,
  );
  const [preparedTauri, setPreparedTauri] =
    useState<PreparedTauriUpdate | null>(null);
  const [restarting, setRestarting] = useState(false);

  useEffect(() => {
    if (hidden) return;
    if (isHttpLocalRuntime()) {
      let cancelled = false;
      const refresh = async () => {
        const status = await fetchLocalUpdateStatus();
        if (!cancelled) setLinuxStatus(status);
      };
      void refresh();
      const timer = window.setInterval(() => void refresh(), 15000);
      return () => {
        cancelled = true;
        window.clearInterval(timer);
      };
    }
    if (!shouldUseTauriUpdater()) return;
    let cancelled = false;
    let retryTimer: number | undefined;
    const checkForUpdate = async () => {
      try {
        const prepared = await prepareTauriUpdate((version) => {
          if (!cancelled) setDownloadingVersion(version);
        });
        if (cancelled) return;
        setDownloadingVersion(null);
        if (prepared) {
          setPreparedTauri(prepared);
          return;
        }
      } catch (error) {
        if (!cancelled) setDownloadingVersion(null);
        console.warn('Güncelleme denetlenemedi:', error);
      }
      if (!cancelled) {
        retryTimer = window.setTimeout(() => void checkForUpdate(), 6 * 60 * 60 * 1000);
      }
    };
    void checkForUpdate();
    return () => {
      cancelled = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [hidden]);

  if (hidden) return null;

  if (preparedTauri) {
    return (
      <div className="update-banner" role="status" aria-live="polite">
        <span className="update-banner__icon" aria-hidden="true">
          <DownloadCloud size={18} />
        </span>
        <span className="update-banner__text">
          <strong>
            {t('Yeni sürüm indirildi: v{0}', [preparedTauri.version])}
          </strong>
          <span>{t('Güncellemeyi uygulamak için yeniden başlat.')}</span>
        </span>
        <button
          type="button"
          className="update-banner__action"
          disabled={restarting}
          onClick={() => {
            setRestarting(true);
            void preparedTauri.installAndRestart().catch((error) => {
              console.warn('Güncelleme kurulamadı:', error);
              setRestarting(false);
            });
          }}
        >
          {restarting ? (
            <LoaderCircle size={15} className="spin" aria-hidden="true" />
          ) : (
            <RefreshCw size={15} aria-hidden="true" />
          )}
          {t('Yeniden başlat')}
        </button>
      </div>
    );
  }

  if (downloadingVersion) {
    return (
      <div className="update-banner" role="status" aria-live="polite">
        <span className="update-banner__icon" aria-hidden="true">
          <LoaderCircle size={18} className="spin" />
        </span>
        <span className="update-banner__text">
          <strong>
            {t('Güncelleme indiriliyor: v{0}', [downloadingVersion])}
          </strong>
        </span>
      </div>
    );
  }

  if (
    linuxStatus?.ready &&
    linuxStatus.latestVersion &&
    dismissedVersion !== linuxStatus.latestVersion
  ) {
    return (
      <div className="update-banner" role="status" aria-live="polite">
        <span className="update-banner__icon" aria-hidden="true">
          <DownloadCloud size={18} />
        </span>
        <span className="update-banner__text">
          <strong>
            {t('Yeni sürüm indirildi: v{0}', [linuxStatus.latestVersion])}
          </strong>
          <span>
            {t('Güncellemeyi uygulamak için uygulamayı kapatıp yeniden aç.')}
          </span>
        </span>
        <button
          type="button"
          className="update-banner__close"
          aria-label={t('Kapat')}
          title={t('Kapat')}
          onClick={() => setDismissedVersion(linuxStatus.latestVersion)}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return null;
}
