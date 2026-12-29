import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { services } from "@/services";
import { useAuthStore } from "@/stores";
import { LoginView } from "./LoginView";

const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/shared/auth-session-provider", () => ({
  hydrateAuthenticatedSession: vi.fn().mockResolvedValue(undefined),
  notifyAuthBroadcast: vi.fn(),
}));

vi.mock("./GoogleAuthButton", () => ({
  GoogleAuthButton: ({ disabled }: { disabled?: boolean }) => (
    <button type="button" disabled={disabled}>
      Continue with Google
    </button>
  ),
}));

describe("LoginView demo account entry point", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockReplace.mockReset();
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      hasCheckedSession: true,
    });
  });

  it("populates demo credentials and initiates sign-in when Explore Demo Account is clicked", async () => {
    const loginSpy = vi.spyOn(services.auth, "login").mockResolvedValue({
      id: "demo-id",
      email: "demo@reamora.app",
      displayName: "Reamora Demo Reviewer",
      avatarUrl: null,
      role: "USER",
      isDemo: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    render(<LoginView />);
    fireEvent.click(screen.getByRole("button", { name: /Use Demo Account/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({
        email: "demo@reamora.app",
        password: "ReamoraDemo2026!",
      });
    });

    expect((screen.getByLabelText(/Email address/i) as HTMLInputElement).value).toBe(
      "demo@reamora.app"
    );
    expect((screen.getByLabelText(/Password/i) as HTMLInputElement).value).toBe(
      "ReamoraDemo2026!"
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/home");
    });
  });

  it("displays error alert when demo login fails", async () => {
    vi.spyOn(services.auth, "login").mockRejectedValue(
      new Error("Invalid login credentials.")
    );

    render(<LoginView />);

    fireEvent.click(screen.getByRole("button", { name: /Use Demo Account/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Invalid login credentials.");
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("keeps regular email sign-in working", async () => {
    const loginSpy = vi.spyOn(services.auth, "login").mockResolvedValue({
      id: "user-1",
      email: "reader@example.com",
      displayName: "Reader",
      avatarUrl: null,
      role: "USER",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    render(<LoginView />);

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: "reader@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({
        email: "reader@example.com",
        password: "secret123",
      });
    });
  });
});
