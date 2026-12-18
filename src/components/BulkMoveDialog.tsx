import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import type { Library } from '../../shared/types';

interface BulkMoveDialogProps {
  open: boolean;
  count: number;
  destinations: Library[];
  busy?: boolean;
  error?: string | null;
  onMove: (libraryId: string) => void;
  onCancel: () => void;
}

export function BulkMoveDialog({
  open,
  count,
  destinations,
  busy = false,
  error,
  onMove,
  onCancel,
}: BulkMoveDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [destination, setDestination] = useState(destinations[0]?.id ?? '');

  useEffect(() => {
    setDestination(destinations[0]?.id ?? '');
  }, [destinations, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current && !busy) onCancel();
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={handleBackdropClick}
    >
      <form
        className="modal__card modal__card--form"
        onSubmit={(event) => {
          event.preventDefault();
          if (destination) onMove(destination);
        }}
      >
        <h2 id={titleId}>{count} kitap nereye taşınsın?</h2>

        {destinations.length === 0 ? (
          <p>Bu kitapları taşıyabileceğin başka bir kütüphane yok.</p>
        ) : (
          <div className="move-options" role="radiogroup" aria-label="Hedef kütüphane">
            {destinations.map((library) => (
              <label
                key={library.id}
                className={`move-option ${destination === library.id ? 'is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name="bulk-destination-library"
                  value={library.id}
                  checked={destination === library.id}
                  onChange={() => setDestination(library.id)}
                />
                <span>{library.name}</span>
              </label>
            ))}
          </div>
        )}

        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}

        <div className="modal__actions">
          <button type="button" className="btn btn--soft" onClick={onCancel} disabled={busy}>
            Vazgeç
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={busy || !destination}
          >
            {busy && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
            Taşı
          </button>
        </div>
      </form>
    </dialog>
  );
}
