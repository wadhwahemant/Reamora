"use client";

import {
  BookOpen,
  CheckCircle2,
  CloudUpload,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout";
import { AuthGuard } from "@/components/shared/auth-session-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ROUTES } from "@/constants";
import { services } from "@/services";
import type {
  AdminCatalogueOverview,
  CatalogueBookItem,
  CatalogueStatusValue,
} from "@/services/rest/catalogue.rest";
import { useAuthStore } from "@/stores";

const GENRE_OPTIONS = [
  "Classic Literature",
  "Fiction",
  "Fantasy",
  "Mystery",
  "Science Fiction",
  "Adventure",
  "Gothic & Horror",
  "Philosophy",
  "History",
  "Non-Fiction",
];

function AdminDashboardContent() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === "ADMIN";

  const [overview, setOverview] = useState<AdminCatalogueOverview | null>(null);
  const [books, setBooks] = useState<CatalogueBookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | CatalogueStatusValue>("ALL");
  const [genreFilter, setGenreFilter] = useState("ALL");

  // Upload dialog state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadAuthor, setUploadAuthor] = useState("");
  const [uploadDescription, setUploadDescription] = useState("");
  const [uploadLanguage, setUploadLanguage] = useState("en-IN");
  const [uploadGenre, setUploadGenre] = useState("Classic Literature");
  const [uploadTags, setUploadTags] = useState("");
  const [uploadSourceName, setUploadSourceName] = useState("");
  const [uploadSourceUrl, setUploadSourceUrl] = useState("");
  const [uploadLicense, setUploadLicense] = useState("");
  const [uploadFeatured, setUploadFeatured] = useState(false);
  const [uploadStage, setUploadStage] = useState<
    "idle" | "uploading" | "extracting" | "ready" | "published" | "failed"
  >("idle");
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Detail / Edit / Delete / Cover dialogs
  const [detailBook, setDetailBook] = useState<CatalogueBookItem | null>(null);
  const [editBook, setEditBook] = useState<CatalogueBookItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editGenre, setEditGenre] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editFeatured, setEditFeatured] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CatalogueBookItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const [coverTargetBookId, setCoverTargetBookId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ov, list] = await Promise.all([
        services.catalogue.getAdminOverview(),
        services.catalogue.listAdminBooks(),
      ]);
      setOverview(ov);
      setBooks(list.books);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load admin catalogue.");
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return loadData();
      return undefined;
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const genres = useMemo(
    () =>
      Array.from(
        new Set(books.map((b) => b.genre).filter((g): g is string => Boolean(g)))
      ).sort(),
    [books]
  );

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((b) => {
      if (statusFilter !== "ALL" && b.catalogueStatus !== statusFilter) return false;
      if (genreFilter !== "ALL" && (b.genre ?? "") !== genreFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        (b.author ?? "").toLowerCase().includes(q) ||
        (b.genre ?? "").toLowerCase().includes(q)
      );
    });
  }, [books, search, statusFilter, genreFilter]);

  if (!isAdmin) {
    return (
      <AppShell>
        <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-destructive/30 bg-card/90 p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-destructive" />
          <h1 className="mt-3 font-serif text-2xl font-medium text-foreground">
            Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Only authorized Reamora administrators can upload, publish, or manage the public
            catalogue.
          </p>
          <Link
            href={ROUTES.EXPLORE}
            className="mt-5 inline-flex items-center rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
          >
            Back to Explore
          </Link>
        </div>
      </AppShell>
    );
  }

  const handleSelectUploadFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setUploadFile(file);
    setUploadStage("idle");
    setUploadError(null);
    if (file && !uploadTitle) {
      setUploadTitle(file.name.replace(/\.(epub|pdf|txt)$/i, "").replace(/[-_]+/g, " ").trim());
    }
  };

  const handleUploadSubmit = async (publishImmediately: boolean) => {
    if (!uploadFile) {
      toast.error("Please select an EPUB, PDF, or TXT file first.");
      return;
    }
    setUploadError(null);
    setUploadStage("uploading");
    try {
      setUploadStage("extracting");
      const result = await services.catalogue.uploadAdminBook({
        file: uploadFile,
        title: uploadTitle.trim() || undefined,
        author: uploadAuthor.trim() || undefined,
        description: uploadDescription.trim() || undefined,
        language: uploadLanguage,
        genre: uploadGenre,
        tags: uploadTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        sourceName: uploadSourceName.trim() || undefined,
        sourceUrl: uploadSourceUrl.trim() || undefined,
        licenseInfo: uploadLicense.trim() || undefined,
        isFeatured: uploadFeatured,
        publishImmediately,
        submitPdfToDocAi: uploadFile.name.toLowerCase().endsWith(".pdf"),
      });

      setUploadStage(
        result.book.catalogueStatus === "PUBLISHED"
          ? "published"
          : result.book.processingStatus === "READY"
            ? "ready"
            : "extracting"
      );
      toast.success(
        result.book.catalogueStatus === "PUBLISHED"
          ? `Published "${result.book.title}" to Explore!`
          : `Saved "${result.book.title}" as draft.`
      );
      await loadData();
      setUploadOpen(false);
      setUploadFile(null);
      setUploadTitle("");
      setUploadAuthor("");
      setUploadDescription("");
      setUploadTags("");
      setUploadStage("idle");
    } catch (err) {
      setUploadStage("failed");
      const msg = err instanceof Error ? err.message : "Upload failed.";
      setUploadError(msg);
      toast.error(msg);
    }
  };

  const openEditModal = (book: CatalogueBookItem) => {
    setEditBook(book);
    setEditTitle(book.title);
    setEditAuthor(book.author ?? "");
    setEditDescription(book.description ?? "");
    setEditGenre(book.genre ?? "Classic Literature");
    setEditTags(book.tags.join(", "));
    setEditFeatured(book.isFeatured);
  };

  const handleSaveEdit = async () => {
    if (!editBook) return;
    setIsSavingEdit(true);
    try {
      await services.catalogue.updateAdminBook(editBook.id, {
        title: editTitle.trim(),
        author: editAuthor.trim() || null,
        description: editDescription.trim() || null,
        genre: editGenre.trim() || null,
        tags: editTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        isFeatured: editFeatured,
      });
      toast.success("Book metadata updated.");
      setEditBook(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update book.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleCoverFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = coverTargetBookId;
    e.target.value = "";
    if (!file || !targetId) return;
    try {
      await services.catalogue.replaceAdminCover(targetId, file);
      toast.success("Book cover updated.");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not replace cover.");
    } finally {
      setCoverTargetBookId(null);
    }
  };

  const handlePublishToggle = async (book: CatalogueBookItem) => {
    try {
      if (book.catalogueStatus === "PUBLISHED") {
        await services.catalogue.unpublishAdminBook(book.id);
        toast.success(`Unpublished "${book.title}".`);
      } else {
        await services.catalogue.publishAdminBook(book.id);
        toast.success(`Published "${book.title}" to Explore.`);
      }
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update publication status.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await services.catalogue.deleteAdminBook(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete book.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <section className="relative overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-br from-card/90 via-card/75 to-primary/10 p-6 backdrop-blur-md shadow-[0_12px_36px_rgba(24,13,34,0.06)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>ADMIN</span>
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  Logged in as Administrator
                </span>
              </div>
              <h1 className="font-serif text-3xl font-medium tracking-[-0.015em] text-foreground sm:text-[36px]">
                Reamora Catalogue Administration
              </h1>
              <p className="font-serif text-base italic text-muted-foreground">
                Upload, curate, and publish canonical books for all Reamora readers.
              </p>
            </div>

            <Button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="rounded-full bg-primary px-5 text-primary-foreground hover:bg-[var(--reamora-accent-hover)]"
            >
              <CloudUpload className="mr-2 h-4 w-4" />
              <span>Upload a Book</span>
            </Button>
          </div>
        </section>

        {/* Overview Stats */}
        <section aria-label="Catalogue overview" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: "Total Catalogue", value: overview?.totalCatalogueBooks ?? 0, icon: BookOpen },
            { label: "Published", value: overview?.publishedBooks ?? 0, icon: CheckCircle2 },
            {
              label: "Draft / Unpublished",
              value: (overview?.draftBooks ?? 0) + (overview?.unpublishedBooks ?? 0),
              icon: EyeOff,
            },
            { label: "Processing", value: overview?.processingBooks ?? 0, icon: Loader2 },
            { label: "Failed", value: overview?.failedBooks ?? 0, icon: XCircle },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="rounded-2xl border border-border/70 bg-card/85 p-4 backdrop-blur-md"
              >
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{stat.label}</span>
                  <Icon className="h-4 w-4 text-primary" />
                </div>
                <p className="mt-2 font-serif text-2xl font-semibold text-foreground">
                  {stat.value}
                </p>
              </div>
            );
          })}
        </section>

        {/* Filters */}
        <section className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search catalogue by title, author, or genre..."
              className="rounded-full bg-card/85 pl-9"
            />
          </div>

          <select
            aria-label="Filter by publication status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ALL" | CatalogueStatusValue)}
            className="h-9 rounded-full border border-border bg-card/85 px-3.5 text-xs font-medium text-foreground"
          >
            <option value="ALL">All Statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
            <option value="UNPUBLISHED">Unpublished</option>
          </select>

          <select
            aria-label="Filter by genre"
            value={genreFilter}
            onChange={(e) => setGenreFilter(e.target.value)}
            className="h-9 rounded-full border border-border bg-card/85 px-3.5 text-xs font-medium text-foreground"
          >
            <option value="ALL">All Genres</option>
            {genres.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </section>

        {/* Book Management List */}
        <input
          ref={coverInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={(e) => void handleCoverFileSelected(e)}
        />

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-card/85 py-14 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span>Loading catalogue books...</span>
          </div>
        ) : filteredBooks.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card/85 px-6 py-12 text-center">
            <FileText className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="mt-3 font-serif text-lg text-foreground">No catalogue books found</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Click &ldquo;Upload a Book&rdquo; above to add an EPUB, PDF, or TXT title.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredBooks.map((book) => (
              <article
                key={book.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border/70 bg-card/85 p-4 backdrop-blur-md md:flex-row md:items-center"
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="h-20 w-14 shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted">
                    {book.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={book.coverUrl}
                        alt={book.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <BookOpen className="h-5 w-5" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate font-serif text-lg font-medium text-foreground">
                        {book.title}
                      </h2>
                      {book.isFeatured && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-medium text-amber-700 dark:text-amber-300">
                          <Star className="h-3 w-3 fill-current" />
                          <span>Featured</span>
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold ${
                          book.catalogueStatus === "PUBLISHED"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {book.catalogueStatus ?? "DRAFT"}
                      </span>
                      <span className="rounded-full border border-border px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                        {book.format}
                      </span>
                    </div>

                    <p className="truncate text-xs text-muted-foreground">
                      {book.author || "Unknown Author"} · {book.genre || "Uncategorized"} ·{" "}
                      {book.chapterCount} ch · {book.segmentCount} segments · Added{" "}
                      {new Date(book.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDetailBook(book)}
                    className="rounded-full text-xs"
                  >
                    <Eye className="mr-1 h-3.5 w-3.5" />
                    <span>Details</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openEditModal(book)}
                    className="rounded-full text-xs"
                  >
                    <Edit3 className="mr-1 h-3.5 w-3.5" />
                    <span>Edit</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCoverTargetBookId(book.id);
                      coverInputRef.current?.click();
                    }}
                    className="rounded-full text-xs"
                  >
                    <ImagePlus className="mr-1 h-3.5 w-3.5" />
                    <span>Cover</span>
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant={book.catalogueStatus === "PUBLISHED" ? "outline" : "default"}
                    onClick={() => void handlePublishToggle(book)}
                    className="rounded-full text-xs"
                  >
                    {book.catalogueStatus === "PUBLISHED" ? "Unpublish" : "Publish"}
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete ${book.title}`}
                    onClick={() => setDeleteTarget(book)}
                    className="rounded-full text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Upload Dialog */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-border bg-card sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-medium">
              Upload Public Catalogue Book
            </DialogTitle>
            <DialogDescription>
              Upload an EPUB, PDF, or TXT book. Chapters, metadata, and cover are processed via
              Reamora&apos;s ingestion pipeline.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Book File (.epub, .pdf, .txt)
              </label>
              <Input
                type="file"
                accept=".epub,.pdf,.txt,application/epub+zip,application/pdf,text/plain"
                onChange={handleSelectUploadFile}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Title</label>
                <Input
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Book title"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Author</label>
                <Input
                  value={uploadAuthor}
                  onChange={(e) => setUploadAuthor(e.target.value)}
                  placeholder="Author name"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Genre</label>
                <select
                  value={uploadGenre}
                  onChange={(e) => setUploadGenre(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {GENRE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Language</label>
                <Input
                  value={uploadLanguage}
                  onChange={(e) => setUploadLanguage(e.target.value)}
                  placeholder="en-IN"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
                Description
              </label>
              <textarea
                value={uploadDescription}
                onChange={(e) => setUploadDescription(e.target.value)}
                rows={3}
                placeholder="Short synopsis for readers..."
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Tags (comma-separated)
                </label>
                <Input
                  value={uploadTags}
                  onChange={(e) => setUploadTags(e.target.value)}
                  placeholder="classic, mystery, Victorian"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Source / Attribution
                </label>
                <Input
                  value={uploadSourceName}
                  onChange={(e) => setUploadSourceName(e.target.value)}
                  placeholder="Project Gutenberg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Source URL
                </label>
                <Input
                  value={uploadSourceUrl}
                  onChange={(e) => setUploadSourceUrl(e.target.value)}
                  placeholder="https://www.gutenberg.org/ebooks/..."
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  License Info
                </label>
                <Input
                  value={uploadLicense}
                  onChange={(e) => setUploadLicense(e.target.value)}
                  placeholder="Public Domain (India & US)"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={uploadFeatured}
                onChange={(e) => setUploadFeatured(e.target.checked)}
                className="accent-primary"
              />
              <span>Feature on Explore</span>
            </label>

            {uploadStage !== "idle" && (
              <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
                Status:{" "}
                <strong className="capitalize">{uploadStage.replace("_", " ")}</strong>
                {uploadError && <p className="mt-1 text-destructive">{uploadError}</p>}
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={uploadStage === "uploading" || uploadStage === "extracting"}
              onClick={() => void handleUploadSubmit(false)}
            >
              Save as Draft
            </Button>
            <Button
              type="button"
              disabled={uploadStage === "uploading" || uploadStage === "extracting"}
              onClick={() => void handleUploadSubmit(true)}
            >
              Publish Now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Details Dialog */}
      <Dialog open={Boolean(detailBook)} onOpenChange={(o) => !o && setDetailBook(null)}>
        <DialogContent className="border-border bg-card sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">{detailBook?.title}</DialogTitle>
            <DialogDescription>{detailBook?.author || "Unknown Author"}</DialogDescription>
          </DialogHeader>
          {detailBook && (
            <div className="space-y-2 text-xs text-muted-foreground">
              <p>
                <strong className="text-foreground">Status:</strong> {detailBook.catalogueStatus} (
                {detailBook.processingStatus})
              </p>
              <p>
                <strong className="text-foreground">Format:</strong> {detailBook.format} ·{" "}
                {detailBook.chapterCount} chapters · {detailBook.segmentCount} segments
              </p>
              <p>
                <strong className="text-foreground">Genre:</strong> {detailBook.genre || "—"}
              </p>
              {detailBook.description && <p className="text-foreground">{detailBook.description}</p>}
              {detailBook.licenseInfo && (
                <p>
                  <strong className="text-foreground">License:</strong> {detailBook.licenseInfo}
                </p>
              )}
              <div className="pt-2">
                <Link
                  href={ROUTES.PLAYER(detailBook.id)}
                  className="inline-flex items-center rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground"
                >
                  Open in Reader
                </Link>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Metadata Dialog */}
      <Dialog open={Boolean(editBook)} onOpenChange={(o) => !o && setEditBook(null)}>
        <DialogContent className="border-border bg-card sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">Edit Catalogue Metadata</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} placeholder="Title" />
            <Input value={editAuthor} onChange={(e) => setEditAuthor(e.target.value)} placeholder="Author" />
            <Input value={editGenre} onChange={(e) => setEditGenre(e.target.value)} placeholder="Genre" />
            <Input
              value={editTags}
              onChange={(e) => setEditTags(e.target.value)}
              placeholder="Tags (comma-separated)"
            />
            <textarea
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              rows={3}
              placeholder="Description"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
            <label className="flex items-center gap-2 text-xs font-medium text-foreground">
              <input
                type="checkbox"
                checked={editFeatured}
                onChange={(e) => setEditFeatured(e.target.checked)}
                className="accent-primary"
              />
              <span>Featured on Explore</span>
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditBook(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={isSavingEdit} onClick={() => void handleSaveEdit()}>
              {isSavingEdit ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="border-border bg-card sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">Delete Catalogue Book</DialogTitle>
            <DialogDescription>
              Remove &ldquo;{deleteTarget?.title}&rdquo; from the Reamora catalogue? Readers will
              no longer see it in Explore.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              {isDeleting ? "Deleting..." : "Delete Book"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

export function AdminDashboardView() {
  return (
    <AuthGuard>
      <AdminDashboardContent />
    </AuthGuard>
  );
}
