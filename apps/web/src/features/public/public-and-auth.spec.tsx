import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthGuard } from "@/components/shared/auth-session-provider";
import { ReamoraMagicScreen } from "@/components/shared/ReamoraMagicScreen";
import { MagicTransitionProvider } from "@/components/shared/ReamoraMagicTransition";
import { UserMenu } from "@/components/shared/UserMenu";
import { services } from "@/services";
import { useAuthStore, useSettingsStore } from "@/stores";
import { LoginView } from "../auth/components/LoginView";
import { OAuthCallbackView } from "../auth/components/OAuthCallbackView";
import { SignupView } from "../auth/components/SignupView";
import { CinematicLandingView, LandingMagicEntrance } from "../landing";
import { LandingSections } from "../landing/components/sections/LandingSections";
import { AboutView } from "./components/AboutView";
import { FeaturesView } from "./components/FeaturesView";
import { LandingView } from "./components/LandingView";
import { PublicHeader } from "./components/PublicChrome";

const pushMock = vi.fn();
const replaceMock = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    replace: replaceMock,
  }),
  usePathname: () => "/library",
  useSearchParams: () => mockSearchParams,
}));

describe("Public & Auth routes", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    pushMock.mockReset();
    replaceMock.mockReset();
    mockSearchParams = new URLSearchParams();
    useAuthStore.setState({
      user: null,
      status: "unauthenticated",
      isAuthenticated: false,
      isSessionExpired: false,
      hasCheckedSession: true,
      isLoading: false,
    });
  });

  it("renders public Landing, Features, and About views cleanly", () => {
    const { unmount } = render(<LandingView />);
    expect(
      screen.getByRole("heading", { level: 1, name: /Reamora/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Read More,/i)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Open Library/i })[0]).toHaveAttribute(
      "href",
      "/login?next=%2Fhome"
    );
    expect(screen.getByRole("link", { name: /Start Reading/i })).toHaveAttribute(
      "href",
      "/signup"
    );
    expect(screen.getByText(/Curated Classics & Your Personal Books/i)).toBeInTheDocument();
    expect(screen.getByText(/A Companion That Reacts With You/i)).toBeInTheDocument();
    expect(screen.getByText(/Prepared Ahead for Smooth Continuity/i)).toBeInTheDocument();
    expect(screen.getByText(/Built Like a Calm Literary Sanctuary/i)).toBeInTheDocument();
    unmount();

    const feat = render(<FeaturesView />);
    expect(screen.getByText(/Sarvam Document AI Ingestion/i)).toBeInTheDocument();
    feat.unmount();

    render(<AboutView />);
    expect(screen.getByText(/A calm literary companion in the age of noise/i)).toBeInTheDocument();
  });

  it("renders unified CinematicLandingView with all 9 sections and same-page anchor links", () => {
    vi.spyOn(services.catalogue, "listPublicCatalogue").mockResolvedValue({
      featured: [],
      recent: [],
      popular: [],
      books: [],
      genres: [],
      total: 0,
    });

    if (typeof globalThis.IntersectionObserver === "undefined") {
      globalThis.IntersectionObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof IntersectionObserver;
    }

    const { container } = render(<CinematicLandingView />);

    for (const sectionId of [
      "home",
      "about",
      "features",
      "library",
      "story-world",
      "how-it-works",
      "developers",
      "cta",
      "contact",
    ]) {
      expect(container.querySelector(`#${sectionId}`)).not.toBeNull();
    }

    expect(screen.getByRole("heading", { name: /READING, REIMAGINED/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /THERE'S ALWAYS ANOTHER STORY/i })).toBeInTheDocument();
    expect(screen.getByText("Hemant Wadhwa")).toBeInTheDocument();
    expect(screen.getByText("Tathagat Aryan")).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "Landing navigation" });
    expect(nav.querySelector('a[href="#about"]')).not.toBeNull();
    expect(nav.querySelector('a[href="#features"]')).not.toBeNull();
    expect(nav.querySelector('a[href="/about"]')).toBeNull();
    expect(nav.querySelector('a[href="/features"]')).toBeNull();
  });

  it("renders branded Reamora login experience with logo, taglines, Continue with Google, and cancelled/expired error messages", () => {
    mockSearchParams = new URLSearchParams("error=google_cancelled");
    const { unmount } = render(<LoginView />);

    expect(screen.getByText("Reamora")).toBeInTheDocument();
    expect(screen.getByText("Your stories. Your world.")).toBeInTheDocument();
    expect(screen.getByText("Continue your reading journey.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue with Google/i })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/Google sign-in was cancelled/i);
    unmount();

    mockSearchParams = new URLSearchParams("error=session_expired");
    render(<LoginView />);
    expect(screen.getByRole("alert")).toHaveTextContent(/session has expired/i);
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

  it("renders ownership-verification form when link_required=google", async () => {
    mockSearchParams = new URLSearchParams("link_required=google&next=%2Flibrary");
    vi.spyOn(services.auth, "getGoogleLinkContext").mockResolvedValue({
      required: true,
      provider: "google",
      emailHint: "ar**@reamora.app",
      expiresAt: "2026-12-26T23:00:00.000Z",
    });
    const linkSpy = vi.spyOn(services.auth, "linkGoogleAccount").mockResolvedValue({
      id: "u-linked-1",
      email: "aryan@reamora.app",
      displayName: "Aryan",
      avatarUrl: null,
      createdAt: "2026-12-26T00:00:00.000Z",
      updatedAt: "2026-12-26T00:00:00.000Z",
    });
    vi.spyOn(services.auth, "getCurrentUser").mockResolvedValue(null);

    render(<LoginView />);

    expect(await screen.findByText(/Verify account ownership/i)).toBeInTheDocument();
    expect(await screen.findByText(/ar\*\*@reamora\.app/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Existing account password"), {
      target: { value: "my-secret-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Verify & Link Google/i }));

    await waitFor(() => {
      expect(linkSpy).toHaveBeenCalledWith("my-secret-password");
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
    vi.spyOn(services.auth, "getCurrentUser").mockResolvedValue({
      id: "u-2",
      email: "new@reamora.app",
      displayName: "Meera",
      avatarUrl: null,
      createdAt: "2026-12-26T00:00:00.000Z",
      updatedAt: "2026-12-26T00:00:00.000Z",
    });
    vi.spyOn(services.settings, "getPreferences").mockResolvedValue(null as never);
    vi.spyOn(services.library, "listBooks").mockResolvedValue([]);
    vi.spyOn(services.progress, "listRecentProgress").mockResolvedValue([]);
    vi.spyOn(services.collections, "listCollections").mockResolvedValue([]);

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
    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/onboarding");
    });
  });

  it("redirects authenticated users away from LoginView and SignupView", () => {
    useAuthStore.setState({
      user: {
        id: "u-auth-1",
        email: "auth@reamora.app",
        displayName: "Auth User",
        avatarUrl: null,
        createdAt: "",
        updatedAt: "",
      },
      status: "authenticated",
      isAuthenticated: true,
      hasCheckedSession: true,
      isLoading: false,
    });

    const { unmount } = render(<LoginView />);
    expect(replaceMock).toHaveBeenCalledWith("/home");
    unmount();

    replaceMock.mockClear();
    render(<SignupView />);
    expect(replaceMock).toHaveBeenCalledWith("/home");
  });

  it("completes OAuthCallbackView and routes new users to onboarding", async () => {
    mockSearchParams = new URLSearchParams("oauth=google&next=%2Flibrary");
    const mockUser = {
      id: "u-google-1",
      email: "google@reamora.app",
      displayName: "Google Reader",
      avatarUrl: "https://lh3.googleusercontent.com/a/avatar",
      createdAt: "",
      updatedAt: "",
    };
    vi.spyOn(services.auth, "completeGoogleSession").mockResolvedValue({
      user: mockUser,
      isNewUser: true,
    });
    vi.spyOn(services.auth, "getCurrentUser").mockResolvedValue(mockUser);
    vi.spyOn(services.settings, "getPreferences").mockResolvedValue(null as never);
    vi.spyOn(services.library, "listBooks").mockResolvedValue([]);
    vi.spyOn(services.progress, "listRecentProgress").mockResolvedValue([]);
    vi.spyOn(services.collections, "listCollections").mockResolvedValue([]);

    render(<OAuthCallbackView />);

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/onboarding");
    });
  });

  it("renders public pages without the removed global ReamoraFooter", () => {
    render(<AboutView />);
    expect(screen.queryByText(/Built with passion by/i)).not.toBeInTheDocument();
    expect(screen.queryByText("© 2026 Reamora. All rights reserved.")).not.toBeInTheDocument();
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

  it("blocks protected content in AuthGuard while loading, unauthenticated, or session expired", () => {
    replaceMock.mockClear();
    useAuthStore.setState({
      user: null,
      status: "loading",
      isAuthenticated: false,
      isSessionExpired: false,
      hasCheckedSession: false,
      isLoading: true,
    });

    const { rerender } = render(
      <AuthGuard>
        <div>Secret Library Content</div>
      </AuthGuard>
    );
    expect(screen.queryByText("Secret Library Content")).not.toBeInTheDocument();
    expect(screen.getByText(/Verifying your reading session/i)).toBeInTheDocument();

    useAuthStore.setState({
      user: null,
      status: "unauthenticated",
      isAuthenticated: false,
      isSessionExpired: false,
      hasCheckedSession: true,
      isLoading: false,
    });
    rerender(
      <AuthGuard>
        <div>Secret Library Content</div>
      </AuthGuard>
    );
    expect(screen.queryByText("Secret Library Content")).not.toBeInTheDocument();
    expect(replaceMock).toHaveBeenCalledWith("/login?next=%2Flibrary");

    replaceMock.mockClear();
    useAuthStore.setState({
      user: null,
      status: "expired",
      isAuthenticated: false,
      isSessionExpired: true,
      hasCheckedSession: true,
      isLoading: false,
    });
    rerender(
      <AuthGuard>
        <div>Secret Library Content</div>
      </AuthGuard>
    );
    expect(replaceMock).toHaveBeenCalledWith("/login?next=%2Flibrary&error=session_expired");
  });

  it("renders theme-matched ReamoraMagicScreen and LandingMagicEntrance cleanly", () => {
    const { unmount } = render(
      <ReamoraMagicScreen
        message="Opening your sanctuary..."
        submessage="Every page holds a world."
      />
    );

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Opening your sanctuary...");
    expect(status).toHaveTextContent("Every page holds a world.");
    expect(status.getAttribute("style")).toContain("--reamora-magic-bg");
    unmount();

    const onRevealStart = vi.fn();
    render(
      <MagicTransitionProvider>
        <LandingMagicEntrance onRevealStart={onRevealStart} />
        <a href="/explore">Go Explore</a>
      </MagicTransitionProvider>
    );

    expect(screen.getAllByText(/Every page holds a world/i).length).toBeGreaterThan(0);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onRevealStart).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("link", { name: "Go Explore" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("reserves PublicHeader auth actions while session is unresolved to prevent signed-out flicker", () => {
    useAuthStore.setState({
      user: null,
      status: "loading",
      isAuthenticated: false,
      isSessionExpired: false,
      hasCheckedSession: false,
      isLoading: true,
    });

    const { rerender } = render(<PublicHeader />);
    expect(screen.queryByRole("link", { name: /Sign in/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Get started/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open Library/i })).not.toBeInTheDocument();

    useAuthStore.setState({
      user: {
        id: "u-1",
        email: "reader@reamora.app",
        displayName: "Aryan",
        avatarUrl: null,
        createdAt: "2026-12-26T00:00:00.000Z",
        updatedAt: "2026-12-26T00:00:00.000Z",
      },
      status: "authenticated",
      isAuthenticated: true,
      isSessionExpired: false,
      hasCheckedSession: true,
      isLoading: false,
    });
    rerender(<PublicHeader />);
    expect(screen.getByRole("link", { name: /Open Library/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Sign in/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore" })).toHaveAttribute("href", "/#explore");
    expect(screen.getByRole("link", { name: "Features" })).toHaveAttribute("href", "/#features");
    expect(screen.getByRole("link", { name: "About" })).toHaveAttribute("href", "/#about");

    useAuthStore.setState({
      user: null,
      status: "unauthenticated",
      isAuthenticated: false,
      isSessionExpired: false,
      hasCheckedSession: true,
      isLoading: false,
    });
    rerender(<PublicHeader />);
    expect(screen.getByRole("link", { name: /Sign in/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Get started/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explore" })).toHaveAttribute("href", "/#explore");
    expect(screen.getByRole("link", { name: "Features" })).toHaveAttribute("href", "/#features");
    expect(screen.getByRole("link", { name: "About" })).toHaveAttribute("href", "/#about");
  });

  it("renders Developer and Contact section social links for Hemant Wadhwa and Tathagat Aryan cleanly", () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );

    try {
      const { container } = render(<LandingSections catalogueByTitle={{}} />);

      const expectedLinks = [
        ["Hemant Wadhwa on GitHub", "https://github.com/wadhwahemant"],
        [
          "Hemant Wadhwa on LinkedIn",
          "https://www.linkedin.com/in/hemant-wadhwa-5633b3429/",
        ],
        ["Hemant Wadhwa on X", "https://x.com/hemant__wadhwa"],
        ["Tathagat Aryan on GitHub", "https://github.com/Aryan689t"],
        [
          "Tathagat Aryan on LinkedIn",
          "https://www.linkedin.com/in/tathagat-aryan-4993a1286/",
        ],
        ["Tathagat Aryan on X", "https://x.com/Aryan689t"],
      ] as const;

      const devSection = container.querySelector("#developers") as HTMLElement;
      const contactSection = container.querySelector("#contact") as HTMLElement;
      expect(devSection).not.toBeNull();
      expect(contactSection).not.toBeNull();

      for (const section of [devSection, contactSection]) {
        const scoped = within(section);
        for (const [label, href] of expectedLinks) {
          const link = scoped.getByRole("link", { name: label });
          expect(link).toHaveAttribute("href", href);
          expect(link).toHaveAttribute("target", "_blank");
          expect(link).toHaveAttribute("rel", "noopener noreferrer");
        }
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
