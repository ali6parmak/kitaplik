import * as cheerio from 'cheerio';
import type { Cheerio } from 'cheerio';
import type { AnyNode } from 'domhandler';
import { XMLParser } from 'fast-xml-parser';
import sanitizeHtml from 'sanitize-html';
import type {
  DocumentChapter,
  DocumentTocItem,
  ReflowableDocument,
} from '../../shared/types';
import {
  IMAGE_EXTENSIONS,
  ImportError,
  RASTER_IMAGE_EXTENSIONS,
  ZipFileLookup,
  countWords,
  extensionOf,
  isExternalHref,
  readZipFiles,
  resolveArchivePath,
  splitHref,
  decodeTextBuffer,
  encodeText,
} from './import-utils';
import { ASSETS_DIR, COVER_DIR, storageJoin } from './paths';
import type { AppStorage } from './storage';

const FONT_EXTENSIONS = new Set(['.ttf', '.otf', '.woff', '.woff2']);
const WANTED_EXTENSIONS = new Set([
  '.xhtml',
  '.html',
  '.htm',
  '.opf',
  '.ncx',
  '.xml',
  ...IMAGE_EXTENSIONS,
]);

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
});

const EPUB_SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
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
    'div',
    'span',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'del',
    'ins',
    'blockquote',
    'ul',
    'ol',
    'li',
    'pre',
    'code',
    'table',
    'thead',
    'tbody',
    'tfoot',
    'tr',
    'th',
    'td',
    'caption',
    'figure',
    'figcaption',
    'img',
    'a',
    'sub',
    'sup',
    'small',
    'big',
    'center',
    'dl',
    'dt',
    'dd',
    'mark',
    'abbr',
    'cite',
    'q',
    'kbd',
    'samp',
    'var',
    'ruby',
    'rt',
    'rp',
  ],
  allowedAttributes: {
    '*': ['id', 'style'],
    a: ['href', 'title', 'target', 'rel', 'data-kitaplik-jump', 'data-kitaplik-anchor'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    td: ['colspan', 'rowspan', 'align', 'valign'],
    th: ['colspan', 'rowspan', 'align', 'valign'],
    ol: ['start', 'type'],
    li: ['value'],
  },
  allowedStyles: {
    '*': {
      color: [/^#[0-9a-fA-F]{3,8}$/, /^rgba?\([^)]+\)$/, /^[a-zA-Z]+$/],
      'background-color': [/^#[0-9a-fA-F]{3,8}$/, /^rgba?\([^)]+\)$/, /^[a-zA-Z]+$/],
      'text-align': [/^(?:left|right|center|justify|start|end)$/],
      'font-weight': [/^(?:normal|bold|bolder|lighter|[1-9]00)$/],
      'font-style': [/^(?:normal|italic|oblique)$/],
      'text-decoration': [/^(?:none|underline|line-through|overline)$/],
      'text-indent': [/^-?\d+(?:\.\d+)?(?:px|em|rem|%)$/],
      'margin-left': [/^-?\d+(?:\.\d+)?(?:px|em|rem|%)$/],
      'margin-right': [/^-?\d+(?:\.\d+)?(?:px|em|rem|%)$/],
      'white-space': [/^(?:normal|pre|pre-wrap|pre-line)$/],
      'vertical-align': [/^(?:baseline|sub|super|middle|top|bottom)$/],
    },
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
};

interface ManifestItem {
  id: string;
  path: string;
  mediaType: string;
  properties: string[];
}

interface ChapterFile {
  path: string;
  manifest: ManifestItem;
}

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function textValue(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    return value.map(textValue).filter(Boolean).join(', ');
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if ('#text' in record) return textValue(record['#text']);
  }
  return '';
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function hasDrmProtection(files: ZipFileLookup): void {
  if (files.find('META-INF/rights.xml')) {
    throw new ImportError(
      'Bu EPUB DRM korumalı görünüyor. Yalnızca korumasız EPUB dosyaları destekleniyor.',
    );
  }
  const encryption = files.find('META-INF/encryption.xml');
  if (!encryption) return;
  const text = decodeTextBuffer(encryption);
  const encryptedUris: string[] = [];
  for (const match of text.matchAll(/(?:URI|uri)="([^"]+)"/g)) {
    encryptedUris.push(match[1]);
  }
  const hasContentEncryption = encryptedUris.some((uri) => {
    let value = uri;
    try {
      value = decodeURIComponent(uri);
    } catch {
      // Keep the raw URI.
    }
    const ext = extensionOf(value);
    return !FONT_EXTENSIONS.has(ext) && !value.toLowerCase().endsWith('styles/encryption.css');
  });
  if (hasContentEncryption) {
    throw new ImportError(
      'Bu EPUB içerik şifrelemesiyle korunuyor. Yalnızca korumasız EPUB dosyaları destekleniyor.',
    );
  }
}

function sanitizeSvg(svgText: string): string {
  const $ = cheerio.load(svgText, { xmlMode: true });
  $('script, foreignObject, iframe, object, embed, style').remove();
  $('*').each((_index, element) => {
    const node = $(element);
    const attrs = node.attr() ?? {};
    for (const attr of Object.keys(attrs)) {
      const value = attrs[attr] ?? '';
      if (/^on/i.test(attr)) node.removeAttr(attr);
      else if (
        (attr.toLowerCase() === 'href' || attr.toLowerCase() === 'xlink:href') &&
        /^(?:https?:|data:|javascript:)/i.test(value.trim())
      ) {
        node.removeAttr(attr);
      }
    }
  });
  return $.xml();
}

function resolveTocTarget(
  href: string,
  baseFile: string,
  files: ZipFileLookup,
  chapterByPath: Map<string, number>,
): { chapter: number; anchor: string | null } | null {
  const { pathPart, fragment } = splitHref(href);
  if (!pathPart) return null;
  const resolved = resolveArchivePath(baseFile, pathPart);
  const canonical = files.canonical(resolved);
  if (!canonical) return null;
  const chapter = chapterByPath.get(canonical.toLowerCase());
  if (chapter === undefined) return null;
  return { chapter, anchor: fragment };
}

function parseNavToc(
  files: ZipFileLookup,
  navPath: string,
  chapterByPath: Map<string, number>,
): DocumentTocItem[] {
  const buffer = files.find(navPath);
  if (!buffer) return [];
  const $ = cheerio.load(decodeTextBuffer(buffer));
  const navs = $('nav');
  let tocNav = navs.filter((_index, element) => {
    const node = $(element);
    const type = (node.attr('epub:type') ?? node.attr('type') ?? node.attr('role') ?? '')
      .toLowerCase();
    return type.split(/\s+/).includes('toc') || type === 'doc-toc';
  }).first();
  if (tocNav.length === 0) tocNav = navs.first();
  if (tocNav.length === 0) return [];

  const parseList = (list: Cheerio<AnyNode>): DocumentTocItem[] => {
    const items: DocumentTocItem[] = [];
    list.children('li').each((_index, li) => {
      const liNode = $(li);
      const link = liNode.children('a').first();
      const labelNode = link.length > 0 ? link : liNode.children('span').first();
      const label = cleanText(labelNode.text());
      const href = link.attr('href') ?? '';
      const target = href
        ? resolveTocTarget(href, navPath, files, chapterByPath)
        : null;
      const subList = liNode.children('ol, ul').first();
      const children = subList.length > 0 ? parseList(subList) : [];
      if (target && label) {
        items.push({
          label,
          chapter: target.chapter,
          anchor: target.anchor,
          children,
        });
      } else if (children.length > 0) {
        items.push(...children);
      }
    });
    return items;
  };

  const firstList = tocNav.children('ol, ul').first();
  if (firstList.length > 0) return parseList(firstList);
  // Some EPUB3 nav docs put the list inside a div/wrapper.
  const nestedList = tocNav.find('ol, ul').first();
  return nestedList.length > 0 ? parseList(nestedList) : [];
}

function parseNcxToc(
  files: ZipFileLookup,
  ncxPath: string,
  chapterByPath: Map<string, number>,
): DocumentTocItem[] {
  const buffer = files.find(ncxPath);
  if (!buffer) return [];
  let parsed: Record<string, unknown>;
  try {
    parsed = xmlParser.parse(decodeTextBuffer(buffer)) as Record<string, unknown>;
  } catch {
    return [];
  }
  const ncx = (parsed.ncx ?? {}) as Record<string, unknown>;
  const navMap = (ncx.navMap ?? {}) as Record<string, unknown>;

  const parsePoints = (points: unknown): DocumentTocItem[] => {
    const result: DocumentTocItem[] = [];
    for (const rawPoint of asArray(points)) {
      if (!rawPoint || typeof rawPoint !== 'object') continue;
      const point = rawPoint as Record<string, unknown>;
      const label = cleanText(textValue(point.navLabel));
      const content = (point.content ?? {}) as Record<string, unknown>;
      const src = typeof content['@_src'] === 'string' ? content['@_src'] : '';
      const target = src ? resolveTocTarget(src, ncxPath, files, chapterByPath) : null;
      const children = parsePoints(point.navPoint);
      if (target && label) {
        result.push({
          label,
          chapter: target.chapter,
          anchor: target.anchor,
          children,
        });
      } else if (children.length > 0) {
        result.push(...children);
      }
    }
    return result;
  };

  return parsePoints(navMap.navPoint);
}

function findFirstTocLabelForChapter(
  toc: DocumentTocItem[],
  chapterIndex: number,
): string | null {
  for (const item of toc) {
    if (item.chapter === chapterIndex) return item.label;
    const nested = findFirstTocLabelForChapter(item.children, chapterIndex);
    if (nested) return nested;
  }
  return null;
}

export interface ImportEpubResult {
  title: string;
  author: string;
  coverFile: string | null;
  document: ReflowableDocument;
}

export async function importEpub(input: {
  bytes: Uint8Array;
  bookId: string;
  storage: AppStorage;
  coverDir?: string;
  assetsDir?: string;
}): Promise<ImportEpubResult> {
  const { bookId, storage } = input;
  const coverDir = input.coverDir ?? COVER_DIR;
  const assetsDir = input.assetsDir ?? ASSETS_DIR;
  const buffer = input.bytes;
  if (
    buffer.length < 4 ||
    buffer[0] !== 0x50 ||
    buffer[1] !== 0x4b ||
    (buffer[2] !== 0x03 && buffer[2] !== 0x05)
  ) {
    throw new ImportError('Bu dosya geçerli bir EPUB arşivi değil.');
  }

  let rawFiles: Map<string, Uint8Array>;
  try {
    rawFiles = readZipFiles(
      buffer,
      (name) => WANTED_EXTENSIONS.has(extensionOf(name)),
    );
  } catch (error) {
    throw new ImportError(
      error instanceof Error ? error.message : 'EPUB arşivi okunamadı.',
    );
  }
  const files = new ZipFileLookup(rawFiles);
  hasDrmProtection(files);

  const containerBuffer = files.find('META-INF/container.xml');
  if (!containerBuffer) {
    throw new ImportError('EPUB paket bilgisi (container.xml) bulunamadı.');
  }
  let container: Record<string, unknown>;
  try {
    container = xmlParser.parse(decodeTextBuffer(containerBuffer)) as Record<string, unknown>;
  } catch {
    throw new ImportError('EPUB paket bilgisi okunamadı.');
  }
  const containerDoc = (container.container ?? {}) as Record<string, unknown>;
  const rootfiles = (containerDoc.rootfiles ?? {}) as Record<string, unknown>;
  const rootfileList = asArray(rootfiles.rootfile);
  const opfFullPath = rootfileList
    .map((file) =>
      file && typeof file === 'object'
        ? (file as Record<string, unknown>)['@_full-path']
        : undefined,
    )
    .find((value): value is string => typeof value === 'string' && value.length > 0);
  if (!opfFullPath) {
    throw new ImportError('EPUB paket bilgisi eksik.');
  }
  const opfPath = files.canonical(opfFullPath.replace(/^\/+/, ''));
  const opfBuffer = opfPath ? files.find(opfPath) : null;
  if (!opfPath || !opfBuffer) {
    throw new ImportError('EPUB içerik paketi (OPF) bulunamadı.');
  }

  let parsedOpf: Record<string, unknown>;
  try {
    parsedOpf = xmlParser.parse(decodeTextBuffer(opfBuffer)) as Record<string, unknown>;
  } catch {
    throw new ImportError('EPUB içerik paketi (OPF) okunamadı.');
  }
  const pkg = (parsedOpf.package ?? {}) as Record<string, unknown>;
  if (!pkg || Object.keys(pkg).length === 0) {
    throw new ImportError('EPUB içerik paketi geçersiz.');
  }
  const metadata = (pkg.metadata ?? {}) as Record<string, unknown>;
  const title = cleanText(textValue(metadata.title)).slice(0, 180);
  const author = cleanText(textValue(metadata.creator)).slice(0, 120);

  const manifest = new Map<string, ManifestItem>();
  const manifestNode = (pkg.manifest ?? {}) as Record<string, unknown>;
  for (const rawItem of asArray(manifestNode.item)) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const item = rawItem as Record<string, unknown>;
    const id = typeof item['@_id'] === 'string' ? item['@_id'] : '';
    const href = typeof item['@_href'] === 'string' ? item['@_href'] : '';
    if (!id || !href) continue;
    const rawPath = resolveArchivePath(opfPath, href);
    const canonical = files.canonical(rawPath) ?? rawPath;
    manifest.set(id, {
      id,
      path: canonical,
      mediaType: typeof item['@_media-type'] === 'string' ? item['@_media-type'] : '',
      properties:
        typeof item['@_properties'] === 'string'
          ? item['@_properties'].split(/\s+/).filter(Boolean)
          : [],
    });
  }
  if (manifest.size === 0) {
    throw new ImportError('EPUB içinde okunabilir içerik bulunamadı.');
  }

  const spineNode = (pkg.spine ?? {}) as Record<string, unknown>;
  const spineItems = asArray(spineNode.itemref).filter(
    (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object',
  );
  const linearSpine = spineItems.filter((item) => item['@_linear'] !== 'no');
  const chosenSpine = linearSpine.length > 0 ? linearSpine : spineItems;

  const chapterFiles: ChapterFile[] = [];
  for (const itemref of chosenSpine) {
    const idref = typeof itemref['@_idref'] === 'string' ? itemref['@_idref'] : '';
    const item = manifest.get(idref);
    if (!item) continue;
    const ext = extensionOf(item.path);
    const isHtml =
      ext === '.xhtml' ||
      ext === '.html' ||
      ext === '.htm' ||
      item.mediaType.includes('html');
    if (!isHtml) continue;
    const canonical = files.canonical(item.path);
    if (!canonical || !files.find(canonical)) continue;
    chapterFiles.push({ path: canonical, manifest: item });
  }
  if (chapterFiles.length === 0) {
    throw new ImportError('EPUB içinde okunabilir bölüm bulunamadı.');
  }
  const chapterByPath = new Map<string, number>();
  chapterFiles.forEach((chapter, index) => {
    chapterByPath.set(chapter.path.toLowerCase(), index);
  });

  // Table of contents: EPUB3 nav document first, then EPUB2 NCX.
  let toc: DocumentTocItem[] = [];
  const navItem = [...manifest.values()].find((item) => item.properties.includes('nav'));
  if (navItem) {
    const navPath = files.canonical(navItem.path);
    if (navPath) toc = parseNavToc(files, navPath, chapterByPath);
  }
  if (toc.length === 0) {
    const tocId = typeof spineNode['@_toc'] === 'string' ? spineNode['@_toc'] : '';
    const ncxItem =
      (tocId ? manifest.get(tocId) : undefined) ??
      [...manifest.values()].find(
        (item) => item.mediaType === 'application/x-dtbncx+xml',
      );
    if (ncxItem) {
      const ncxPath = files.canonical(ncxItem.path);
      if (ncxPath) toc = parseNcxToc(files, ncxPath, chapterByPath);
    }
  }

  const assetsDirForBook = storageJoin(assetsDir, bookId);
  const assetNames = new Map<string, string>();
  const pendingAssets: { name: string; data: Uint8Array }[] = [];
  let assetCounter = 0;

  const registerAsset = (archivePath: string, ext: string): string | null => {
    if (!IMAGE_EXTENSIONS.has(ext)) return null;
    const existing = assetNames.get(archivePath);
    if (existing) return existing;
    const data = files.find(archivePath);
    if (!data) return null;
    const assetName = `asset-${String(assetCounter + 1).padStart(4, '0')}${ext}`;
    const output = ext === '.svg' ? encodeText(sanitizeSvg(decodeTextBuffer(data))) : data;
    pendingAssets.push({ name: assetName, data: output });
    assetCounter += 1;
    assetNames.set(archivePath, assetName);
    return assetName;
  };

  const assetUrlPrefix = `/api/books/${encodeURIComponent(bookId)}/assets/`;
  const chapters: DocumentChapter[] = [];
  let totalWords = 0;

  for (let chapterIndex = 0; chapterIndex < chapterFiles.length; chapterIndex += 1) {
    const chapterFile = chapterFiles[chapterIndex];
    const rawBuffer = files.find(chapterFile.path);
    if (!rawBuffer) continue;
    const $ = cheerio.load(decodeTextBuffer(rawBuffer));
    const body = $('body');
    const root: Cheerio<AnyNode> =
      body.length > 0 ? body : $('html').length > 0 ? $('html') : $.root();

    $(
      'script, style, link, meta, iframe, object, embed, form, input, button, select, textarea, audio, video, source, canvas, noscript, template, svg',
    ).remove();

    const headingTitle = cleanText(root.find('h1, h2, h3').first().text()).slice(0, 180);

    root.find('*').each((_index, element) => {
      const node = $(element);
      node.removeAttr('class');
      node.removeAttr('onclick');
      node.removeAttr('onload');
      node.removeAttr('onerror');
    });

    root.find('img').each((_index, element) => {
      const node = $(element);
      const src = (node.attr('src') ?? '').trim();
      if (!src || /^(?:https?:|data:|\/\/)/i.test(src)) {
        node.remove();
        return;
      }
      const resolved = resolveArchivePath(chapterFile.path, src);
      const canonical = files.canonical(resolved);
      if (!canonical) {
        node.remove();
        return;
      }
      const assetName = registerAsset(canonical, extensionOf(canonical));
      if (!assetName) {
        node.remove();
        return;
      }
      node.attr('src', `${assetUrlPrefix}${assetName}`);
      node.removeAttr('srcset');
      node.removeAttr('sizes');
      node.removeAttr('loading');
      node.removeAttr('decoding');
    });

    root.find('a').each((_index, element) => {
      const node = $(element);
      const href = (node.attr('href') ?? '').trim();
      if (!href) {
        node.removeAttr('href');
        return;
      }
      if (isExternalHref(href)) {
        node.attr('target', '_blank');
        node.attr('rel', 'noopener noreferrer');
        return;
      }
      if (/^(?:javascript|data|vbscript):/i.test(href)) {
        node.removeAttr('href');
        return;
      }
      const { pathPart, fragment } = splitHref(href);
      let targetChapter: number | undefined;
      if (!pathPart) {
        targetChapter = chapterIndex;
      } else {
        const resolved = resolveArchivePath(chapterFile.path, pathPart);
        const canonical = files.canonical(resolved);
        if (canonical) targetChapter = chapterByPath.get(canonical.toLowerCase());
      }
      if (targetChapter === undefined) {
        node.removeAttr('href');
        node.removeAttr('target');
        node.removeAttr('rel');
        return;
      }
      node.attr('href', '#');
      node.attr('data-kitaplik-jump', String(targetChapter));
      if (fragment) node.attr('data-kitaplik-anchor', fragment);
      else node.removeAttr('data-kitaplik-anchor');
    });

    const html = sanitizeHtml(root.html() ?? '', EPUB_SANITIZE_OPTIONS);
    const chapterText = cheerio.load(html).text();
    totalWords += countWords(chapterText);
    const tocLabel = findFirstTocLabelForChapter(toc, chapterIndex);
    chapters.push({
      title: headingTitle || tocLabel || `Bölüm ${chapterIndex + 1}`,
      html,
    });
  }

  if (pendingAssets.length > 0) {
    try {
      await storage.mkdir(assetsDirForBook);
      for (const asset of pendingAssets) {
        await storage.writeBytes(
          storageJoin(assetsDirForBook, asset.name),
          asset.data,
        );
      }
    } catch (error) {
      await storage.remove(assetsDirForBook).catch(() => undefined);
      throw error;
    }
  }

  if (chapters.length === 0) {
    throw new ImportError('EPUB içinde okunabilir bölüm bulunamadı.');
  }

  if (toc.length === 0) {
    toc = chapters.map((chapter, index) => ({
      label: chapter.title,
      chapter: index,
      anchor: null,
      children: [],
    }));
  }

  // Cover image: EPUB3 cover-image property, then EPUB2 meta name="cover".
  let coverFile: string | null = null;
  const coverCandidates: ManifestItem[] = [];
  const coverPropertyItem = [...manifest.values()].find((item) =>
    item.properties.includes('cover-image'),
  );
  if (coverPropertyItem) coverCandidates.push(coverPropertyItem);
  const coverMeta = asArray(metadata.meta).find(
    (entry) =>
      entry &&
      typeof entry === 'object' &&
      String((entry as Record<string, unknown>)['@_name'] ?? '').toLowerCase() === 'cover',
  ) as Record<string, unknown> | undefined;
  const coverId = typeof coverMeta?.['@_content'] === 'string' ? coverMeta['@_content'] : '';
  if (coverId) {
    const coverItem = manifest.get(coverId);
    if (coverItem) coverCandidates.push(coverItem);
  }
  for (const candidate of coverCandidates) {
    const canonical = files.canonical(candidate.path);
    if (!canonical) continue;
    const ext = extensionOf(canonical);
    if (!RASTER_IMAGE_EXTENSIONS.has(ext)) continue;
    const data = files.find(canonical);
    if (!data) continue;
    const name = `${bookId}${ext}`;
    await storage.writeBytes(storageJoin(coverDir, name), data);
    coverFile = name;
    break;
  }

  const document: ReflowableDocument = {
    format: 'epub',
    chapters,
    toc,
    wordCount: totalWords,
  };
  return {
    title,
    author,
    coverFile,
    document,
  };
}
