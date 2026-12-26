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

  it("attempts token refresh once on 401 and clears auth if refresh fails", async () => {
    const { useAuthStore } = await import("@/stores/auth.store");
    useAuthStore.setState({
      user: {
        id: "u-1",
        email: "a@b.com",
        displayName: "A",
        avatarUrl: null,
        role: "USER",
        createdAt: "",
        updatedAt: "",
      },
      isAuthenticated: true,
      hasCheckedSession: true,
      isLoading: false,
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: "UNAUTHENTICATED", message: "Expired token" },
          }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: "INVALID_REFRESH_TOKEN", message: "Refresh expired" },
          }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiFetch("/books", { token: "expired-jwt" })).rejects.toMatchObject({
      status: 401,
    });
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });
});
