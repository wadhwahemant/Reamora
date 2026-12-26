import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  apiFetch,
  clearCsrfToken,
  getCsrfToken,
  setCsrfToken,
} from "./client";

describe("apiFetch", () => {
  beforeEach(() => {
    clearCsrfToken();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("includes credentials, attaches CSRF token on mutations, and unwraps success envelopes without localStorage tokens", async () => {
    setCsrfToken("csrf-tok-1");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { id: "book-1", title: "Dune" },
          message: "ok",
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": "csrf-tok-2",
          },
        }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiFetch<{ id: string; title: string }>("/books/book-1", {
      method: "PATCH",
      body: { title: "Dune" },
    });

    expect(result).toEqual({ id: "book-1", title: "Dune" });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/books/book-1"),
      expect.objectContaining({
        credentials: "include",
        headers: expect.objectContaining({
          "X-CSRF-Token": "csrf-tok-1",
        }),
      })
    );
    expect(getCsrfToken()).toBe("csrf-tok-2");
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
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

    await expect(apiFetch("/books/missing")).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      code: "BOOK_NOT_FOUND",
      message: "Book not found.",
    });

    expect(new ApiError("err", 400, "BAD")).toBeInstanceOf(Error);
  });

  it("attempts session refresh once on 401 and marks session expired if refresh fails", async () => {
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
      status: "authenticated",
      isAuthenticated: true,
      isSessionExpired: false,
      hasCheckedSession: true,
      isLoading: false,
    });

    setCsrfToken("csrf-active");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: "SESSION_EXPIRED", message: "Expired session" },
          }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            error: { code: "SESSION_EXPIRED", message: "Refresh expired" },
          }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiFetch("/books")).rejects.toMatchObject({
      status: 401,
    });
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().isSessionExpired).toBe(true);
    expect(useAuthStore.getState().status).toBe("expired");
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("fetches session CSRF token before completing Google OAuth session when memory token is empty", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { csrfToken: "csrf-google-session-1" },
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "X-CSRF-Token": "csrf-google-session-1",
            },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              user: {
                id: "u-g1",
                email: "reader@reamora.app",
                displayName: "Google Reader",
                avatarUrl: null,
                role: "USER",
              },
              isNewUser: true,
              session: { expiresAt: "2027-01-10T00:00:00.000Z" },
            },
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "X-CSRF-Token": "csrf-google-session-1",
            },
          }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    const res = await apiFetch<{ isNewUser: boolean }>("/auth/google/session", {
      method: "POST",
    });

    expect(res.isNewUser).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toMatch(/\/auth\/csrf$/);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "GET",
      credentials: "include",
    });
    expect(fetchMock.mock.calls[1]?.[0]).toMatch(/\/auth\/google\/session$/);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "POST",
      credentials: "include",
      headers: expect.objectContaining({
        "X-CSRF-Token": "csrf-google-session-1",
      }),
    });
    expect(getCsrfToken()).toBe("csrf-google-session-1");
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });
});
