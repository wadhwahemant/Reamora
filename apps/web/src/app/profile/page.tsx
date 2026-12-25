import type { Metadata } from "next";
import { ProfileView } from "@/features/profile";

export const metadata: Metadata = {
  title: "Profile",
  description: "Manage your Reamora profile and view reading activity.",
};

export default function ProfilePage() {
  return <ProfileView />;
}
