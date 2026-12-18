import { Bookmark, BookmarkPlus, X } from 'lucide-react';

interface PageBookmarksPanelProps {
  bookmarks: number[];
  currentPage: number;
  totalPages: number;
  onToggleBookmark: (page: number) => void;
  onJump: (page: number) => void;
  onClose: () => void;
}

export function PageBookmarksPanel({
  bookmarks,
  currentPage,
  totalPages,
  onToggleBookmark,
  onJump,
  onClose,
}: PageBookmarksPanelProps) {
  const sorted = [...bookmarks].sort((a, b) => a - b);
  const currentBookmarked = sorted.includes(currentPage);

  return (
    <aside
      id="reader-study-panel"
      className="notes-panel study-panel"
      aria-label="Yer imleri"
    >
      <header className="notes-panel__header">
        <div>
          <span className="notes-panel__eyebrow">CBZ</span>
          <h2>Yer imleri</h2>
          <p className="notes-panel__summary">
            Sayfa {currentPage} / {totalPages}
          </p>
        </div>
        <button
          type="button"
          className="notes-panel__close"
          onClick={onClose}
          aria-label="Yer imlerini kapat"
          title="Kapat"
        >
          <X size={19} aria-hidden="true" />
        </button>
      </header>

      <div className="notes-panel__body study-panel__body">
        <button
          type="button"
          className={`bookmark-toggle ${currentBookmarked ? 'is-active' : ''}`}
          onClick={() => onToggleBookmark(currentPage)}
        >
          {currentBookmarked ? (
            <Bookmark size={16} fill="currentColor" aria-hidden="true" />
          ) : (
            <BookmarkPlus size={16} aria-hidden="true" />
          )}
          {currentBookmarked
            ? `Sayfa ${currentPage} yer imini kaldır`
            : `Sayfa ${currentPage} için yer imi ekle`}
        </button>

        {sorted.length === 0 ? (
          <div className="study-panel__empty study-panel__empty--compact">
            <Bookmark size={26} aria-hidden="true" />
            <h3>Henüz yer imi yok</h3>
            <p>Önemli sayfalara hızlı dönmek için buradan yer imi ekle.</p>
          </div>
        ) : (
          <ul className="bookmark-list">
            {sorted.map((page) => (
              <li key={page} className="bookmark-item">
                <button
                  type="button"
                  className="bookmark-item__jump"
                  onClick={() => onJump(page)}
                  title={`Sayfa ${page}'e git`}
                >
                  <Bookmark size={14} fill="currentColor" aria-hidden="true" />
                  <span>
                    <strong>Sayfa {page}</strong>
                  </span>
                </button>
                <button
                  type="button"
                  className="bookmark-item__remove"
                  onClick={() => onToggleBookmark(page)}
                  aria-label={`Sayfa ${page} yer imini kaldır`}
                  title="Yer imini kaldır"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
