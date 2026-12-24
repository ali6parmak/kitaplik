import type {
  AnnotationInput,
  AnnotationPatch,
  BookAnnotation,
  BookDetail,
  BookMeta,
  BookPageSize,
  BooksResponse,
  CoverColor,
  DocumentAnnotationInput,
  DocumentBookmark,
  LibrariesResponse,
  Library,
  LineHeightValue,
  ReflowableDocument,
  UploadResult,
} from '../../shared/types';
import type { GlobalSearchResponse } from '../../shared/search';
import { t, translateRuntimeMessage } from './i18n';


export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number = 0,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface CreateBookInput {
  title: string;
  author: string;
  content: string;
  coverColor: CoverColor;
  libraryId?: string;
  lineHeight?: LineHeightValue;
  paragraphSpacing?: number;
  pageSize?: BookPageSize;
}

export interface UpdateBookPatch {
  title?: string;
  author?: string;
  content?: string;
  coverColor?: CoverColor;
  libraryId?: string;
  lineHeight?: LineHeightValue;
  paragraphSpacing?: number;
  pageSize?: BookPageSize;
  currentPage?: number;
  pageCount?: number;
  bookmarks?: number[];
  favorite?: boolean;
  tags?: string[];
  readingProgress?: number;
  documentBookmarks?: DocumentBookmark[];
}

export interface BackupImportResult {
  ok: boolean;
  books: number;
  libraries: number;
  safetySnapshot?: string;
}

export interface DocumentSource {
  text: string;
  format: 'markdown' | 'txt';
  filename: string;
}

export interface DocumentSourceSaveResult {
  book: BookDetail;
  removedAnnotations: number;
  removedBookmarks: number;
}

type JsonRecord = Record<string, unknown>;

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as JsonRecord;
    if (typeof data.error === 'string' && data.error.trim()) return data.error;
  } catch {
    // The response was not JSON; use the generic fallback below.
  }
  return t("Bir şeyler ters gitti. Lütfen tekrar dene.");
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiError(
      t("Sunucuya ulaşılamadı. Uygulamanın arka planının çalıştığından emin ol."),
    );
  }

  if (!response.ok) {
    throw new ApiError(await readError(response), response.status);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export function uploadFiles(
  files: File[],
  libraryId: string,
  onProgress?: (fraction: number) => void,
): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('libraryId', libraryId);
    for (const file of files) formData.append('files', file, file.name);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/books/upload');
    xhr.responseType = 'json';

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(Math.min(1, event.loaded / event.total));
      }
    });

    xhr.addEventListener('load', () => {
      const data = xhr.response as (UploadResult & { error?: string }) | null;
      if (xhr.status >= 200 && xhr.status < 300 && data && Array.isArray(data.books)) {
        resolve(data);
        return;
      }
      reject(new ApiError(data?.error ?? t("Dosya yüklenemedi."), xhr.status));
    });

    xhr.addEventListener('error', () => {
      reject(new ApiError(t("Sunucuya ulaşılamadı. Uygulamanın arka planının çalıştığından emin ol.")));
    });

    xhr.addEventListener('abort', () => {
      reject(new ApiError(t("Yükleme iptal edildi.")));
    });

    xhr.send(formData);
  });
}

