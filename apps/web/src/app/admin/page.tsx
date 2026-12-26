import type { Metadata } from "next";
import { AdminDashboardView } from "@/features/admin/components/AdminDashboardView";

export const metadata: Metadata = {
  title: "Admin Dashboard",
  description: "Manage and publish books in the Reamora public catalogue.",
};

export default function AdminPage() {
  return <AdminDashboardView />;
}
