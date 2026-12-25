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
  const isWindows =
    typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent);
  await new Promise<void>((resolve, reject) => {
    const window = new WebviewWindow(label, {
      url,
      title: title.trim() ? `${title.trim()} — PDF` : 'Kitaplık — PDF',
      width: 920,
      height: 1100,
      center: true,
      focus: true,
      // The main window starts WebView2 with custom browser arguments,
      // including --disable-lcd-text. WebView2 requires a different data
      // directory for webviews with different arguments. The print window
      // does not share browser storage with the reader, so give it a
      // dedicated profile on Windows.
      ...(isWindows ? { dataDirectory: 'print-webview' } : {}),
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
