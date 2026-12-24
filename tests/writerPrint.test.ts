import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getWriterExportMargins,
  getWriterPrintPageCss,
} from '../shared/types';

test('printed books use the selected page size and matching margins', () => {
  const a4 = getWriterPrintPageCss('A4');
  assert.match(a4, /size:\s*A4 portrait;/);
  assert.match(a4, /margin:\s*105px 76px 118px 76px;/);

  const a5 = getWriterPrintPageCss('A5');
  assert.match(a5, /size:\s*A5 portrait;/);
  assert.match(a5, /margin:\s*78px 57px 91px 57px;/);

  assert.notEqual(a4, a5);
  assert.deepEqual(getWriterExportMargins('A4'), {
    top: 105,
    bottom: 118,
    left: 76,
    right: 76,
  });
});
