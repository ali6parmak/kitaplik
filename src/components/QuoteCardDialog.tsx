import { useEffect, useId, useRef, useState } from 'react';
import { Copy, Download, LoaderCircle, X } from 'lucide-react';
import {
  QUOTE_CARD_HEIGHT,
  QUOTE_CARD_STYLES,
  QUOTE_CARD_WIDTH,
  fitWrappedText,
  getQuoteCardStyle,
  layoutQuoteCardText,
  type QuoteCardStyleId,
  type QuoteCardMeasure,
} from '../lib/quoteCard';
import { errorMessage } from '../lib/api';
import { useToast } from '../hooks/useToast';

interface QuoteCardDialogProps {
  open: boolean;
  excerpt: string;
  bookTitle: string;
  bookAuthor?: string;
  locationLabel?: string;
  onClose: () => void;
}

function safeFilename(value: string): string {
  return (
    value
      .trim()
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .slice(0, 80)
      .trim() || 'alinti'
  );
}

async function ensureCardFonts(): Promise<void> {
  if (!('fonts' in document)) return;
  await Promise.all([
    document.fonts.load('400 60px "Lora"'),
    document.fonts.load('600 42px "Fraunces Variable"'),
    document.fonts.load('700 112px "Fraunces Variable"'),
    document.fonts.load('600 28px "Manrope Variable"'),
    document.fonts.load('600 22px "Manrope Variable"'),
  ]).catch(() => undefined);
  await document.fonts.ready;
}

function drawQuoteCard(
  canvas: HTMLCanvasElement,
  input: {
    excerpt: string;
    bookTitle: string;
    bookAuthor: string;
    locationLabel: string;
    styleId: QuoteCardStyleId;
  },
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const style = getQuoteCardStyle(input.styleId);
  const width = QUOTE_CARD_WIDTH;
  const height = QUOTE_CARD_HEIGHT;
  const padding = 96;
  const contentWidth = width - padding * 2;

  canvas.width = width;
  canvas.height = height;

  ctx.clearRect(0, 0, width, height);
  const background = ctx.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, style.backgroundStart);
  background.addColorStop(1, style.backgroundEnd);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  const upperGlow = ctx.createRadialGradient(
    width * 0.82,
    height * 0.1,
    0,
    width * 0.82,
    height * 0.1,
    540,
  );
  upperGlow.addColorStop(0, style.glow);
  upperGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = upperGlow;
  ctx.fillRect(0, 0, width, height);

  const lowerGlow = ctx.createRadialGradient(
    width * 0.08,
    height * 0.94,
    0,
    width * 0.08,
    height * 0.94,
    420,
  );
  lowerGlow.addColorStop(0, style.glow);
  lowerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = lowerGlow;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = style.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 112px "Fraunces Variable", Georgia, serif';
  ctx.fillStyle = style.accent;
  ctx.fillText('“', width / 2, 164);

  const quoteTop = 205;
  const quoteHeight = 690;
  const quoteMeasure: QuoteCardMeasure = (text, fontSize) => {
    ctx.font = `400 ${fontSize}px "Lora", Georgia, serif`;
    return ctx.measureText(text).width;
  };
  const quoteLayout = layoutQuoteCardText(
    input.excerpt,
    contentWidth,
    quoteHeight,
    quoteMeasure,
  );
  ctx.font = `400 ${quoteLayout.fontSize}px "Lora", Georgia, serif`;
  ctx.fillStyle = style.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const quoteBlockHeight = quoteLayout.lines.length * quoteLayout.lineHeight;
  const quoteStartTop =
    quoteTop + Math.max(0, (quoteHeight - quoteBlockHeight) / 2);
  quoteLayout.lines.forEach((line, index) => {
    ctx.fillText(
      line,
      padding,
      quoteStartTop + index * quoteLayout.lineHeight,
    );
  });

  ctx.fillStyle = style.accent;
  ctx.fillRect(padding, 946, 78, 3);

  const titleMeasure: QuoteCardMeasure = (text, fontSize) => {
    ctx.font = `600 ${fontSize}px "Fraunces Variable", Georgia, serif`;
    return ctx.measureText(text).width;
  };
  const titleLines = fitWrappedText(
    input.bookTitle.trim() || 'İsimsiz kitap',
    contentWidth,
    2,
    titleMeasure,
    42,
  );
  ctx.font = '600 42px "Fraunces Variable", Georgia, serif';
  ctx.fillStyle = style.ink;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  let cursorTop = 984;
  titleLines.forEach((line, index) => {
    ctx.fillText(line, padding, cursorTop + index * 50);
  });
  cursorTop += titleLines.length * 50 + 8;

  const author = input.bookAuthor.trim();
  if (author) {
    const authorMeasure: QuoteCardMeasure = (text, fontSize) => {
      ctx.font = `500 ${fontSize}px "Manrope Variable", system-ui, sans-serif`;
      return ctx.measureText(text).width;
    };
    const authorLines = fitWrappedText(author, contentWidth, 1, authorMeasure, 27);
    ctx.font = '500 27px "Manrope Variable", system-ui, sans-serif';
    ctx.fillStyle = style.inkSoft;
    authorLines.forEach((line, index) => {
      ctx.fillText(line, padding, cursorTop + index * 36);
    });
    cursorTop += authorLines.length * 36 + 4;
  }

  const location = input.locationLabel.trim();
  const sameAsTitle =
    location.toLocaleLowerCase('tr-TR') ===
    input.bookTitle.trim().toLocaleLowerCase('tr-TR');
  if (location && !sameAsTitle) {
    const locationMeasure: QuoteCardMeasure = (text, fontSize) => {
      ctx.font = `600 ${fontSize}px "Manrope Variable", system-ui, sans-serif`;
      return ctx.measureText(text).width;
    };
    const locationLines = fitWrappedText(
      location.toLocaleUpperCase('tr-TR'),
      contentWidth,
      1,
      locationMeasure,
      20,
    );
    ctx.font = '600 20px "Manrope Variable", system-ui, sans-serif';
    ctx.fillStyle = style.accent;
    locationLines.forEach((line, index) => {
      ctx.fillText(line, padding, cursorTop + index * 28);
    });
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '600 22px "Manrope Variable", system-ui, sans-serif';
  ctx.fillStyle = style.inkSoft;
  ctx.fillText('✦  Kitaplık', width / 2, 1284);
}

