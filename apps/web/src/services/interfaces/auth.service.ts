import type { User } from "@/types";

export interface LoginInput {
  email: string;
  password: string;
}

export interface SignupInput {
  displayName: string;
  email: string;
  password: string;
}

export interface UpdateProfileInput {
  displayName?: string;
  avatarUrl?: string | null;
}

export interface AuthProvidersStatus {
  email: boolean;
  google: boolean;
}

export interface OAuthSessionResult {
  user: User;
  isNewUser: boolean;
}

export interface GoogleLinkContext {
  required: boolean;
  provider: "google";
  emailHint: string | null;
  expiresAt: string | null;
}

export interface IAuthService {
  getCurrentUser(): Promise<User | null>;
  getAuthProviders(): Promise<AuthProvidersStatus>;
  getGoogleAuthUrl(nextPath?: string, mode?: "login" | "signup" | "link"): string;
  completeGoogleSession(code?: string): Promise<OAuthSessionResult>;
  getGoogleLinkContext(): Promise<GoogleLinkContext>;
  linkGoogleAccount(password: string): Promise<User>;
  refreshSession(): Promise<User | null>;
  login(input: LoginInput): Promise<User>;
  signup(input: SignupInput): Promise<User>;
  logout(): Promise<void>;
  logoutAll(): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  updateProfile(input: UpdateProfileInput): Promise<User>;
}
