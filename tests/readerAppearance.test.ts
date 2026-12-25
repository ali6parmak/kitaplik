import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_READER_TYPOGRAPHY,
  NIGHT_PALETTE,
  SEPIA_PALETTE,
  normalizeReaderTypographySettings,
  parseColorToRgb,
  recolorPdfImageData,
  readerFontFamilyCss,
  readerFontScale,
  readerLineHeight,
  readerMeasureWidth,
  resolveReaderAppearanceAccents,
  resolveReaderAppearancePalette,
} from '../shared/readerAppearance';

test('parseColorToRgb understands hex and rgb theme tokens', () => {
  assert.deepEqual(parseColorToRgb('#fff'), [255, 255, 255]);
  assert.deepEqual(parseColorToRgb('#182a35'), [24, 42, 53]);
  assert.deepEqual(parseColorToRgb('#fffdf8ff'), [255, 253, 248]);
  assert.deepEqual(parseColorToRgb('rgb(24, 42, 53)'), [24, 42, 53]);
  assert.deepEqual(parseColorToRgb('rgba(24, 42, 53, 0.7)'), [24, 42, 53]);
  assert.equal(parseColorToRgb('not-a-colour'), null);
});

test('resolveReaderAppearancePalette selects fixed, theme and fallback colours', () => {
  const sepia = resolveReaderAppearancePalette('sepia', {
    paper: '#ffffff',
    ink: '#000000',
  });
  assert.equal(sepia.paper, SEPIA_PALETTE.paper);
  assert.equal(sepia.ink, SEPIA_PALETTE.ink);
  assert.deepEqual(sepia.paperRgb, [242, 228, 201]);

  const night = resolveReaderAppearancePalette('night', {
    paper: '#ffffff',
    ink: '#000000',
  });
  assert.equal(night.paper, NIGHT_PALETTE.paper);
  assert.equal(night.ink, NIGHT_PALETTE.ink);

  const theme = resolveReaderAppearancePalette('theme', {
    paper: '#182a35',
    ink: '#e7f0f4',
  });
  assert.equal(theme.paper, '#182a35');
  assert.equal(theme.ink, '#e7f0f4');
  assert.deepEqual(theme.paperRgb, [24, 42, 53]);
  assert.deepEqual(theme.inkRgb, [231, 240, 244]);

  const fallback = resolveReaderAppearancePalette('theme', {
    paper: 'invalid',
    ink: 'invalid',
  });
  assert.equal(fallback.paper, '#fffdf8');
  assert.equal(fallback.ink, '#2c2218');
});

test('recolorPdfImageData remaps paper and ink while preserving coloured pixels on transparent pages', () => {
  const pixels = new Uint8ClampedArray(16 * 4);
  const setPixel = (x: number, r: number, g: number, b: number) => {
    pixels.set([r, g, b, 255], x * 4);
  };
  setPixel(0, 255, 255, 255); // paper
  setPixel(1, 0, 0, 0); // ink
  setPixel(2, 220, 50, 40); // saturated illustration/red
  setPixel(14, 12, 120, 220); // saturated blue link

  recolorPdfImageData(pixels, {
    strength: 1,
    paperRgb: SEPIA_PALETTE_RGB_PAPER,
    inkRgb: SEPIA_PALETTE_RGB_INK,
    width: 16,
    height: 1,
  });

  assert.deepEqual(Array.from(pixels.slice(0, 4)), [242, 228, 201, 255]);
  assert.deepEqual(Array.from(pixels.slice(4, 8)), [58, 42, 28, 255]);
  assert.deepEqual(Array.from(pixels.slice(8, 12)), [220, 50, 40, 255]);
  assert.deepEqual(Array.from(pixels.slice(56, 60)), [12, 120, 220, 255]);
});

const SEPIA_PALETTE_RGB_PAPER: [number, number, number] = [242, 228, 201];
const SEPIA_PALETTE_RGB_INK: [number, number, number] = [58, 42, 28];

