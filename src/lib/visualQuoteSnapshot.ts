export function snapshotCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const snapshot = document.createElement('canvas');
  snapshot.width = source.width;
  snapshot.height = source.height;
  const context = snapshot.getContext('2d');
  if (context) context.drawImage(source, 0, 0);
  return snapshot;
}

export function snapshotImage(image: HTMLImageElement): HTMLCanvasElement | null {
  if (!image.complete || image.naturalWidth === 0 || image.naturalHeight === 0) {
    return null;
  }
  const snapshot = document.createElement('canvas');
  snapshot.width = image.naturalWidth;
  snapshot.height = image.naturalHeight;
  const context = snapshot.getContext('2d');
  if (!context) return null;
  context.drawImage(image, 0, 0);
  return snapshot;
}
