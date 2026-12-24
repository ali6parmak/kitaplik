import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkPlus,
  ChevronRight,
  List,
  LoaderCircle,
  X,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { t } from '../lib/i18n';


interface PdfStudyPanelProps {
  pdfDocument: PDFDocumentProxy | null;
  currentPage: number;
  bookmarks: number[];
  onJumpToPage: (page: number) => void;
  onToggleBookmark: (page: number) => void;
  onClose: () => void;
}

interface OutlineNode {
  title: string;
  page: number | null;
  children: OutlineNode[];
}

interface RawOutlineItem {
  title?: string;
  dest?: string | Array<unknown> | null;
  items?: RawOutlineItem[];
}

type StudyTab = 'outline' | 'bookmarks';

const MAX_OUTLINE_DEPTH = 5;

async function resolveOutlinePage(
  pdfDocument: PDFDocumentProxy,
  dest: unknown,
): Promise<number | null> {
  let explicit = dest;
  if (typeof explicit === 'string') {
    explicit = await pdfDocument.getDestination(explicit);
  }
  if (!Array.isArray(explicit) || explicit.length === 0) return null;
  const reference = explicit[0];
  if (typeof reference === 'number') {
    return reference + 1;
  }
  if (reference && typeof reference === 'object') {
    const pageIndex = await pdfDocument.getPageIndex(
      reference as Parameters<PDFDocumentProxy['getPageIndex']>[0],
    );
    return Number.isInteger(pageIndex) ? pageIndex + 1 : null;
  }
  return null;
}

async function buildOutline(
  pdfDocument: PDFDocumentProxy,
  items: RawOutlineItem[],
  depth: number,
): Promise<OutlineNode[]> {
  const nodes: OutlineNode[] = [];
  for (const item of items) {
    let page: number | null = null;
    if (item.dest) {
      try {
        const resolved = await resolveOutlinePage(pdfDocument, item.dest);
        if (resolved && resolved >= 1 && resolved <= pdfDocument.numPages) {
          page = resolved;
        }
      } catch {
        // Leave the entry visible but unclickable when its destination is broken.
      }
    }
    const children =
      depth < MAX_OUTLINE_DEPTH && Array.isArray(item.items)
        ? await buildOutline(pdfDocument, item.items, depth + 1)
        : [];
    nodes.push({
      title: (item.title ?? '').replace(/\s+/g, ' ').trim() || t("Başlıksız bölüm"),
      page,
      children,
    });
  }
  return nodes;
}

function OutlineList({
  nodes,
  depth,
  onJump,
}: {
  nodes: OutlineNode[];
  depth: number;
  onJump: (page: number) => void;
}) {
  return (
    <ul className={`outline-list ${depth > 0 ? 'outline-list--nested' : ''}`}>
      {nodes.map((node, index) => (
        <li key={`${node.title}-${node.page ?? 'x'}-${index}`} className="outline-item">
          {node.page ? (
            <button
              type="button"
              className="outline-link"
              onClick={() => onJump(node.page!)}
              title={t("Sayfa {0}'e git", [node.page])}
            >
              <ChevronRight size={13} aria-hidden="true" />
              <span>{node.title}</span>
              <small>{node.page}</small>
            </button>
          ) : (
            <span className="outline-link outline-link--disabled">
              <ChevronRight size={13} aria-hidden="true" />
              <span>{node.title}</span>
            </span>
          )}
          {node.children.length > 0 && (
            <OutlineList nodes={node.children} depth={depth + 1} onJump={onJump} />
          )}
        </li>
      ))}
    </ul>
  );
}

