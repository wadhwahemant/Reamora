"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { AuthGuard } from "@/components/shared/auth-session-provider";
import { UploadDialog } from "@/features/dashboard/components/UploadDialog";
import { useAuthStore, useLibraryStore, useSettingsStore } from "@/stores";
import { AudioPlayer } from "./AudioPlayer";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

interface AppShellProps {
  children: ReactNode;
  searchQuery?: string;
  onSearchChange?: (value: string) => void;
  showAudioPlayer?: boolean;
}

export function AppShell({
  children,
  searchQuery = "",
  onSearchChange,
  showAudioPlayer = true,
}: AppShellProps) {
  const isClient = useIsClient();
  const [localSearch, setLocalSearch] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const user = useAuthStore((s) => s.user);
  const { uploadDialogOpen, setUploadDialogOpen, addUploadedBook } = useLibraryStore();
  const { displayName, email, theme, setTheme } = useSettingsStore();

  const resolvedName = user?.displayName || displayName;
  const resolvedEmail = user?.email || email;
  const resolvedAvatarUrl = user?.avatarUrl ?? null;

  const effectiveSearch = onSearchChange ? searchQuery : localSearch;
  const handleSearch = onSearchChange ?? setLocalSearch;

  const prefersDark =
    isClient && (window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false);
  const isDark = isClient && (theme === "dark" || (theme === "system" && prefersDark));

  const handleToggleTheme = () => {
    setTheme(isDark ? "light" : "dark");
  };

  return (
    <AuthGuard>
      <div className="flex min-h-screen bg-background text-foreground">
        <Sidebar
          userName={resolvedName}
          userEmail={resolvedEmail}
          userAvatarUrl={resolvedAvatarUrl}
        />

        <div
          className="relative flex min-w-0 flex-1 flex-col"
          style={{
            backgroundImage: isDark
              ? "radial-gradient(ellipse at 78% 0%, rgba(128, 92, 152, 0.24) 0%, transparent 55%), radial-gradient(ellipse at 18% 90%, rgba(92, 66, 112, 0.16) 0%, transparent 50%)"
              : "radial-gradient(ellipse at 78% 0%, rgba(188, 158, 206, 0.34) 0%, transparent 55%), radial-gradient(ellipse at 12% 88%, rgba(206, 184, 218, 0.24) 0%, transparent 50%)",
          }}
        >
          <Topbar
            searchQuery={effectiveSearch}
            onSearchChange={handleSearch}
            isDark={isDark}
            onToggleTheme={handleToggleTheme}
            activeItemId=""
            onSelectNav={() => setMobileMenuOpen(false)}
            mobileMenuOpen={mobileMenuOpen}
            onMobileMenuOpenChange={setMobileMenuOpen}
            userName={resolvedName}
            userEmail={resolvedEmail}
            userAvatarUrl={resolvedAvatarUrl}
          />

          <main
            className={`mx-auto w-full max-w-[var(--reamora-layout-max-width)] flex-1 px-5 pt-2 sm:px-8 lg:px-12 ${
              showAudioPlayer ? "pb-24" : "pb-10"
            }`}
          >
            {children}
          </main>

          {showAudioPlayer && <AudioPlayer onOpenUpload={() => setUploadDialogOpen(true)} />}

          <UploadDialog
            open={uploadDialogOpen}
            onOpenChange={setUploadDialogOpen}
            onBookUploaded={(item) =>
              addUploadedBook({
                id: item.id,
                title: item.title,
                author: item.author,
                genre: "Uploaded",
                coverUrl: item.coverUrl,
                progressPercentage: item.progressPercentage,
                chapterLabel: item.chapterLabel,
                durationSeconds: 3600,
                isUploaded: true,
              })
            }
          />
        </div>
      </div>
    </AuthGuard>
  );
}
