import { splitBionicWord } from './bionic';

const BIONIC_SKIP_SELECTOR =
  'pre, code, kbd, samp, script, style, textarea, svg, math, strong, b, .bionic-lead, [data-bionic="ignore"]';
const BIONIC_WORD_PATTERN = /[\p{L}\p{M}]+/gu;

function collectBionicTextNodes(root: ParentNode): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let node = walker.nextNode();
  while (node) {
    const textNode = node as Text;
    const parent = textNode.parentElement;
    if (
      textNode.data &&
      /[\p{L}\p{M}]/u.test(textNode.data) &&
      !parent?.closest(BIONIC_SKIP_SELECTOR)
    ) {
      textNodes.push(textNode);
    }
    node = walker.nextNode();
  }
  return textNodes;
}

function replaceBionicTextNode(
  textNode: Text,
  createLead: (lead: string) => Node,
): void {
  const text = textNode.data;
  const fragment = document.createDocumentFragment();
  const pattern = new RegExp(BIONIC_WORD_PATTERN.source, 'gu');
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      fragment.appendChild(
        document.createTextNode(text.slice(lastIndex, match.index)),
      );
    }
    const { lead, rest } = splitBionicWord(match[0]);
    fragment.appendChild(createLead(lead));
    if (rest) fragment.appendChild(document.createTextNode(rest));
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
  if (fragment.childNodes.length > 0) textNode.replaceWith(fragment);
}

/**
 * Wrap the opening grapheme share of every prose word in a `.bionic-lead`
 * span. Text content, whitespace and selection offsets stay identical; only
 * the DOM node boundaries change.
 */
export function applyBionicToElement(root: ParentNode): void {
  const textNodes = collectBionicTextNodes(root);
  for (const textNode of textNodes) {
    replaceBionicTextNode(textNode, (lead) => {
      const leadSpan = document.createElement('span');
      leadSpan.className = 'bionic-lead';
      leadSpan.textContent = lead;
      return leadSpan;
    });
  }
}

/**
 * HTML-string variant used before Tiptap loads a read-only written book.
 * The stronger tag survives the editor schema, unlike a custom span class.
 */
export function applyBionicToHtml(html: string): string {
  const container = document.createElement('div');
  container.innerHTML = html;
  for (const textNode of collectBionicTextNodes(container)) {
    replaceBionicTextNode(textNode, (lead) => {
      const strong = document.createElement('strong');
      strong.textContent = lead;
      return strong;
    });
  }
  return container.innerHTML;
}

/** Undo applyBionicToElement and merge the split text nodes back together. */
export function removeBionicFromElement(root: HTMLElement): void {
  const parents = new Set<Node>();
  for (const span of Array.from(root.querySelectorAll('.bionic-lead'))) {
    const parent = span.parentNode;
    if (!parent) continue;
    parents.add(parent);
    parent.replaceChild(
      document.createTextNode(span.textContent ?? ''),
      span,
    );
  }
  for (const parent of parents) parent.normalize();
}
