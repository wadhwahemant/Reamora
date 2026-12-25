import type { Metadata } from "next";
import { ForgotPasswordView } from "@/features/auth";

export const metadata: Metadata = {
  title: "Reset Password",
  description: "Request a Reamora password reset link.",
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordView />;
}
