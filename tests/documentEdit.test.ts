import assert from 'node:assert/strict';
import test from 'node:test';
import * as cheerio from 'cheerio';
import { remapAnnotationsForEditedDocument } from '../server/document-edit';
import { buildTextDocument } from '../server/import-document';
import type {
  DocumentAnnotation,
  DocumentChapter,
  ReflowableDocument,
} from '../shared/types';

function chapterText(chapter: DocumentChapter): string {
  const $ = cheerio.load(chapter.html);
  return $('body').length > 0 ? $('body').text() : $.root().text();
}

function makeAnnotation(
  id: string,
  text: string,
  start: number,
  end = start + text.length,
): DocumentAnnotation {
  const now = new Date().toISOString();
  return {
    id,
    chapter: 0,
    start,
    end,
    kind: 'highlight',
    color: 'yellow',
    text,
    note: null,
    createdAt: now,
    updatedAt: now,
  };
}

test('buildTextDocument rejects empty documents and rebuilds chapters', () => {
  assert.throws(
    () =>
      buildTextDocument({
        format: 'txt',
        text: '   \n\n',
        originalFilename: 'bos.txt',
      }),
    /boş görünüyor/,
  );
  const result = buildTextDocument({
    format: 'txt',
    text: 'Birinci paragraf.\n\nİkinci paragraf.',
    originalFilename: 'not.txt',
  });
  assert.equal(result.document.chapters.length, 1);
  assert.match(result.document.chapters[0].html, /Birinci paragraf/);
  assert.match(result.document.chapters[0].html, /İkinci paragraf/);
});

test('remapAnnotationsForEditedDocument relocates surviving quotes and drops stale ones', () => {
  const before = buildTextDocument({
    format: 'txt',
    text: 'Eski giriş.\n\nMerhaba dünya.\n\nSilinecek bölüm.',
    originalFilename: 'not.txt',
  }).document;
  const beforeText = chapterText(before.chapters[0]);
  const keptStart = beforeText.indexOf('Merhaba dünya.');
  const droppedStart = beforeText.indexOf('Silinecek bölüm.');
  assert.ok(keptStart >= 0);
  assert.ok(droppedStart >= 0);

  const after = buildTextDocument({
    format: 'txt',
    text: 'Yeni giriş eklendi.\n\nMerhaba dünya.\n\nTamamen farklı bir son.',
    originalFilename: 'not.txt',
  }).document;
  const result = remapAnnotationsForEditedDocument(
    [
      makeAnnotation('kept', 'Merhaba dünya.', keptStart),
      makeAnnotation('dropped', 'Silinecek bölüm.', droppedStart),
      {
        id: 'pdf-only',
        page: 1,
        kind: 'highlight',
        color: 'yellow',
        text: 'Merhaba dünya.',
        note: null,
        rects: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
    after,
  );
  assert.equal(result.removedAnnotations, 2);
  assert.equal(result.annotations.length, 1);
  const [kept] = result.annotations;
  const afterText = chapterText(after.chapters[0]);
  assert.equal(afterText.slice(kept.start, kept.end), 'Merhaba dünya.');
  assert.ok(kept.start !== keptStart);
});

test('remapAnnotationsForEditedDocument prefers the nearest repeated quote', () => {
  const before = buildTextDocument({
    format: 'txt',
    text: 'Aynı cümle.\n\nOrta bölüm.\n\nAynı cümle.',
    originalFilename: 'not.txt',
  }).document;
  const beforeText = chapterText(before.chapters[0]);
  const firstStart = beforeText.indexOf('Aynı cümle.');
  const secondStart = beforeText.indexOf('Aynı cümle.', firstStart + 1);
  assert.ok(firstStart >= 0 && secondStart > firstStart);

  const after = buildTextDocument({
    format: 'txt',
    text: 'Başlangıç eklendi.\n\nAynı cümle.\n\nOrta bölüm.\n\nAynı cümle.',
    originalFilename: 'not.txt',
  }).document;
  const afterText = chapterText(after.chapters[0]);
  const result = remapAnnotationsForEditedDocument(
    [
      makeAnnotation('first', 'Aynı cümle.', firstStart),
      makeAnnotation('second', 'Aynı cümle.', secondStart),
    ],
    after,
  );
  assert.equal(result.removedAnnotations, 0);
  assert.equal(result.annotations.length, 2);
  const [first, second] = result.annotations;
  assert.notEqual(first.start, second.start);
  assert.equal(afterText.slice(first.start, first.end), 'Aynı cümle.');
  assert.equal(afterText.slice(second.start, second.end), 'Aynı cümle.');
  assert.ok(first.start < second.start);
});

test('remapAnnotationsForEditedDocument keeps a Markdown heading highlight after edits', () => {
  const before: ReflowableDocument = buildTextDocument({
    format: 'markdown',
    text: '# Giriş\n\nİlk cümle burada.\n\n## Sonuç\n\nSon cümle.',
    originalFilename: 'not.md',
  }).document;
  const beforeText = chapterText(before.chapters[0]);
  const start = beforeText.indexOf('İlk cümle burada.');
  assert.ok(start >= 0);
  const after = buildTextDocument({
    format: 'markdown',
    text: '# Giriş\n\nEk bir paragraf.\n\nİlk cümle burada.\n\n## Sonuç\n\nDeğişen son.',
    originalFilename: 'not.md',
  }).document;
  const result = remapAnnotationsForEditedDocument(
    [makeAnnotation('md', 'İlk cümle burada.', start)],
    after,
  );
  assert.equal(result.removedAnnotations, 0);
  const [annotation] = result.annotations;
  assert.equal(chapterText(after.chapters[0]).slice(annotation.start, annotation.end), 'İlk cümle burada.');
});
