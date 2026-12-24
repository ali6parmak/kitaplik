export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const FULL_CROP_RECT: CropRect = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
};

export interface VisualQuoteTrigger {
  current: (() => void) | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampCropRect(rect: CropRect): CropRect {
  const x = clamp(rect.x, 0, 1);
  const y = clamp(rect.y, 0, 1);
  const width = clamp(rect.width, 0, 1 - x);
  const height = clamp(rect.height, 0, 1 - y);
  return { x, y, width, height };
}

export function cropPixelRect(
  rect: CropRect,
  sourceWidth: number,
  sourceHeight: number,
): { x: number; y: number; width: number; height: number } {
  const safeWidth = Math.max(1, Math.floor(sourceWidth));
  const safeHeight = Math.max(1, Math.floor(sourceHeight));
  const normalized = clampCropRect(rect);
  const x = clamp(Math.round(normalized.x * safeWidth), 0, safeWidth - 1);
  const y = clamp(Math.round(normalized.y * safeHeight), 0, safeHeight - 1);
  const width = clamp(
    Math.round(normalized.width * safeWidth),
    1,
    safeWidth - x,
  );
  const height = clamp(
    Math.round(normalized.height * safeHeight),
    1,
    safeHeight - y,
  );
  return { x, y, width, height };
}

export function captionHeightForCrop(cropWidth: number): number {
  return Math.max(64, Math.min(150, Math.round(cropWidth * 0.115)));
}
