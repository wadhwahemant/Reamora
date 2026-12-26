import { apiFetch } from "@/lib/api/client";
import { isDevPreviewSession } from "@/lib/dev-preview-session";
import { mockBooks } from "@/mocks";

export type CatalogueStatusValue = "DRAFT" | "PUBLISHED" | "UNPUBLISHED";

export interface CatalogueBookItem {
  id: string;
  title: string;
  author: string | null;
  description: string | null;
  language: string;
  coverUrl: string | null;
  fileName: string;
  format: "EPUB" | "PDF" | "TXT";
  fileSize: number;
  totalPages: number | null;
  processingStatus: string;
  processingError: string | null;
  source: "PERSONAL" | "CATALOGUE";
  catalogueStatus: CatalogueStatusValue | null;
  genre: string | null;
  tags: string[];
  sourceName: string | null;
  sourceUrl: string | null;
  licenseInfo: string | null;
  isFeatured: boolean;
  publishedAt: string | null;
  accessTier: "FREE" | "PREMIUM";
  segmentCount: number;
  chapterCount: number;
  readerCount: number;
  inMyLibrary: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCatalogueOverview {
  totalCatalogueBooks: number;
  publishedBooks: number;
  draftBooks: number;
  unpublishedBooks: number;
  processingBooks: number;
  failedBooks: number;
}

export interface PublicCatalogueResponse {
  featured: CatalogueBookItem[];
  recent: CatalogueBookItem[];
  popular: CatalogueBookItem[];
  books: CatalogueBookItem[];
  genres: string[];
  total: number;
}

function mapPreviewCatalogueBooks(): CatalogueBookItem[] {
  return mockBooks.map((b, idx) => ({
    id: b.id,
    title: b.title,
    author: b.author,
    description: null,
    language: "en-IN",
    coverUrl: b.coverUrl,
    fileName: `${b.id}.epub`,
    format: "EPUB",
    fileSize: 120000,
    totalPages: 120,
    processingStatus: "READY",
    processingError: null,
    source: "CATALOGUE",
    catalogueStatus: "PUBLISHED",
    genre: b.categories?.[0] ?? "Literature",
    tags: b.categories?.length ? b.categories : ["Literature"],
    sourceName: "Reamora Preview",
    sourceUrl: null,
    licenseInfo: "Development Preview Sample",
    isFeatured: idx < 2,
    publishedAt: new Date().toISOString(),
    accessTier: "FREE",
    segmentCount: 12,
    chapterCount: 3,
    readerCount: 10 - idx,
    inMyLibrary: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));
}

export class CatalogueRestService {
  async listPublicCatalogue(params?: {
    search?: string;
    genre?: string;
    featured?: boolean;
  }): Promise<PublicCatalogueResponse> {
    if (isDevPreviewSession()) {
      let items = mapPreviewCatalogueBooks();
      if (params?.genre && params.genre !== "All") {
        items = items.filter(
          (i) => (i.genre ?? "").toLowerCase() === params.genre!.toLowerCase()
        );
      }
      if (params?.search) {
        const q = params.search.toLowerCase();
        items = items.filter(
          (i) =>
            i.title.toLowerCase().includes(q) ||
            (i.author ?? "").toLowerCase().includes(q)
        );
      }
      return {
        featured: items.filter((i) => i.isFeatured),
        recent: items,
        popular: items,
        books: items,
        genres: Array.from(
          new Set(items.map((i) => i.genre).filter((g): g is string => Boolean(g)))
        ),
        total: items.length,
      };
    }

    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.genre && params.genre !== "All") qs.set("genre", params.genre);
    if (params?.featured) qs.set("featured", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<PublicCatalogueResponse>(`/catalogue${suffix}`);
  }

  async getPublicBook(bookId: string): Promise<CatalogueBookItem> {
    return apiFetch<CatalogueBookItem>(`/catalogue/${encodeURIComponent(bookId)}`);
  }

  async addToLibrary(bookId: string): Promise<{ bookId: string; inMyLibrary: true }> {
    return apiFetch<{ bookId: string; inMyLibrary: true }>(
      `/catalogue/${encodeURIComponent(bookId)}/library`,
      { method: "POST" }
    );
  }

  async removeFromLibrary(bookId: string): Promise<{ bookId: string; inMyLibrary: false }> {
    return apiFetch<{ bookId: string; inMyLibrary: false }>(
      `/catalogue/${encodeURIComponent(bookId)}/library`,
      { method: "DELETE" }
    );
  }

  async getAdminOverview(): Promise<AdminCatalogueOverview> {
    return apiFetch<AdminCatalogueOverview>("/admin/books/overview");
  }

  async listAdminBooks(params?: {
    search?: string;
    catalogueStatus?: CatalogueStatusValue;
    genre?: string;
  }): Promise<{ books: CatalogueBookItem[]; total: number }> {
    const qs = new URLSearchParams();
    if (params?.search) qs.set("search", params.search);
    if (params?.catalogueStatus) qs.set("catalogueStatus", params.catalogueStatus);
    if (params?.genre) qs.set("genre", params.genre);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<{ books: CatalogueBookItem[]; total: number }>(`/admin/books${suffix}`);
  }

  async uploadAdminBook(params: {
    file: File;
    title?: string;
    author?: string;
    description?: string;
    language?: string;
    genre?: string;
    tags?: string[];
    sourceName?: string;
    sourceUrl?: string;
    licenseInfo?: string;
    isFeatured?: boolean;
    publishImmediately?: boolean;
    submitPdfToDocAi?: boolean;
  }): Promise<{ book: CatalogueBookItem; docAiJobId: string | null }> {
    const formData = new FormData();
    formData.append("file", params.file, params.file.name);
    if (params.title) formData.append("title", params.title);
    if (params.author) formData.append("author", params.author);
    if (params.description) formData.append("description", params.description);
    if (params.language) formData.append("language", params.language);
    if (params.genre) formData.append("genre", params.genre);
    if (params.tags?.length) formData.append("tags", params.tags.join(", "));
    if (params.sourceName) formData.append("sourceName", params.sourceName);
    if (params.sourceUrl) formData.append("sourceUrl", params.sourceUrl);
    if (params.licenseInfo) formData.append("licenseInfo", params.licenseInfo);
    if (params.isFeatured !== undefined) {
      formData.append("isFeatured", String(params.isFeatured));
    }
    if (params.publishImmediately !== undefined) {
      formData.append("publishImmediately", String(params.publishImmediately));
    }
    if (params.submitPdfToDocAi !== undefined) {
      formData.append("submitPdfToDocAi", String(params.submitPdfToDocAi));
    }

    return apiFetch<{ book: CatalogueBookItem; docAiJobId: string | null }>(
      "/admin/books/upload",
      {
        method: "POST",
        body: formData,
      }
    );
  }

  async updateAdminBook(
    bookId: string,
    patch: {
      title?: string;
      author?: string | null;
      description?: string | null;
      language?: string;
      genre?: string | null;
      tags?: string[];
      sourceName?: string | null;
      sourceUrl?: string | null;
      licenseInfo?: string | null;
      isFeatured?: boolean;
      accessTier?: "FREE" | "PREMIUM";
    }
  ): Promise<CatalogueBookItem> {
    return apiFetch<CatalogueBookItem>(`/admin/books/${encodeURIComponent(bookId)}`, {
      method: "PATCH",
      body: patch,
    });
  }

  async replaceAdminCover(bookId: string, file: File): Promise<CatalogueBookItem> {
    const formData = new FormData();
    formData.append("file", file, file.name);
    return apiFetch<CatalogueBookItem>(
      `/admin/books/${encodeURIComponent(bookId)}/cover`,
      {
        method: "POST",
        body: formData,
      }
    );
  }

  async publishAdminBook(bookId: string): Promise<CatalogueBookItem> {
    return apiFetch<CatalogueBookItem>(
      `/admin/books/${encodeURIComponent(bookId)}/publish`,
      { method: "POST" }
    );
  }

  async unpublishAdminBook(bookId: string): Promise<CatalogueBookItem> {
    return apiFetch<CatalogueBookItem>(
      `/admin/books/${encodeURIComponent(bookId)}/unpublish`,
      { method: "POST" }
    );
  }

  async deleteAdminBook(bookId: string): Promise<{ id: string; deleted: true }> {
    return apiFetch<{ id: string; deleted: true }>(
      `/admin/books/${encodeURIComponent(bookId)}`,
      { method: "DELETE" }
    );
  }
}