test('recolorPdfImageData maps neutral midtones and honours strength', () => {
  const pixels = new Uint8ClampedArray([
    128, 128, 128, 255,
    255, 255, 255, 255,
  ]);
  recolorPdfImageData(pixels, {
    strength: 1,
    paperRgb: SEPIA_PALETTE_RGB_PAPER,
    inkRgb: SEPIA_PALETTE_RGB_INK,
    width: 2,
    height: 1,
  });
  assert.ok(pixels[0] > 58 && pixels[0] < 242);
  assert.ok(pixels[1] > 42 && pixels[1] < 228);
  assert.ok(pixels[2] > 28 && pixels[2] < 201);
  assert.equal(pixels[3], 255);

  const softer = new Uint8ClampedArray([255, 255, 255, 255]);
  recolorPdfImageData(softer, {
    strength: 0.55,
    paperRgb: SEPIA_PALETTE_RGB_PAPER,
    inkRgb: SEPIA_PALETTE_RGB_INK,
    width: 1,
    height: 1,
  });
  assert.deepEqual(Array.from(softer), [248, 240, 225, 255]);

  const untouched = new Uint8ClampedArray([255, 255, 255, 255]);
  recolorPdfImageData(untouched, {
    strength: 0,
    paperRgb: SEPIA_PALETTE_RGB_PAPER,
    inkRgb: SEPIA_PALETTE_RGB_INK,
    width: 1,
    height: 1,
  });
  assert.deepEqual(Array.from(untouched), [255, 255, 255, 255]);
});

test('recolorPdfImageData turns transparent page pixels into the target paper', () => {
  const pixels = new Uint8ClampedArray([0, 0, 0, 0]);
  recolorPdfImageData(pixels, {
    strength: 1,
    paperRgb: SEPIA_PALETTE_RGB_PAPER,
    inkRgb: SEPIA_PALETTE_RGB_INK,
    width: 1,
    height: 1,
  });
  assert.deepEqual(Array.from(pixels), [242, 228, 201, 255]);
});

test('recolorPdfImageData maps warm dark text as neutral ink', () => {
  const pixels = new Uint8ClampedArray([36, 32, 25, 255, 255, 255, 255, 255]);
  recolorPdfImageData(pixels, {
    strength: 1,
    paperRgb: [24, 26, 31],
    inkRgb: [217, 221, 227],
    width: 2,
    height: 1,
  });
  assert.ok(pixels[0] > 150);
  assert.ok(pixels[1] > 150);
  assert.ok(pixels[2] > 150);
  assert.deepEqual(Array.from(pixels.slice(4, 8)), [24, 26, 31, 255]);
});

test('sparse coloured text on an opaque white page is adapted to the theme paper', () => {
  const width = 21;
  const pixels = new Uint8ClampedArray(width * 4).fill(255);
  pixels.set([30, 80, 180, 255], 10 * 4);
  recolorPdfImageData(pixels, {
    strength: 1,
    paperRgb: [24, 26, 31],
    inkRgb: [217, 221, 227],
    width,
    height: 1,
  });
  assert.deepEqual(Array.from(pixels.slice(9 * 4, 9 * 4 + 4)), [
    24, 26, 31, 255,
  ]);
  assert.deepEqual(Array.from(pixels.slice(10 * 4, 10 * 4 + 4)), [
    113, 167, 255, 255,
  ]);
  assert.deepEqual(Array.from(pixels.slice(11 * 4, 11 * 4 + 4)), [
    24, 26, 31, 255,
  ]);
});

test('subpixel text antialiasing fringes are remapped as neutral ink', () => {
  const pixels = new Uint8ClampedArray(32 * 4).fill(255);
  // Adjacent complementary LCD edge colours: orange on one side of a glyph
  // stroke and blue on the other.
  pixels.set([255, 180, 80, 255], 10 * 4);
  pixels.set([80, 180, 255, 255], 11 * 4);
  recolorPdfImageData(pixels, {
    strength: 1,
    paperRgb: SEPIA_PALETTE_RGB_PAPER,
    inkRgb: SEPIA_PALETTE_RGB_INK,
    width: 32,
    height: 1,
  });

  const neutral = (r: number, g: number, b: number) => {
    const level = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
    const channel = (ink: number, paper: number) =>
      Math.round(ink + (paper - ink) * (level / 255));
    return [channel(58, 242), channel(42, 228), channel(28, 201), 255];
  };
  assert.deepEqual(Array.from(pixels.slice(10 * 4, 10 * 4 + 4)), neutral(255, 180, 80));
  assert.deepEqual(Array.from(pixels.slice(11 * 4, 11 * 4 + 4)), neutral(80, 180, 255));
  assert.deepEqual(Array.from(pixels.slice(0, 4)), [242, 228, 201, 255]);
});

