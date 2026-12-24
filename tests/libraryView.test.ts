import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LIBRARY_VIEW_SETTINGS,
  columnsForWidth,
  normalizeLibraryViewSettings,
} from '../src/lib/libraryView';

test('library view settings normalise invalid values to the shelf defaults', () => {
  assert.deepEqual(normalizeLibraryViewSettings(null), DEFAULT_LIBRARY_VIEW_SETTINGS);
  assert.deepEqual(
    normalizeLibraryViewSettings({
      viewMode: 'grid',
      density: 'comfortable',
    }),
    { viewMode: 'grid', density: 'comfortable' },
  );
  assert.deepEqual(
    normalizeLibraryViewSettings({
      viewMode: 'mosaic',
      density: 'tiny',
    }),
    DEFAULT_LIBRARY_VIEW_SETTINGS,
  );
});

test('library columns adapt to view mode, density and container width', () => {
  assert.equal(columnsForWidth(1280, 'shelf', 'normal'), 6);
  assert.equal(columnsForWidth(1280, 'shelf', 'compact'), 8);
  assert.equal(columnsForWidth(1280, 'shelf', 'comfortable'), 5);
  assert.equal(columnsForWidth(700, 'shelf', 'normal'), 3);
  assert.equal(columnsForWidth(700, 'shelf', 'compact'), 5);
  assert.equal(columnsForWidth(340, 'grid', 'compact'), 2);
  assert.equal(columnsForWidth(1280, 'list', 'compact'), 1);
});
