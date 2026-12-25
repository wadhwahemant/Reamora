import type { Metadata } from "next";
import { SignupView } from "@/features/auth";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Create a private Reamora library and begin listening.",
};

export default function SignupPage() {
  return <SignupView />;
}
