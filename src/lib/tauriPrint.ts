import { t } from './i18n';
import { isTauriRuntime } from './runtime';

export async function printWrittenBook(
  bookId: string,
  title: string,
): Promise<void> {
  const url = `/#/print/${encodeURIComponent(bookId)}?print=1`;
  if (!isTauriRuntime()) {
    const opened = window.open(
      url,
      'kitaplik-print',
      'popup=yes,width=920,height=1100',
    );
    if (!opened) throw new Error(t("Yazdırma penceresi açılamadı."));
    return;
  }
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');
  const label = `print-${Date.now()}`;
  await new Promise<void>((resolve, reject) => {
    const window = new WebviewWindow(label, {
      url,
      title: title.trim() ? `${title.trim()} — PDF` : 'Kitaplık — PDF',
      width: 920,
      height: 1100,
      center: true,
      focus: true,
    });
    window.once('tauri://created', () => resolve());
    window.once('tauri://error', (event) => {
      reject(
        new Error(
          typeof event.payload === 'string' && event.payload
            ? event.payload
            : 'Yazdırma penceresi açılamadı.',
        ),
      );
    });
  });
}
