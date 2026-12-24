import type {
  AnnotationInput,
  AnnotationPatch,
  BookAnnotation,
  BookDetail,
  BookMeta,
  BooksResponse,
  DocumentAnnotationInput,
  LibrariesResponse,
  Library,
  ReflowableDocument,
  UploadResult,
} from '../../shared/types';
import type { GlobalSearchResponse } from '../../shared/search';
import type {
  BackupImportResult,
  CreateBookInput,
  DocumentSource,
  DocumentSourceSaveResult,
  UpdateBookPatch,
} from '../../shared/api';
import { LocalApiError } from '../core/errors';
import type { LocalCore } from '../core/localApi';
import { t, translateRuntimeMessage } from './i18n';
import { isLocalAppRuntime } from './runtime';


export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number = 0,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type {
  BackupImportResult,
  CreateBookInput,
  DocumentSource,
  DocumentSourceSaveResult,
  UpdateBookPatch,
} from '../../shared/api';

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

async function withLocal<T>(
  operation: (core: LocalCore) => Promise<T>,
): Promise<T> {
  try {
    const core = await (await import('./localBackend')).getLocalBackend();
    return await operation(core);
  } catch (error) {
    if (error instanceof LocalApiError) {
      throw new ApiError(error.message, error.status);
    }
    throw error;
  }
}

function bytesToBlob(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytes.slice().buffer], { type });
}

export function uploadFiles(
  files: File[],
  libraryId: string,
  onProgress?: (fraction: number) => void,
): Promise<UploadResult> {
  if (isLocalAppRuntime()) {
    return (async () => {
      const payload = await Promise.all(
        files.map(async (file) => ({
          name: file.name,
          bytes: new Uint8Array(await file.arrayBuffer()),
        })),
      );
      return withLocal((core) =>
        core.uploadFiles(payload, libraryId, onProgress),
      );
    })();
  }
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
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.listBooks());
    }
    const data = await request<BooksResponse>('/api/books');
    return data.books;
  },

  async listLibraries(): Promise<Library[]> {
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.listLibraries());
    }
    const data = await request<LibrariesResponse>('/api/libraries');
    return data.libraries;
  },

  async searchGlobal(query: string): Promise<GlobalSearchResponse> {
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.searchGlobal(query));
    }
    return request<GlobalSearchResponse>(
      `/api/search?q=${encodeURIComponent(query)}`,
    );
  },

  async createLibrary(name: string): Promise<Library> {
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.createLibrary(name));
    }
    const data = await request<{ library: Library }>(
      '/api/libraries',
      jsonInit('POST', { name }),
    );
    return data.library;
  },

  async renameLibrary(id: string, name: string): Promise<Library> {
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.renameLibrary(id, name));
    }
    const data = await request<{ library: Library }>(
      `/api/libraries/${encodeURIComponent(id)}`,
      jsonInit('PATCH', { name }),
    );
    return data.library;
  },

  async deleteLibrary(id: string): Promise<void> {
    if (isLocalAppRuntime()) {
      await withLocal((core) => core.deleteLibrary(id));
      return;
    }
    await request<{ ok: true }>(`/api/libraries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async getBook(id: string): Promise<BookDetail> {
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.getBook(id));
    }
    const data = await request<{ book: BookDetail }>(`/api/books/${encodeURIComponent(id)}`);
    return data.book;
  },

  async createBook(input: CreateBookInput): Promise<BookDetail> {
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.createBook(input));
    }
    const data = await request<{ book: BookDetail }>('/api/books', jsonInit('POST', input));
    return data.book;
  },

  async updateBook(id: string, patch: UpdateBookPatch): Promise<BookDetail> {
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.updateBook(id, patch));
    }
    const data = await request<{ book: BookDetail }>(
      `/api/books/${encodeURIComponent(id)}`,
      jsonInit('PATCH', patch),
    );
    return data.book;
  },

  async deleteBook(id: string): Promise<void> {
    if (isLocalAppRuntime()) {
      await withLocal((core) => core.deleteBook(id));
      return;
    }
    await request<{ ok: true }>(`/api/books/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async exportBookPdf(bookId: string): Promise<Blob> {
    if (isLocalAppRuntime()) {
      return withLocal(async (core) =>
        bytesToBlob(await core.exportBookPdf(bookId), 'application/pdf'),
      );
    }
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
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.createAnnotation(bookId, input));
    }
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
    if (isLocalAppRuntime()) {
      return withLocal((core) =>
        core.updateAnnotation(bookId, annotationId, patch),
      );
    }
    const data = await request<{ annotation: BookAnnotation }>(
      `/api/books/${encodeURIComponent(bookId)}/annotations/${encodeURIComponent(annotationId)}`,
      jsonInit('PATCH', patch),
    );
    return data.annotation;
  },

  async deleteAnnotation(bookId: string, annotationId: string): Promise<void> {
    if (isLocalAppRuntime()) {
      await withLocal((core) => core.deleteAnnotation(bookId, annotationId));
      return;
    }
    await request<{ ok: true }>(
      `/api/books/${encodeURIComponent(bookId)}/annotations/${encodeURIComponent(annotationId)}`,
      { method: 'DELETE' },
    );
  },

  async uploadCover(id: string, blob: Blob): Promise<BookDetail> {
    if (isLocalAppRuntime()) {
      return withLocal(async (core) => {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        return core.uploadCover(id, bytes);
      });
    }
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
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.getDocument(id));
    }
    const data = await request<{ document: ReflowableDocument }>(
      `/api/books/${encodeURIComponent(id)}/document`,
    );
    return data.document;
  },

  async getDocumentSource(id: string): Promise<DocumentSource> {
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.getDocumentSource(id));
    }
    return request<DocumentSource>(
      `/api/books/${encodeURIComponent(id)}/source`,
    );
  },

  async saveDocumentSource(
    id: string,
    text: string,
    format: 'markdown' | 'txt',
  ): Promise<DocumentSourceSaveResult> {
    if (isLocalAppRuntime()) {
      return withLocal((core) => core.saveDocumentSource(id, text));
    }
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
    if (isLocalAppRuntime()) {
      return withLocal(async (core) =>
        bytesToBlob(await core.exportBackup(), 'application/zip'),
      );
    }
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
    if (isLocalAppRuntime()) {
      return withLocal(async (core) => {
        const bytes = new Uint8Array(await file.arrayBuffer());
        return core.importBackup({ name: file.name, bytes });
      });
    }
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

  /**
   * Persist a final reading-position patch from pagehide/unmount handlers.
   * Web mode keeps the request alive; Tauri mode awaits the local write.
   */
  async flushBookPatch(id: string, patch: UpdateBookPatch): Promise<void> {
    if (isLocalAppRuntime()) {
      await withLocal((core) => core.updateBook(id, patch).then(() => undefined));
      return;
    }
    try {
      await fetch(`/api/books/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
        keepalive: true,
      });
    } catch {
      // Best effort while the page is being unloaded.
    }
  },
};

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return translateRuntimeMessage(error.message);
  }
  return t("Bir şeyler ters gitti. Lütfen tekrar dene.");
}
