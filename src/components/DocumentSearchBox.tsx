import { useCallback, useMemo } from 'react';
import type { ReflowableDocument } from '../../shared/types';
import { findTextMatches, foldQuery } from '../lib/textSearch';
import {
  ReaderSearchBox,
  type ReaderSearchHit,
  type ReaderSearchSink,
} from './ReaderSearchBox';
import { t } from '../lib/i18n';


interface DocumentSearchHit extends ReaderSearchHit {
  chapter: number;
  offset: number;
  endOffset: number;
}

const MAX_SEARCH_RESULTS = 80;
const MAX_RESULTS_PER_CHAPTER = 3;

interface DocumentSearchBoxProps {
  document: ReflowableDocument | null;
  onJump: (chapter: number, offset: number, endOffset: number) => void;
  onOpen?: () => void;
}

export function DocumentSearchBox({
  document,
  onJump,
  onOpen,
}: DocumentSearchBoxProps) {
  const chapterTexts = useMemo(() => {
    if (!document) return [];
    return document.chapters.map((chapter) => {
      const parsed = new DOMParser().parseFromString(chapter.html, 'text/html');
      return parsed.body.textContent ?? '';
    });
  }, [document]);

  const run = useCallback(
    async (query: string, sink: ReaderSearchSink<DocumentSearchHit>) => {
      if (!document) return;
      const foldedQuery = foldQuery(query);
      if (!foldedQuery) return;
      const total = document.chapters.length;
      const found: DocumentSearchHit[] = [];
      sink.setProgress(0, total);

      for (let chapter = 0; chapter < total; chapter += 1) {
        if (sink.cancelled()) return;
        const title =
          document.chapters[chapter]?.title?.trim() || t("Bölüm {0}", [chapter + 1]);
        const locationLabel =
          title.length > 42 ? `${title.slice(0, 40).trim()}…` : title;
        const matches = findTextMatches(
          chapterTexts[chapter] ?? '',
          foldedQuery,
          MAX_RESULTS_PER_CHAPTER,
        );
        matches.forEach((match, index) => {
          found.push({
            id: `doc-${chapter}-${index}-${match.start}`,
            locationLabel,
            chapter,
            offset: match.start,
            endOffset: match.end,
            before: match.before,
            match: match.match,
            after: match.after,
          });
        });
        if (matches.length > 0) sink.setResults([...found]);
        sink.setProgress(chapter + 1, total);
        if (found.length >= MAX_SEARCH_RESULTS) break;
      }
      sink.setProgress(total, total);
    },
    [chapterTexts, document],
  );

  return (
    <ReaderSearchBox<DocumentSearchHit>
      disabled={!document}
      placeholder={t("Belge içinde ara…")}
      openLabel={t("Belge içinde ara")}
      progressLabel={(scanned, total) => t("{0} / {1} bölüm tarandı…", [scanned, total])}
      onOpen={onOpen}
      run={run}
      onSelect={(hit) => onJump(hit.chapter, hit.offset, hit.endOffset)}
    />
  );
}