export const api = {
  async listBooks(): Promise<BookMeta[]> {
    const data = await request<BooksResponse>('/api/books');
    return data.books;
  },

  async listLibraries(): Promise<Library[]> {
    const data = await request<LibrariesResponse>('/api/libraries');
    return data.libraries;
  },

  async searchGlobal(query: string): Promise<GlobalSearchResponse> {
    return request<GlobalSearchResponse>(
      `/api/search?q=${encodeURIComponent(query)}`,
    );
  },

  async createLibrary(name: string): Promise<Library> {
    const data = await request<{ library: Library }>(
      '/api/libraries',
      jsonInit('POST', { name }),
    );
    return data.library;
  },

  async renameLibrary(id: string, name: string): Promise<Library> {
    const data = await request<{ library: Library }>(
      `/api/libraries/${encodeURIComponent(id)}`,
      jsonInit('PATCH', { name }),
    );
    return data.library;
  },

  async deleteLibrary(id: string): Promise<void> {
    await request<{ ok: true }>(`/api/libraries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async getBook(id: string): Promise<BookDetail> {
    const data = await request<{ book: BookDetail }>(`/api/books/${encodeURIComponent(id)}`);
    return data.book;
  },

  async createBook(input: CreateBookInput): Promise<BookDetail> {
    const data = await request<{ book: BookDetail }>('/api/books', jsonInit('POST', input));
    return data.book;
  },

  async updateBook(id: string, patch: UpdateBookPatch): Promise<BookDetail> {
    const data = await request<{ book: BookDetail }>(
      `/api/books/${encodeURIComponent(id)}`,
      jsonInit('PATCH', patch),
    );
    return data.book;
  },

  async deleteBook(id: string): Promise<void> {
    await request<{ ok: true }>(`/api/books/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async exportBookPdf(bookId: string): Promise<Blob> {
    const response = await fetch(`/api/books/${encodeURIComponent(bookId)}/export-pdf`, {
      method: 'POST',
    });
    if (!response.ok) {
      throw new ApiError(await readError(response), response.status || 500);
    }
    return response.blob();
  },

  async createAnnotation(
    bookId: string,
    input: AnnotationInput | DocumentAnnotationInput,
  ): Promise<BookAnnotation> {
    const data = await request<{ annotation: BookAnnotation }>(
      `/api/books/${encodeURIComponent(bookId)}/annotations`,
      jsonInit('POST', input),
    );
    return data.annotation;
  },

  async updateAnnotation(
    bookId: string,
    annotationId: string,
    patch: AnnotationPatch,
  ): Promise<BookAnnotation> {
    const data = await request<{ annotation: BookAnnotation }>(
      `/api/books/${encodeURIComponent(bookId)}/annotations/${encodeURIComponent(annotationId)}`,
      jsonInit('PATCH', patch),
    );
    return data.annotation;
  },

  async deleteAnnotation(bookId: string, annotationId: string): Promise<void> {
    await request<{ ok: true }>(
      `/api/books/${encodeURIComponent(bookId)}/annotations/${encodeURIComponent(annotationId)}`,
      { method: 'DELETE' },
    );
  },

  async uploadCover(id: string, blob: Blob): Promise<BookDetail> {
    const data = await request<{ book: BookDetail }>(
      `/api/books/${encodeURIComponent(id)}/cover`,
      {
        method: 'PUT',
        headers: { 'Content-Type': blob.type || 'image/jpeg' },
        body: blob,
      },
    );
    return data.book;
  },

  async getDocument(id: string): Promise<ReflowableDocument> {
    const data = await request<{ document: ReflowableDocument }>(
      `/api/books/${encodeURIComponent(id)}/document`,
    );
    return data.document;
  },

  async getDocumentSource(id: string): Promise<DocumentSource> {
    return request<DocumentSource>(
      `/api/books/${encodeURIComponent(id)}/source`,
    );
  },

  async saveDocumentSource(
    id: string,
    text: string,
    format: 'markdown' | 'txt',
  ): Promise<DocumentSourceSaveResult> {
    return request<DocumentSourceSaveResult>(
      `/api/books/${encodeURIComponent(id)}/source`,
      {
        method: 'PUT',
        headers: {
          'Content-Type':
            format === 'markdown'
              ? 'text/markdown; charset=utf-8'
              : 'text/plain; charset=utf-8',
        },
        body: text,
      },
    );
  },

  async exportBackup(): Promise<Blob> {
    let response: Response;
    try {
      response = await fetch('/api/backup/export');
    } catch {
      throw new ApiError(
        t("Sunucuya ulaşılamadı. Uygulamanın arka planının çalıştığından emin ol."),
      );
    }
    if (!response.ok) {
      throw new ApiError(await readError(response), response.status);
    }
    return response.blob();
  },

  async importBackup(file: File): Promise<BackupImportResult> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    let response: Response;
    try {
      response = await fetch('/api/backup/import', {
        method: 'POST',
        body: formData,
      });
    } catch {
      throw new ApiError(
        t("Sunucuya ulaşılamadı. Uygulamanın arka planının çalıştığından emin ol."),
      );
    }
    const data = (await response.json().catch(() => null)) as
      | (BackupImportResult & { error?: string })
      | null;
    if (!response.ok || !data?.ok) {
      throw new ApiError(data?.error ?? t("Yedek geri yüklenemedi."), response.status);
    }
    return data;
  },
};

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return translateRuntimeMessage(error.message);
  }
  return t("Bir şeyler ters gitti. Lütfen tekrar dene.");
}
