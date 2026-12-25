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

export interface IAuthService {
  getCurrentUser(): Promise<User | null>;
  login(input: LoginInput): Promise<User>;
  signup(input: SignupInput): Promise<User>;
  logout(): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  updateProfile(input: UpdateProfileInput): Promise<User>;
}
