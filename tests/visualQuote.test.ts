import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FULL_CROP_RECT,
  captionHeightForCrop,
  clampCropRect,
  cropPixelRect,
} from '../src/lib/visualQuote';

test('crop rectangles are clamped to the source image', () => {
  assert.deepEqual(clampCropRect({ x: -2, y: 2, width: 5, height: 5 }), {
    x: 0,
    y: 1,
    width: 1,
    height: 0,
  });
  assert.deepEqual(
    cropPixelRect({ x: 0.25, y: 0.5, width: 0.5, height: 0.5 }, 1000, 2000),
    { x: 250, y: 1000, width: 500, height: 1000 },
  );
  assert.deepEqual(cropPixelRect(FULL_CROP_RECT, 1000, 2000), {
    x: 0,
    y: 0,
    width: 1000,
    height: 2000,
  });
});

test('crop pixel rectangles never fall outside the source bounds', () => {
  const cropped = cropPixelRect(
    { x: 0.999, y: 0.999, width: 0.5, height: 0.5 },
    1000,
    1000,
  );
  assert.ok(cropped.x + cropped.width <= 1000);
  assert.ok(cropped.y + cropped.height <= 1000);
  assert.ok(cropped.width >= 1);
  assert.ok(cropped.height >= 1);
});

test('visual quote caption height scales with crop width within readable bounds', () => {
  assert.equal(captionHeightForCrop(100), 64);
  assert.equal(captionHeightForCrop(600), 69);
  assert.equal(captionHeightForCrop(4000), 150);
});
