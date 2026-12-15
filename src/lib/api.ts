import type {
  BookDetail,
  BookMeta,
  BooksResponse,
  CoverColor,
  UploadResult,
} from '../../shared/types';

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
}

export interface UpdateBookPatch {
  title?: string;
  author?: string;
  content?: string;
  coverColor?: CoverColor;
  currentPage?: number;
  pageCount?: number;
}

type JsonRecord = Record<string, unknown>;

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as JsonRecord;
    if (typeof data.error === 'string' && data.error.trim()) return data.error;
  } catch {
    // The response was not JSON; use the generic fallback below.
  }
  return 'Bir şeyler ters gitti. Lütfen tekrar dene.';
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(url, init);
  } catch {
    throw new ApiError(
      'Sunucuya ulaşılamadı. Uygulamanın arka planının çalıştığından emin ol.',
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

export function uploadPdfs(
  files: File[],
  onProgress?: (fraction: number) => void,
): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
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
      reject(new ApiError(data?.error ?? 'PDF yüklenemedi.', xhr.status));
    });

    xhr.addEventListener('error', () => {
      reject(new ApiError('Sunucuya ulaşılamadı. Uygulamanın arka planının çalıştığından emin ol.'));
    });

    xhr.addEventListener('abort', () => {
      reject(new ApiError('Yükleme iptal edildi.'));
    });

    xhr.send(formData);
  });
}

export const api = {
  async listBooks(): Promise<BookMeta[]> {
    const data = await request<BooksResponse>('/api/books');
    return data.books;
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
};

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'Bir şeyler ters gitti. Lütfen tekrar dene.';
}
