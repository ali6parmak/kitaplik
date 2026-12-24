import { ZoomIn, ZoomOut } from 'lucide-react';
import { clampWriterZoom, MAX_WRITER_ZOOM, MIN_WRITER_ZOOM } from '../lib/writerLayout';
import { t } from '../lib/i18n';


interface PageZoomControlsProps {
  zoom: number;
  scale: number;
  onZoomChange: (zoom: number) => void;
}

export function PageZoomControls({ zoom, scale, onZoomChange }: PageZoomControlsProps) {
  const adjust = (factor: number) => onZoomChange(clampWriterZoom(zoom * factor));
  const percent = Math.round(scale * 100);

  return (
    <>
      <span className="writer-page-nav__divider" aria-hidden="true" />
      <button
        type="button"
        className="writer-page-nav__btn"
        onClick={() => adjust(1 / 1.2)}
        disabled={zoom <= MIN_WRITER_ZOOM + 0.001}
        aria-label={t("Uzaklaştır")}
        title={t("Uzaklaştır")}
      >
        <ZoomOut size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="writer-page-nav__zoom"
        onClick={() => onZoomChange(1)}
        disabled={Math.abs(zoom - 1) < 0.001}
        aria-label={t("Yakınlaştırma %{0}. Ekrana sığdırmak için tıkla.", [percent])}
        title={t("Sayfayı ekrana sığdır")}
      >
        %{percent}
      </button>
      <button
        type="button"
        className="writer-page-nav__btn"
        onClick={() => adjust(1.2)}
        disabled={zoom >= MAX_WRITER_ZOOM - 0.001}
        aria-label={t("Yakınlaştır")}
        title={t("Yakınlaştır")}
      >
        <ZoomIn size={16} aria-hidden="true" />
      </button>
    </>
  );
}