test('translucent coloured PDF text blends over theme paper, not white', () => {
  const width = 32;
  const pixels = new Uint8ClampedArray(width * 4);
  const paper = [26, 35, 72];
  const color = [200, 40, 160];
  pixels.set([...color, 255], 10 * 4);
  pixels.set([...color, 128], 11 * 4);
  recolorPdfImageData(pixels, {
    strength: 1,
    paperRgb: paper as [number, number, number],
    inkRgb: [233, 232, 255],
    width,
    height: 1,
  });
  const blend = (channel: number) =>
    Math.round(channel * (128 / 255) + paper[0] * (1 - 128 / 255));
  const blendGreen = (channel: number) =>
    Math.round(channel * (128 / 255) + paper[1] * (1 - 128 / 255));
  const blendBlue = (channel: number) =>
    Math.round(channel * (128 / 255) + paper[2] * (1 - 128 / 255));
  assert.deepEqual(Array.from(pixels.slice(10 * 4, 10 * 4 + 4)), [
    ...color,
    255,
  ]);
  assert.deepEqual(Array.from(pixels.slice(11 * 4, 11 * 4 + 4)), [
    blend(200),
    blendGreen(40),
    blendBlue(160),
    255,
  ]);
  assert.deepEqual(Array.from(pixels.slice(0, 4)), [...paper, 255]);
});

test('soft dark palettes keep readable contrast instead of collapsing to grey', () => {
  const pixels = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
  recolorPdfImageData(pixels, {
    strength: 0.55,
    paperRgb: [24, 26, 31],
    inkRgb: [217, 221, 227],
    width: 2,
    height: 1,
  });
  assert.ok(pixels[0] > 24 && pixels[0] < 100);
  assert.ok(pixels[4] > 150 && pixels[4] < 217);
  assert.ok(pixels[4] - pixels[0] > 100);
});

test('recolorPdfImageData leaves colour-dominated pages untouched', () => {
  const pixels = new Uint8ClampedArray(8 * 8 * 4);
  for (let index = 0; index < pixels.length; index += 4) {
    pixels[index] = 220;
    pixels[index + 1] = 50;
    pixels[index + 2] = 40;
    pixels[index + 3] = 255;
  }
  const before = Array.from(pixels);
  const applied = recolorPdfImageData(pixels, {
    strength: 1,
    paperRgb: SEPIA_PALETTE_RGB_PAPER,
    inkRgb: SEPIA_PALETTE_RGB_INK,
    width: 8,
    height: 8,
  });
  assert.equal(applied, false);
  assert.deepEqual(Array.from(pixels), before);
});

test('recolorPdfImageData protects neutral pixels inside coloured regions', () => {
  const width = 64;
  const height = 64;
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  const setPixel = (x: number, y: number, r: number, g: number, b: number) => {
    const index = (y * width + x) * 4;
    pixels[index] = r;
    pixels[index + 1] = g;
    pixels[index + 2] = b;
    pixels[index + 3] = 255;
  };
  // Top-left 16×16 colour block with a small white "text" block inside it.
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const insideLabel = x >= 6 && x <= 9 && y >= 6 && y <= 9;
      if (!insideLabel) setPixel(x, y, 40, 110, 180);
    }
  }

  const applied = recolorPdfImageData(pixels, {
    strength: 1,
    paperRgb: SEPIA_PALETTE_RGB_PAPER,
    inkRgb: SEPIA_PALETTE_RGB_INK,
    width,
    height,
  });
  assert.equal(applied, true);

  const whiteIndex = (7 * width + 7) * 4;
  assert.deepEqual(Array.from(pixels.slice(whiteIndex, whiteIndex + 4)), [
    255, 255, 255, 255,
  ]);
  const pageIndex = (40 * width + 40) * 4;
  assert.deepEqual(Array.from(pixels.slice(pageIndex, pageIndex + 4)), [
    242, 228, 201, 255,
 ]);
});

