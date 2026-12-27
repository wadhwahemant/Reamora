import { AppError } from "@/lib/errors";
import { mockUsers } from "@/mocks";
import type { User } from "@/types";
import type {
  AuthProvidersStatus,
  GoogleLinkContext,
  IAuthService,
  LoginInput,
  OAuthSessionResult,
  SignupInput,
  UpdateProfileInput,
} from "../interfaces/auth.service";

const delay = (ms = 200) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockAuthService implements IAuthService {
  private currentUser: User | null = { ...mockUsers[0] };

  async getCurrentUser(): Promise<User | null> {
    await delay(100);
    return this.currentUser ? { ...this.currentUser } : null;
  }

  async getAuthProviders(): Promise<AuthProvidersStatus> {
    await delay(50);
    return { email: true, google: true };
  }

  getGoogleAuthUrl(nextPath = "/home"): string {
    return `/auth/callback?oauth=google&next=${encodeURIComponent(nextPath)}`;
  }

  async completeGoogleSession(_code?: string): Promise<OAuthSessionResult> {
    await delay(100);
    const user = { ...mockUsers[0] };
    this.currentUser = user;
    return { user, isNewUser: false };
  }

  async getGoogleLinkContext(): Promise<GoogleLinkContext> {
    return {
      required: false,
      provider: "google",
      emailHint: null,
      expiresAt: null,
    };
  }

  async linkGoogleAccount(_password: string): Promise<User> {
    await delay(100);
    const user = { ...mockUsers[0] };
    this.currentUser = user;
    return user;
  }

  async refreshSession(): Promise<User | null> {
    return this.getCurrentUser();
  }

  async login(input: LoginInput): Promise<User> {
    await delay(250);
    if (!input.email || !input.password) {
      throw new AppError("Email and password are required.", "VALIDATION_ERROR", 400);
    }
    const existing = mockUsers.find((u) => u.email.toLowerCase() === input.email.toLowerCase());
    this.currentUser = existing
      ? { ...existing }
      : {
          ...mockUsers[0],
          email: input.email,
          displayName: input.email.split("@")[0] || "Reader",
        };
    return { ...this.currentUser };
  }

  async signup(input: SignupInput): Promise<User> {
    await delay(300);
    if (!input.email || !input.password || !input.displayName) {
      throw new AppError("All registration fields are required.", "VALIDATION_ERROR", 400);
    }
    this.currentUser = {
      id: `user-${Date.now()}`,
      email: input.email,
      displayName: input.displayName,
      avatarUrl: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return { ...this.currentUser };
  }

  async logout(): Promise<void> {
    await delay(100);
    this.currentUser = null;
  }

  async logoutAll(): Promise<void> {
    await this.logout();
  }

  async requestPasswordReset(email: string): Promise<void> {
    await delay(200);
    if (!email) {
      throw new AppError("Email is required.", "VALIDATION_ERROR", 400);
    }
  }

  async updateProfile(input: UpdateProfileInput): Promise<User> {
    await delay(200);
    if (!this.currentUser) {
      throw new AppError("No authenticated user.", "UNAUTHORIZED", 401);
    }
    this.currentUser = {
      ...this.currentUser,
      ...input,
      updatedAt: new Date().toISOString(),
    };
    return { ...this.currentUser };
  }
}
