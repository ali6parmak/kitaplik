import { useState } from 'react';
import {
  Bookmark,
  BookmarkPlus,
  ChevronRight,
  List,
  X,
} from 'lucide-react';
import type { DocumentBookmark, DocumentTocItem } from '../../shared/types';
import type { DocLocation } from './ReflowableReader';
import { t } from '../lib/i18n';


interface DocumentStudyPanelProps {
  formatLabel: string;
  toc: DocumentTocItem[];
  chapterCount: number;
  bookmarks: DocumentBookmark[];
  currentLocation: DocLocation | null;
  onJumpToc: (item: DocumentTocItem) => void;
  onJumpBookmark: (bookmark: DocumentBookmark) => void;
  onAddBookmark: () => void;
  onRemoveBookmark: (id: string) => void;
  onClose: () => void;
}

function TocList({
  nodes,
  onJump,
  depth = 0,
}: {
  nodes: DocumentTocItem[];
  onJump: (item: DocumentTocItem) => void;
  depth?: number;
}) {
  return (
    <ul className={`outline-list ${depth > 0 ? 'outline-list--nested' : ''}`}>
      {nodes.map((node, index) => (
        <li key={`${node.label}-${node.chapter}-${index}`} className="outline-item">
          <button
            type="button"
            className="outline-link"
            onClick={() => onJump(node)}
            title={node.label}
          >
            <ChevronRight size={13} aria-hidden="true" />
            <span>{node.label}</span>
          </button>
          {node.children.length > 0 && (
            <TocList nodes={node.children} onJump={onJump} depth={depth + 1} />
          )}
        </li>
      ))}
    </ul>
  );
}

export function DocumentStudyPanel({
  formatLabel,
  toc,
  chapterCount,
  bookmarks,
  currentLocation,
  onJumpToc,
  onJumpBookmark,
  onAddBookmark,
  onRemoveBookmark,
  onClose,
}: DocumentStudyPanelProps) {
  const [tab, setTab] = useState<'outline' | 'bookmarks'>('outline');
  const sortedBookmarks = [...bookmarks].sort(
    (a, b) => a.chapter - b.chapter || a.offset - b.offset,
  );
  const activeBookmark = currentLocation
    ? sortedBookmarks.find(
        (bookmark) =>
          bookmark.chapter === currentLocation.chapter &&
          Math.abs(bookmark.offset - currentLocation.offset) <= 120,
      )
    : undefined;

  return (
    <aside
      id="reader-study-panel"
      className="notes-panel study-panel"
      aria-label={t("İçindekiler ve yer imleri")}
    >
      <header className="notes-panel__header">
        <div>
          <span className="notes-panel__eyebrow">{formatLabel}</span>
          <h2>{t("Çalışma araçları")}</h2>
          <p className="notes-panel__summary">
            {chapterCount} {t("bölüm")}
            {currentLocation ? ` · ${currentLocation.label}` : ''}
          </p>
        </div>
        <button
          type="button"
          className="notes-panel__close"
          onClick={onClose}
          aria-label={t("Çalışma araçlarını kapat")}
          title={t("Kapat")}
        >
          <X size={19} aria-hidden="true" />
        </button>
      </header>

      <div className="study-tabs" role="tablist" aria-label={t("Çalışma araçları")}>
        <button
          type="button"
          role="tab"
          id="study-tab-outline"
          aria-selected={tab === 'outline'}
          aria-controls="study-panel-outline"
          className={`study-tab ${tab === 'outline' ? 'is-active' : ''}`}
          onClick={() => setTab('outline')}
        >
          <List size={14} aria-hidden="true" />
          {t("İçindekiler")}
        </button>
        <button
          type="button"
          role="tab"
          id="study-tab-bookmarks"
          aria-selected={tab === 'bookmarks'}
          aria-controls="study-panel-bookmarks"
          className={`study-tab ${tab === 'bookmarks' ? 'is-active' : ''}`}
          onClick={() => setTab('bookmarks')}
        >
          <Bookmark size={14} aria-hidden="true" />
          {t("Yer imleri")}
          {sortedBookmarks.length > 0 && (
            <span className="study-tab__count">{sortedBookmarks.length}</span>
          )}
        </button>
      </div>

      <div className="notes-panel__body study-panel__body">
        {tab === 'outline' && (
          <div
            id="study-panel-outline"
            role="tabpanel"
            aria-labelledby="study-tab-outline"
          >
            {toc.length === 0 ? (
              <div className="study-panel__empty">
                <List size={28} aria-hidden="true" />
                <h3>{t("İçindekiler yok")}</h3>
                <p>{t("Bu belgede bölüm başlıklarından oluşan bir içindekiler bulunamadı.")}</p>
              </div>
            ) : (
              <TocList nodes={toc} onJump={onJumpToc} />
            )}
          </div>
        )}

        {tab === 'bookmarks' && (
          <div
            id="study-panel-bookmarks"
            role="tabpanel"
            aria-labelledby="study-tab-bookmarks"
          >
            <button
              type="button"
              className={`bookmark-toggle ${activeBookmark ? 'is-active' : ''}`}
              onClick={() => {
                if (activeBookmark) onRemoveBookmark(activeBookmark.id);
                else onAddBookmark();
              }}
              disabled={!currentLocation && !activeBookmark}
            >
              {activeBookmark ? (
                <Bookmark size={16} fill="currentColor" aria-hidden="true" />
              ) : (
                <BookmarkPlus size={16} aria-hidden="true" />
              )}
              {activeBookmark
                ? t("Bu konumdaki yer imini kaldır")
                : t("Bu konuma yer imi ekle")}
            </button>

            {sortedBookmarks.length === 0 ? (
              <div className="study-panel__empty study-panel__empty--compact">
                <Bookmark size={26} aria-hidden="true" />
                <h3>{t("Henüz yer imi yok")}</h3>
                <p>{t("Okumaya kaldığın önemli yerleri buradan işaretleyebilirsin.")}</p>
              </div>
            ) : (
              <ul className="bookmark-list">
                {sortedBookmarks.map((bookmark) => (
                  <li key={bookmark.id} className="bookmark-item">
                    <button
                      type="button"
                      className="bookmark-item__jump"
                      onClick={() => onJumpBookmark(bookmark)}
                      title={t("Bu konuma git")}
                    >
                      <Bookmark size={14} fill="currentColor" aria-hidden="true" />
                      <span>
                        <strong>{bookmark.label}</strong>
                        <small>{t("Bölüm")} {bookmark.chapter + 1}</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="bookmark-item__remove"
                      onClick={() => onRemoveBookmark(bookmark.id)}
                      aria-label={t("{0} yer imini kaldır", [bookmark.label])}
                      title={t("Yer imini kaldır")}
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
