import sanitizeHtml from 'sanitize-html';

const colorPatterns = [/^#[0-9a-fA-F]{3,8}$/, /^rgba?\([^)]+\)$/, /^[a-zA-Z]+$/];

export function sanitizeBookContent(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      'p',
      'br',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'strike',
      'h1',
      'h2',
      'h3',
      'h4',
      'blockquote',
      'ul',
      'ol',
      'li',
      'span',
      'pre',
      'code',
      'hr',
      'mark',
    ],
    allowedAttributes: {
      '*': ['style'],
    },
    allowedStyles: {
      '*': {
        color: colorPatterns,
        'background-color': colorPatterns,
        'font-size': [/^\d+(?:\.\d+)?(?:px|em|rem|%)$/],
        'font-family': [/^[\w\s,"'.-]{1,180}$/],
        'text-align': [/^(?:left|right|center|justify)$/],
        'text-decoration': [/^(?:underline|line-through|none)$/],
      },
    },
    allowedSchemes: [],
    allowProtocolRelative: false,
  });
}

export function cleanLine(value: string, maxLength: number): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}
