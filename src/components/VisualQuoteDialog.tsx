import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Copy, Download, LoaderCircle, X } from 'lucide-react';
import { errorMessage } from '../lib/api';
import { useToast } from '../hooks/useToast';
import {
  FULL_CROP_RECT,
  captionHeightForCrop,
  clampCropRect,
  cropPixelRect,
  type CropRect,
} from '../lib/visualQuote';
import { fitWrappedText, type QuoteCardMeasure } from '../lib/quoteCard';
import { t } from '../lib/i18n';


interface VisualQuoteDialogProps {
  open: boolean;
  source: HTMLCanvasElement | null;
  bookTitle: string;
  bookAuthor?: string;
  onClose: () => void;
}

type Handle = 'nw' | 'ne' | 'se' | 'sw';

interface DragState {
  mode: 'create' | 'resize';
  handle?: Handle;
  startX: number;
  startY: number;
  initial: CropRect;
}

function safeFilename(value: string): string {
  return (
    value
      .trim()
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .slice(0, 80)
      .trim() || 'gorsel-alinti'
  );
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

async function ensureCaptionFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  await Promise.all([
    document.fonts.load('600 42px "Fraunces Variable"'),
    document.fonts.load('600 24px "Manrope Variable"'),
    document.fonts.load('500 24px "Manrope Variable"'),
  ]).catch(() => undefined);
  await document.fonts.ready;
}

function drawCaption(
  ctx: CanvasRenderingContext2D,
  width: number,
  imageHeight: number,
  captionHeight: number,
  bookTitle: string,
  bookAuthor: string,
): void {
  const padding = Math.max(14, Math.min(28, Math.round(captionHeight * 0.24)));
  const maxTextWidth = Math.max(1, width - padding * 2);
  const titleSize = Math.max(14, Math.min(36, Math.round(captionHeight * 0.32)));
  const metaSize = Math.max(12, Math.min(24, Math.round(captionHeight * 0.23)));
  const accent = '#b4552f';
  const ink = '#2c2218';
  const inkSoft = '#6b5946';

  ctx.fillStyle = '#f7f0e3';
  ctx.fillRect(0, imageHeight, width, captionHeight);
  ctx.fillStyle = accent;
  ctx.fillRect(0, imageHeight, Math.min(width, 96), 3);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const titleMeasure: QuoteCardMeasure = (text, fontSize) => {
    ctx.font = `600 ${fontSize}px "Fraunces Variable", Georgia, serif`;
    return ctx.measureText(text).width;
  };
  const titleLines = fitWrappedText(
    bookTitle.trim() || t("İsimsiz kitap"),
    maxTextWidth,
    1,
    titleMeasure,
    titleSize,
  );
  ctx.font = `600 ${titleSize}px "Fraunces Variable", Georgia, serif`;
  ctx.fillStyle = ink;
  const titleY = imageHeight + captionHeight * 0.35;
  ctx.fillText(titleLines[0] ?? '', padding, titleY);

  const brand = '✦ Kitaplık';
  const metaY = imageHeight + captionHeight * 0.73;
  ctx.font = `600 ${metaSize}px "Manrope Variable", system-ui, sans-serif`;
  ctx.fillStyle = accent;
  ctx.textAlign = 'right';
  ctx.fillText(brand, width - padding, metaY);

  const author = bookAuthor.trim();
  if (author) {
    const brandWidth = ctx.measureText(brand).width;
    const authorWidth = Math.max(20, maxTextWidth - brandWidth - 18);
    const authorMeasure: QuoteCardMeasure = (text, fontSize) => {
      ctx.font = `500 ${fontSize}px "Manrope Variable", system-ui, sans-serif`;
      return ctx.measureText(text).width;
    };
    const authorLines = fitWrappedText(
      `— ${author}`,
      authorWidth,
      1,
      authorMeasure,
      metaSize,
    );
    ctx.textAlign = 'left';
    ctx.font = `500 ${metaSize}px "Manrope Variable", system-ui, sans-serif`;
    ctx.fillStyle = inkSoft;
    ctx.fillText(authorLines[0] ?? '', padding, metaY);
  }
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error(t("Görsel alıntı oluşturulamadı.")));
    }, 'image/png');
  });
}