export function PdfStudyPanel({
  pdfDocument,
  currentPage,
  bookmarks,
  onJumpToPage,
  onToggleBookmark,
  onClose,
}: PdfStudyPanelProps) {
  const [tab, setTab] = useState<StudyTab>('outline');
  const [outline, setOutline] = useState<OutlineNode[] | null>(null);
  const [outlineError, setOutlineError] = useState(false);
  const [pageLabels, setPageLabels] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    setOutline(null);
    setOutlineError(false);
    setPageLabels([]);

    if (!pdfDocument) return;
    const doc = pdfDocument;

    void doc
      .getOutline()
      .then((raw) => buildOutline(doc, (raw ?? []) as unknown as RawOutlineItem[], 0))
      .then((tree) => {
        if (!cancelled) setOutline(tree);
      })
      .catch((error) => {
        console.warn('[kitaplik] PDF içindekileri okunamadı:', error);
        if (!cancelled) {
          setOutline([]);
          setOutlineError(true);
        }
      });

    void doc
      .getPageLabels()
      .then((labels) => {
        if (!cancelled) setPageLabels(labels ?? []);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [pdfDocument]);

  const sortedBookmarks = useMemo(
    () => [...bookmarks].sort((a, b) => a - b),
    [bookmarks],
  );
  const pageLabel = (page: number) =>
    pageLabels[page - 1] ? `${pageLabels[page - 1]} (${page})` : String(page);
  const currentBookmarked = bookmarks.includes(currentPage);

  const jump = (page: number) => {
    onJumpToPage(page);
  };

  return (
    <aside
      id="reader-study-panel"
      className="notes-panel study-panel"
      aria-label={t("İçindekiler ve yer imleri")}
    >
      <header className="notes-panel__header">
        <div>
          <span className="notes-panel__eyebrow">PDF</span>
          <h2>{t("Çalışma araçları")}</h2>
          <p className="notes-panel__summary">
            {pdfDocument
              ? t("Sayfa {0} / {1}", [currentPage, pdfDocument.numPages])
              : t("Belge hazırlanıyor…")}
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
        {(
          [
            ['outline', t("İçindekiler"), List],
            ['bookmarks', t("Yer imleri"), Bookmark],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`study-tab-${value}`}
            aria-selected={tab === value}
            aria-controls={`study-panel-${value}`}
            className={`study-tab ${tab === value ? 'is-active' : ''}`}
            onClick={() => setTab(value)}
          >
            <Icon size={14} aria-hidden="true" />
            {label}
            {value === 'bookmarks' && sortedBookmarks.length > 0 && (
              <span className="study-tab__count">{sortedBookmarks.length}</span>
            )}
          </button>
        ))}
      </div>

      <div className="notes-panel__body study-panel__body">
        {tab === 'outline' && (
          <div id="study-panel-outline" role="tabpanel" aria-labelledby="study-tab-outline">
            {outline === null ? (
              <p className="study-panel__status" role="status">
                <LoaderCircle size={16} className="spin" aria-hidden="true" />
                {t("İçindekiler okunuyor…")}
              </p>
            ) : outline.length === 0 ? (
              <div className="study-panel__empty">
                <List size={28} aria-hidden="true" />
                <h3>{t("Bu PDF’te içindekiler yok")}</h3>
                <p>
                  {outlineError
                    ? t("İçindekiler okunamadı.")
                    : t("Belge içinde bir içindekiler ağacı bulunamadı. PDF içinde aramak için üstteki arama düğmesini kullan.")}
                </p>
              </div>
            ) : (
              <OutlineList nodes={outline} depth={0} onJump={jump} />
            )}
          </div>
        )}

        {tab === 'bookmarks' && (
          <div id="study-panel-bookmarks" role="tabpanel" aria-labelledby="study-tab-bookmarks">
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
                ? t("Sayfa {0} yer imini kaldır", [currentPage])
                : t("Sayfa {0} için yer imi ekle", [currentPage])}
            </button>

            {sortedBookmarks.length === 0 ? (
              <div className="study-panel__empty study-panel__empty--compact">
                <Bookmark size={26} aria-hidden="true" />
                <h3>{t("Henüz yer imi yok")}</h3>
                <p>{t("Önemli sayfalara hızlı dönmek için buradan yer imi ekle.")}</p>
              </div>
            ) : (
              <ul className="bookmark-list">
                {sortedBookmarks.map((page) => (
                  <li key={page} className="bookmark-item">
                    <button
                      type="button"
                      className="bookmark-item__jump"
                      onClick={() => jump(page)}
                      title={t("Sayfa {0}'e git", [page])}
                    >
                      <Bookmark size={14} fill="currentColor" aria-hidden="true" />
                      <span>
                        <strong>{t("Sayfa")} {page}</strong>
                        {pageLabels[page - 1] && <small>{t("Etiket:")} {pageLabel(page)}</small>}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="bookmark-item__remove"
                      onClick={() => onToggleBookmark(page)}
                      aria-label={t("Sayfa {0} yer imini kaldır", [page])}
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
