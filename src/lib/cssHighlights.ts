type HighlightCtor = new (...ranges: Range[]) => unknown;

interface HighlightRegistry {
  set(name: string, highlight: unknown): void;
  delete(name: string): void;
}

export interface HighlightSupport {
  registry: HighlightRegistry;
  Highlight: HighlightCtor;
}

export function getHighlightSupport(): HighlightSupport | null {
  if (typeof window === 'undefined' || typeof CSS === 'undefined') return null;
  const registry = (CSS as unknown as { highlights?: HighlightRegistry }).highlights;
  const Highlight = (window as unknown as { Highlight?: HighlightCtor }).Highlight;
  if (!registry || typeof Highlight !== 'function') return null;
  return { registry, Highlight };
}

/** Build a DOM Range from character offsets in the text nodes of `container`. */
export function rangeFromTextOffsets(
  container: HTMLElement,
  start: number,
  end: number,
): Range | null {
  if (end <= start) return null;
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let position = 0;
  let startNode: Text | null = null;
  let startOffset = 0;
  let endNode: Text | null = null;
  let endOffset = 0;
  let node = walker.nextNode();

  while (node) {
    const text = node as Text;
    const length = text.data.length;
    if (!startNode && start >= position && start <= position + length) {
      startNode = text;
      startOffset = start - position;
    }
    if (end <= position + length) {
      endNode = text;
      endOffset = end - position;
      break;
    }
    position += length;
    node = walker.nextNode();
  }

  if (!startNode || !endNode) return null;
  const range = document.createRange();
  range.setStart(startNode, Math.min(startOffset, startNode.data.length));
  range.setEnd(endNode, Math.min(endOffset, endNode.data.length));
  return range;
}

/** Character offsets of a DOM Selection within `container` text nodes. */
export function textOffsetsFromRange(
  container: HTMLElement,
  range: Range,
): { start: number; end: number } | null {
  if (
    !container.contains(range.startContainer) ||
    !container.contains(range.endContainer)
  ) {
    return null;
  }
  const prefix = document.createRange();
  prefix.setStart(container, 0);
  prefix.setEnd(range.startContainer, range.startOffset);
  const start = prefix.toString().length;
  const end = start + range.toString().length;
  if (end <= start) return null;
  return { start, end };
}
