import Link from "next/link";
import { ROUTES } from "@/constants";

export default function RootPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <Link
        href={ROUTES.APP_HOME}
        className="rounded-full border border-border bg-card px-5 py-2 text-sm font-medium hover:bg-muted"
      >
        Continue to Reamora
      </Link>
    </main>
  );
}
