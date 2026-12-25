import { normalizeExternalUrl } from '../../shared/pdfLinks';
import { t } from './i18n';
import { isHttpLocalRuntime, isTauriRuntime } from './runtime';

export { normalizeExternalUrl } from '../../shared/pdfLinks';

/** Open a PDF link in the system browser (or a new tab in browser mode). */
export async function openExternalUrl(raw: string): Promise<void> {
  const url = normalizeExternalUrl(
    raw,
    typeof window !== 'undefined' ? window.location.href : undefined,
  );
  if (!url) throw new Error(t("Bağlantı açılamadı."));

  if (isTauriRuntime()) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
    return;
  }

  if (isHttpLocalRuntime()) {
    const response = await fetch('/open-external', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    if (!response.ok) throw new Error(t("Bağlantı açılamadı."));
    return;
  }

  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (!opened) throw new Error(t("Bağlantı açılamadı."));
}