export function QuoteCardDialog({
  open,
  excerpt,
  bookTitle,
  bookAuthor = '',
  locationLabel = '',
  onClose,
}: QuoteCardDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const titleId = useId();
  const { notify } = useToast();
  const [styleId, setStyleId] = useState<QuoteCardStyleId>('cream');
  const [ready, setReady] = useState(false);
  const [drawError, setDrawError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'download' | 'copy' | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setDrawError(null);
      if (!dialog.open) dialog.showModal();
      window.requestAnimationFrame(() => {
        dialog
          .querySelector<HTMLButtonElement>('.quote-card-dialog__close')
          ?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setReady(false);
    setDrawError(null);
    void (async () => {
      try {
        await ensureCardFonts();
        if (cancelled) return;
        drawQuoteCard(canvas, {
          excerpt,
          bookTitle,
          bookAuthor,
          locationLabel,
          styleId,
        });
        if (!cancelled) setReady(true);
      } catch (error) {
        if (!cancelled) setDrawError(errorMessage(error));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bookAuthor, bookTitle, excerpt, locationLabel, open, styleId]);

  const canvasBlob = async (): Promise<Blob> => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error('Kart görseli hazır değil.');
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    if (!blob) throw new Error('Kart görseli oluşturulamadı.');
    return blob;
  };

  const downloadCard = async () => {
    if (!ready || busyAction) return;
    setBusyAction('download');
    try {
      const blob = await canvasBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeFilename(bookTitle)}-alinti.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      notify('Alıntı kartı PNG olarak indirildi.', 'success');
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const copyCard = async () => {
    if (!ready || busyAction) return;
    if (
      typeof ClipboardItem === 'undefined' ||
      typeof navigator.clipboard?.write !== 'function'
    ) {
      notify('Bu tarayıcı panoya görsel kopyalamayı desteklemiyor.', 'error');
      return;
    }
    setBusyAction('copy');
    try {
      const blob = await canvasBlob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      notify('Alıntı kartı panoya kopyalandı.', 'success');
    } catch {
      notify('Panoya kopyalanamadı; kartı PNG olarak indirebilirsin.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const state = !ready ? 'Kart hazırlanıyor…' : 'Kart hazır';

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="modal quote-card-modal"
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
      <div className="modal__card quote-card-dialog">
        <header className="quote-card-dialog__head">
          <div>
            <span className="quote-card-dialog__eyebrow">Paylaşılabilir alıntı</span>
            <h2 id={titleId}>Alıntı kartı</h2>
          </div>
          <button
            type="button"
            className="quote-card-dialog__close"
            onClick={onClose}
            aria-label="Alıntı kartını kapat"
            title="Kapat"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="quote-card-dialog__layout">
          <div className="quote-card-dialog__preview">
            <canvas
              ref={canvasRef}
              className="quote-card-dialog__canvas"
              width={QUOTE_CARD_WIDTH}
              height={QUOTE_CARD_HEIGHT}
              role="img"
              aria-label={`${bookTitle || 'Kitap'} alıntı kartı önizlemesi`}
            />
          </div>

          <div className="quote-card-dialog__controls">
            <div className="quote-card-styles" role="radiogroup" aria-label="Kart stili">
              {QUOTE_CARD_STYLES.map((style) => {
                const active = style.id === styleId;
                return (
                  <button
                    key={style.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={style.label}
                    className={`quote-card-style ${active ? 'is-active' : ''}`}
                    onClick={() => setStyleId(style.id)}
                  >
                    <span className="quote-card-style__swatch">
                      <span
                        style={{ background: style.backgroundStart }}
                        aria-hidden="true"
                      />
                      <span
                        style={{ background: style.backgroundEnd }}
                        aria-hidden="true"
                      />
                      <span
                        style={{ background: style.accent }}
                        aria-hidden="true"
                      />
                    </span>
                    <span>{style.label}</span>
                  </button>
                );
              })}
            </div>

            <span className="quote-card-dialog__status" role="status" aria-live="polite">
              {drawError ?? state}
            </span>

            <div className="quote-card-dialog__actions">
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => void copyCard()}
                disabled={!ready || busyAction !== null}
              >
                {busyAction === 'copy' ? (
                  <LoaderCircle size={16} className="spin" aria-hidden="true" />
                ) : (
                  <Copy size={16} aria-hidden="true" />
                )}
                Kopyala
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => void downloadCard()}
                disabled={!ready || busyAction !== null}
              >
                {busyAction === 'download' ? (
                  <LoaderCircle size={16} className="spin" aria-hidden="true" />
                ) : (
                  <Download size={16} aria-hidden="true" />
                )}
                PNG indir
              </button>
            </div>

            <span className="quote-card-dialog__note">
              Kart, seçili alıntıyı kitap adı ve yazarıyla birlikte 1080 × 1350
              piksel PNG olarak dışa aktarır.
            </span>
          </div>
        </div>
      </div>
    </dialog>
  );
}
