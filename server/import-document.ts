import path from 'node:path';
import { readFileSync } from 'node:fs';
import * as cheerio from 'cheerio';
import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';
import type {
  DocumentTocItem,
  ReflowableDocument,
} from '../shared/types';
import {
  ImportError,
  countWords,
  decodeTextBuffer,
  escapeHtml,
} from './import-utils';

const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
});

markdown.renderer.rules.image = (tokens, idx) => {
  const alt = (tokens[idx].content ?? '').replace(/\s+/g, ' ').trim();
  return alt ? escapeHtml(`[Görsel: ${alt}]`) : '';
};

const MARKDOWN_SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'p',
    'br',
    'hr',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'del',
    'blockquote',
    'ul',
    'ol',
    'li',
    'pre',
    'code',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'a',
    'span',
    'sup',
    'sub',
  ],
  allowedAttributes: {
    '*': ['id'],
    a: [
      'href',
      'title',
      'target',
      'rel',
      'data-kitaplik-jump',
      'data-kitaplik-anchor',
    ],
    th: ['colspan', 'rowspan', 'align'],
    td: ['colspan', 'rowspan', 'align'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => {
      const href = attribs.href ?? '';
      if (/^https?:/i.test(href)) {
        return {
          tagName,
          attribs: { ...attribs, target: '_blank', rel: 'noopener noreferrer' },
        };
      }
      return { tagName, attribs };
    },
  },
};

function filenameTitle(originalFilename: string): string {
  return (
    path
      .basename(originalFilename, path.extname(originalFilename))
      .replace(/[_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Belge'
  );
}

function splitFrontmatter(text: string): {
  body: string;
  meta: Record<string, string>;
} {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) return { body: text, meta: {} };
  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLocaleLowerCase('en-US');
    if (key !== 'title' && key !== 'author') continue;
    const value = line
      .slice(colon + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
    if (value) meta[key] = value;
  }
  return { body: text.slice(match[0].length), meta };
}

function slugifyHeading(text: string, used: Map<string, number>): string {
  const base =
    text
      .toLocaleLowerCase('tr-TR')
      .replace(/ı/g, 'i')
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'bolum';
  const count = used.get(base) ?? 0;
  used.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

function buildTocFromHeadings(
  headings: { level: number; label: string; anchor: string }[],
): DocumentTocItem[] {
  const roots: DocumentTocItem[] = [];
  const stack: { level: number; item: DocumentTocItem }[] = [];
  for (const heading of headings) {
    while (stack.length > 0 && stack[stack.length - 1].level >= heading.level) {
      stack.pop();
    }
    const item: DocumentTocItem = {
      label: heading.label,
      chapter: 0,
      anchor: heading.anchor,
      children: [],
    };
    if (stack.length > 0) stack[stack.length - 1].item.children.push(item);
    else roots.push(item);
    stack.push({ level: heading.level, item });
  }
  return roots;
}

function parseMarkdown(text: string, originalFilename: string): {
  title: string;
  author: string;
  document: ReflowableDocument;
} {
  const { body, meta } = splitFrontmatter(text);
  const rawHtml = markdown.render(body);
  const $ = cheerio.load(rawHtml, null, false);
  const used = new Map<string, number>();
  const headings: { level: number; label: string; anchor: string }[] = [];

  $('h1, h2, h3, h4, h5, h6').each((_index, element) => {
    const node = $(element);
    const label = node.text().replace(/\s+/g, ' ').trim();
    if (!label) return;
    const anchor = slugifyHeading(label, used);
    node.attr('id', anchor);
    headings.push({
      level: Number.parseInt(element.tagName.slice(1), 10) || 1,
      label,
      anchor,
    });
  });

  $('a').each((_index, element) => {
    const node = $(element);
    const href = (node.attr('href') ?? '').trim();
    if (!href) {
      node.removeAttr('href');
      return;
    }
    if (href.startsWith('#')) {
      let anchor = href.slice(1);
      try {
        anchor = decodeURIComponent(anchor);
      } catch {
        // Keep the raw anchor when it is not valid percent-encoding.
      }
      node.attr('href', '#');
      node.attr('data-kitaplik-jump', '0');
      if (anchor) node.attr('data-kitaplik-anchor', anchor);
      else node.removeAttr('data-kitaplik-anchor');
      return;
    }
    if (/^https?:/i.test(href)) {
      node.attr('target', '_blank');
      node.attr('rel', 'noopener noreferrer');
      return;
    }
    if (/^mailto:/i.test(href)) return;
    // Relative files and unknown schemes are not navigable inside a reader.
    node.removeAttr('href');
  });

  const html = sanitizeHtml($.html(), MARKDOWN_SANITIZE_OPTIONS);
  const plainText = cheerio.load(html).text();
  const title = (
    meta.title ||
    headings.find((heading) => heading.level === 1)?.label ||
    filenameTitle(originalFilename)
  ).slice(0, 180);
  const author = (meta.author || '').slice(0, 120);
  const toc = buildTocFromHeadings(headings);

  return {
    title,
    author,
    document: {
      format: 'markdown',
      chapters: [{ title, html }],
      toc,
      wordCount: countWords(plainText),
    },
  };
}

function parseTxt(text: string, originalFilename: string): {
  title: string;
  author: string;
  document: ReflowableDocument;
} {
  const title = filenameTitle(originalFilename).slice(0, 180);
  const normalized = text.replace(/\r\n?/g, '\n').replace(/\u0000/g, '');
  const blocks = normalized
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);
  const html = blocks
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('\n');

  return {
    title,
    author: '',
    document: {
      format: 'txt',
      chapters: [{ title, html }],
      toc: [],
      wordCount: countWords(normalized),
    },
  };
}

export function buildTextDocument(input: {
  format: 'markdown' | 'txt';
  text: string;
  originalFilename: string;
}): {
  title: string;
  author: string;
  document: ReflowableDocument;
} {
  if (!input.text.trim()) {
    throw new ImportError('Bu dosya boş görünüyor.');
  }
  return input.format === 'markdown'
    ? parseMarkdown(input.text, input.originalFilename)
    : parseTxt(input.text, input.originalFilename);
}

export function importTextDocument(input: {
  format: 'markdown' | 'txt';
  filePath: string;
  originalFilename: string;
}): {
  title: string;
  author: string;
  document: ReflowableDocument;
} {
  const buffer = readFileSync(input.filePath);
  return buildTextDocument({
    format: input.format,
    text: decodeTextBuffer(buffer),
    originalFilename: input.originalFilename,
  });
}
