import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReamoraFooter } from "@/components/shared/ReamoraFooter";
import { UserMenu } from "@/components/shared/UserMenu";
import { services } from "@/services";
import { useAuthStore, useSettingsStore } from "@/stores";
import { LoginView } from "../auth/components/LoginView";
import { SignupView } from "../auth/components/SignupView";
import { AboutView } from "./components/AboutView";
import { FeaturesView } from "./components/FeaturesView";
import { LandingView } from "./components/LandingView";

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
  }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("Public & Auth routes", () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      hasCheckedSession: true,
      isLoading: false,
    });
  });

  it("renders public Landing, Features, and About views cleanly", () => {
    const { unmount } = render(<LandingView />);
    expect(
      screen.getByText(/Turn any book into a quiet, intelligent listening sanctuary/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Start Listening Free/i })).toHaveAttribute(
      "href",
      "/signup"
    );
    unmount();

    const feat = render(<FeaturesView />);
    expect(screen.getByText(/Sarvam Document AI Ingestion/i)).toBeInTheDocument();
    feat.unmount();

    render(<AboutView />);
    expect(screen.getByText(/A calm literary companion in the age of noise/i)).toBeInTheDocument();
  });

  it("validates LoginView and signs in via services.auth.login", async () => {
    const loginSpy = vi.spyOn(services.auth, "login").mockResolvedValue({
      id: "u-1",
      email: "reader@reamora.app",
      displayName: "Aryan",
      avatarUrl: null,
      createdAt: "2026-12-26T00:00:00.000Z",
      updatedAt: "2026-12-26T00:00:00.000Z",
    });

    render(<LoginView />);

    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "reader@reamora.app" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({
        email: "reader@reamora.app",
        password: "secret123",
      });
    });
  });

  it("validates SignupView and creates account via services.auth.signup", async () => {
    const signupSpy = vi.spyOn(services.auth, "signup").mockResolvedValue({
      id: "u-2",
      email: "new@reamora.app",
      displayName: "Meera",
      avatarUrl: null,
      createdAt: "2026-12-26T00:00:00.000Z",
      updatedAt: "2026-12-26T00:00:00.000Z",
    });

    render(<SignupView />);

    fireEvent.change(screen.getByLabelText("Display name"), {
      target: { value: "Meera" },
    });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "new@reamora.app" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(signupSpy).toHaveBeenCalledWith({
        displayName: "Meera",
        email: "new@reamora.app",
        password: "password123",
      });
    });
  });

  it("renders ReamoraFooter maker credits with verified GitHub URLs, valid links, and legal placeholders", async () => {
    render(<ReamoraFooter />);

    expect(screen.getByText(/Built with passion by/i)).toBeInTheDocument();
    expect(screen.getByText(/Listen to more\. Remember more\./i)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Your books, reimagined through intelligent narration and AI-powered storytelling\./i
      )
    ).toBeInTheDocument();
    expect(screen.getByText("© 2026 Reamora. All rights reserved.")).toBeInTheDocument();
    expect(
      screen.getByText("Designed and developed with care by Hemant Wadhwa & Tathagat Aryan.")
    ).toBeInTheDocument();

    const hemantLink = screen.getByRole("link", { name: /Hemant Wadhwa/i });
    expect(hemantLink).toHaveAttribute("href", "https://github.com/wadhwahemant");
    expect(hemantLink).toHaveTextContent(/Co-Creator & Developer/i);

    const aryanLink = screen.getByRole("link", { name: /Tathagat Aryan/i });
    expect(aryanLink).toHaveAttribute("href", "https://github.com/Aryan689t");
    expect(aryanLink).toHaveTextContent(/Co-Creator & Developer/i);

    expect(screen.getByRole("link", { name: "My Library" })).toHaveAttribute("href", "/library");
    expect(screen.getByRole("link", { name: "Discover" })).toHaveAttribute("href", "/explore");
    expect(screen.getByRole("link", { name: "Story Companion" })).toHaveAttribute(
      "href",
      "/features"
    );
    expect(screen.getByRole("link", { name: "About Reamora" })).toHaveAttribute("href", "/about");

    // Placeholder resources/legal buttons open informational dialog without broken routes
    fireEvent.click(screen.getByRole("button", { name: "Privacy Policy" }));
    expect(
      await screen.findByText(/live Voice Mode turns are never persisted/i)
    ).toBeInTheDocument();
  });

  it("renders prominent Continue with Google buttons on LoginView and SignupView", () => {
    const { unmount } = render(<LoginView />);
    const loginGoogleBtn = screen.getByRole("button", { name: /Continue with Google/i });
    expect(loginGoogleBtn).toBeInTheDocument();
    expect(services.auth.getGoogleAuthUrl("/library")).toContain(
      "/auth/google?next=%2Flibrary"
    );
    unmount();

    render(<SignupView />);
    expect(
      screen.getByRole("button", { name: /Continue with Google/i })
    ).toBeInTheDocument();
  });

  it("allows toggling between dark and light mode directly on LandingView", () => {
    useSettingsStore.setState({ theme: "light" });
    document.documentElement.classList.remove("dark");

    render(<LandingView />);

    const toDarkBtn = screen.getByRole("button", { name: "Switch to dark theme" });
    fireEvent.click(toDarkBtn);

    expect(useSettingsStore.getState().theme).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    const toLightBtn = screen.getByRole("button", { name: "Switch to light theme" });
    fireEvent.click(toLightBtn);

    expect(useSettingsStore.getState().theme).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("renders UserMenu with user name and Google avatar image fallback safely", () => {
    render(
      <UserMenu
        name="Hemant Wadhwa"
        email="hemant@reamora.app"
        avatarUrl="https://lh3.googleusercontent.com/a/test-avatar"
      />
    );
    const trigger = screen.getByRole("button", { name: "Open user menu" });
    expect(trigger).toBeInTheDocument();
    expect(trigger.textContent || trigger.innerHTML).toContain("H");
  });
});