test('colour protection distinguishes artwork from dense coloured text', () => {
  const width = 100;
  const height = 50;
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  const setPixel = (x: number, y: number, r: number, g: number, b: number) => {
    const index = (y * width + x) * 4;
    pixels[index] = r;
    pixels[index + 1] = g;
    pixels[index + 2] = b;
    pixels[index + 3] = 255;
  };
  // A small, dense 10×10 colour glyph fragment with a white counter.
  for (let y = 20; y < 30; y += 1) {
    for (let x = 5; x < 15; x += 1) {
      const hole = x >= 9 && x <= 10 && y >= 24 && y <= 25;
      if (!hole) setPixel(x, y, 40, 110, 180);
    }
  }
  // A larger 24×24 artwork block whose white label must stay white.
  for (let y = 13; y < 37; y += 1) {
    for (let x = 60; x < 84; x += 1) {
      const label = x >= 70 && x <= 73 && y >= 23 && y <= 26;
      if (!label) setPixel(x, y, 40, 110, 180);
    }
  }

  recolorPdfImageData(pixels, {
    strength: 1,
    paperRgb: SEPIA_PALETTE_RGB_PAPER,
    inkRgb: SEPIA_PALETTE_RGB_INK,
    width,
    height,
  });

  const holeIndex = (24 * width + 9) * 4;
  assert.deepEqual(Array.from(pixels.slice(holeIndex, holeIndex + 4)), [
    ...SEPIA_PALETTE_RGB_PAPER,
    255,
  ]);
  const labelIndex = (23 * width + 70) * 4;
  assert.deepEqual(Array.from(pixels.slice(labelIndex, labelIndex + 4)), [
    255, 255, 255, 255,
  ]);
});

test('reader typography settings normalise invalid values to defaults', () => {
  assert.deepEqual(normalizeReaderTypographySettings(null), DEFAULT_READER_TYPOGRAPHY);
  assert.deepEqual(
    normalizeReaderTypographySettings({
      fontFamily: 'sans',
      fontSize: 'large',
      lineHeight: 'relaxed',
      measure: 'wide',
      bionicReading: true,
    }),
    {
      fontFamily: 'sans',
      fontSize: 'large',
      lineHeight: 'relaxed',
      measure: 'wide',
      bionicReading: true,
    },
  );
  assert.deepEqual(
    normalizeReaderTypographySettings({
      fontFamily: 'comic-sans',
      fontSize: 'huge',
      lineHeight: 'double',
      measure: 'ultra',
    }),
    DEFAULT_READER_TYPOGRAPHY,
  );
});

test('reader typography helpers resolve the chosen styles', () => {
  assert.equal(readerFontFamilyCss('serif'), 'var(--font-serif)');
  assert.equal(readerFontFamilyCss('sans'), 'var(--font-ui)');
  assert.equal(readerFontFamilyCss('editorial'), 'var(--font-display)');
  assert.equal(readerFontScale('small'), 0.9);
  assert.equal(readerFontScale('xlarge'), 1.28);
  assert.equal(readerLineHeight('compact'), 1.55);
  assert.equal(readerLineHeight('relaxed'), 1.9);
  assert.equal(readerMeasureWidth('narrow'), 620);
  assert.equal(readerMeasureWidth('wide'), 940);
});

test('appearance accents are only supplied for non-theme palettes', () => {
  assert.equal(resolveReaderAppearanceAccents('theme'), null);
  assert.ok(resolveReaderAppearanceAccents('original')?.link);
  assert.ok(resolveReaderAppearanceAccents('sepia')?.gold);
  assert.ok(resolveReaderAppearanceAccents('night')?.terracotta);
});