export function VisualQuoteDialog({
  open,
  source,
  bookTitle,
  bookAuthor = '',
  onClose,
}: VisualQuoteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const titleId = useId();
  const { notify } = useToast();
  const [selection, setSelection] = useState<CropRect>(FULL_CROP_RECT);
  const [includeCaption, setIncludeCaption] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'download' | 'copy' | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
      window.requestAnimationFrame(() => {
        dialog
          .querySelector<HTMLButtonElement>('.visual-quote__close')
          ?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setSelection(FULL_CROP_RECT);
    setIncludeCaption(false);
    setError(null);
  }, [open, source]);

  useEffect(() => {
    if (!open || !source) return;
    let cancelled = false;
    const preview = previewRef.current;
    if (!preview) return;
    setReady(false);
    setError(null);
    try {
      preview.width = source.width;
      preview.height = source.height;
      const context = preview.getContext('2d');
      if (!context) throw new Error(t("Görüntü hazırlanamadı."));
      context.clearRect(0, 0, preview.width, preview.height);
      context.drawImage(source, 0, 0);
      setReady(true);
    } catch (previewError) {
      if (!cancelled) setError(errorMessage(previewError));
    }
    return () => {
      cancelled = true;
    };
  }, [open, source]);

  const pointFromEvent = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: clampUnit((clientX - rect.left) / rect.width),
      y: clampUnit((clientY - rect.top) / rect.height),
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!ready || event.button !== 0) return;
    const target = event.target as HTMLElement;
    const handle = target.closest<HTMLElement>('[data-handle]')?.dataset
      .handle as Handle | undefined;
    const point = pointFromEvent(event.clientX, event.clientY);
    dragRef.current = handle
      ? {
          mode: 'resize',
          handle,
          startX: point.x,
          startY: point.y,
          initial: selection,
        }
      : {
          mode: 'create',
          startX: point.x,
          startY: point.y,
          initial: selection,
        };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    if (!handle) {
      setSelection({ x: point.x, y: point.y, width: 0, height: 0 });
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const point = pointFromEvent(event.clientX, event.clientY);
    if (drag.mode === 'create') {
      const left = Math.min(drag.startX, point.x);
      const top = Math.min(drag.startY, point.y);
      setSelection(
        clampCropRect({
          x: left,
          y: top,
          width: Math.abs(point.x - drag.startX),
          height: Math.abs(point.y - drag.startY),
        }),
      );
      return;
    }

    const initial = drag.initial;
    let left = initial.x;
    let top = initial.y;
    let right = initial.x + initial.width;
    let bottom = initial.y + initial.height;
    const minimum = 0.02;
    if (drag.handle?.includes('w')) {
      left = Math.min(Math.max(0, point.x), right - minimum);
    }
    if (drag.handle?.includes('e')) {
      right = Math.max(Math.min(1, point.x), left + minimum);
    }
    if (drag.handle?.includes('n')) {
      top = Math.min(Math.max(0, point.y), bottom - minimum);
    }
    if (drag.handle?.includes('s')) {
      bottom = Math.max(Math.min(1, point.y), top + minimum);
    }
    setSelection(
      clampCropRect({
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
      }),
    );
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setSelection((current) =>
      current.width < 0.02 || current.height < 0.02
        ? FULL_CROP_RECT
        : current,
    );
  };

  const buildOutputCanvas = async (): Promise<HTMLCanvasElement> => {
    if (!source || !ready) throw new Error(t("Görsel hazır değil."));
    if (includeCaption) await ensureCaptionFonts();
    const crop = cropPixelRect(selection, source.width, source.height);
    const captionHeight = includeCaption
      ? captionHeightForCrop(crop.width)
      : 0;
    const output = document.createElement('canvas');
    output.width = crop.width;
    output.height = crop.height + captionHeight;
    const context = output.getContext('2d');
    if (!context) throw new Error(t("Görsel alıntı oluşturulamadı."));
    context.drawImage(
      source,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      crop.width,
      crop.height,
    );
    if (includeCaption) {
      drawCaption(
        context,
        crop.width,
        crop.height,
        captionHeight,
        bookTitle,
        bookAuthor,
      );
    }
    return output;
  };

  const downloadImage = async () => {
    if (!ready || busy) return;
    setBusy('download');
    setError(null);
    try {
      const output = await buildOutputCanvas();
      const blob = await canvasToPngBlob(output);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeFilename(bookTitle)}-gorsel-alinti.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      notify(t("Görsel alıntı PNG olarak indirildi."), 'success');
    } catch (downloadError) {
      setError(errorMessage(downloadError));
      notify(errorMessage(downloadError), 'error');
    } finally {
      setBusy(null);
    }
  };

  const copyImage = async () => {
    if (!ready || busy) return;
    if (
      typeof ClipboardItem === 'undefined' ||
      typeof navigator.clipboard?.write !== 'function'
    ) {
      notify(t("Bu tarayıcı panoya görsel kopyalamayı desteklemiyor."), 'error');
      return;
    }
    setBusy('copy');
    setError(null);
    try {
      const output = await buildOutputCanvas();
      const blob = await canvasToPngBlob(output);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      notify(t("Görsel alıntı panoya kopyalandı."), 'success');
    } catch {
      notify(t("Panoya kopyalanamadı; görseli PNG olarak indirebilirsin."), 'error');
    } finally {
      setBusy(null);
    }
  };

  if (!open || !source) return null;

  const showSelection = selection.width > 0 && selection.height > 0;
  const selectionStyle = {
    left: `${selection.x * 100}%`,
    top: `${selection.y * 100}%`,
    width: `${selection.width * 100}%`,
    height: `${selection.height * 100}%`,
  };
  const statusText = error ?? (ready ? t("Bölge hazır") : t("Görüntü hazırlanıyor…"));

  return (
    <dialog
      ref={dialogRef}
      className="modal visual-quote-modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="modal__card visual-quote-dialog">
        <header className="visual-quote__head">
          <div>
            <span className="visual-quote__eyebrow">{t("Seçili bölgeden görüntü")}</span>
            <h2 id={titleId}>{t("Görsel alıntı")}</h2>
          </div>
          <button
            type="button"
            className="visual-quote__close"
            onClick={onClose}
            aria-label={t("Görsel alıntıyı kapat")}
            title={t("Kapat")}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="visual-quote__body">
          <div className="visual-quote__stage-wrap">
            <div
              ref={stageRef}
              className="visual-quote__stage"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              <canvas
                ref={previewRef}
                className="visual-quote__preview"
                role="img"
                aria-label={t("{0} sayfa görüntüsü", [bookTitle])}
              />
              {showSelection && (
                <div className="visual-quote__selection" style={selectionStyle}>
                  <span
                    className="visual-quote__handle visual-quote__handle--nw"
                    data-handle="nw"
                    aria-hidden="true"
                  />
                  <span
                    className="visual-quote__handle visual-quote__handle--ne"
                    data-handle="ne"
                    aria-hidden="true"
                  />
                  <span
                    className="visual-quote__handle visual-quote__handle--se"
                    data-handle="se"
                    aria-hidden="true"
                  />
                  <span
                    className="visual-quote__handle visual-quote__handle--sw"
                    data-handle="sw"
                    aria-hidden="true"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="visual-quote__controls">
            <div className="visual-quote__bar">
              <span className="visual-quote__hint">
                {t("Bölgeyi sürükleyerek seç; köşelerden yeniden boyutlandırabilirsin.")}
              </span>
              <button
                type="button"
                className="visual-quote__reset"
                onClick={() => setSelection(FULL_CROP_RECT)}
                disabled={!ready || busy !== null}
              >
                {t("Tüm sayfayı seç")}
              </button>
            </div>
            <div className="visual-quote__bar visual-quote__bar--actions">
              <label className="visual-quote__caption-toggle">
                <input
                  type="checkbox"
                  checked={includeCaption}
                  onChange={(event) => setIncludeCaption(event.target.checked)}
                  disabled={!ready || busy !== null}
                />
                <span>{t("Kitap adı ve yazarı ekle")}</span>
              </label>
              <span
                className={`visual-quote__status ${
                  error ? 'is-error' : ''
                }`}
                role="status"
                aria-live="polite"
              >
                {statusText}
              </span>
              <div className="visual-quote__buttons">
                <button
                  type="button"
                  className="btn btn--soft"
                  onClick={() => void copyImage()}
                  disabled={!ready || busy !== null}
                >
                  {busy === 'copy' ? (
                    <LoaderCircle size={16} className="spin" aria-hidden="true" />
                  ) : (
                    <Copy size={16} aria-hidden="true" />
                  )}
                  {t("Kopyala")}
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => void downloadImage()}
                  disabled={!ready || busy !== null}
                >
                  {busy === 'download' ? (
                    <LoaderCircle size={16} className="spin" aria-hidden="true" />
                  ) : (
                    <Download size={16} aria-hidden="true" />
                  )}
                  {t("PNG indir")}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
