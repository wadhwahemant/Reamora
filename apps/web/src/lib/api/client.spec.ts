import { describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "./client";

describe("apiFetch", () => {
  it("attaches bearer token and unwraps Reamora success envelopes", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { id: "book-1", title: "Dune" },
          message: "ok",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiFetch<{ id: string; title: string }>("/books/book-1", {
      token: "jwt-token-123",
    });

    expect(result).toEqual({ id: "book-1", title: "Dune" });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/books/book-1"),
      expect.objectContaining({
        credentials: "include",
        headers: expect.objectContaining({
          Authorization: "Bearer jwt-token-123",
        }),
      })
    );
  });

  it("throws ApiError when backend returns error envelope", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          error: { code: "BOOK_NOT_FOUND", message: "Book not found." },
        }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiFetch("/books/missing", { token: "jwt" })).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      code: "BOOK_NOT_FOUND",
      message: "Book not found.",
    });

    expect(new ApiError("err", 400, "BAD")).toBeInstanceOf(Error);
  });
});
