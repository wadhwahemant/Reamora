import type { Metadata } from "next";
import { ResetPasswordView } from "@/features/auth";

export const metadata: Metadata = {
  title: "Set New Password",
  description: "Choose a new password for your Reamora account.",
};

export default function ResetPasswordPage() {
  return <ResetPasswordView />;
}
