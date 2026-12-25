"use client";

import { useState, type ReactNode } from "react";
import { AuthGuard } from "@/components/shared/auth-session-provider";
import { ReamoraFooter } from "@/components/shared/ReamoraFooter";
import { UploadDialog } from "@/features/dashboard/components/UploadDialog";
import { useAuthStore, useLibraryStore, useSettingsStore } from "@/stores";
import { AudioPlayer } from "./AudioPlayer";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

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

  const isDark = theme === "dark";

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

        <div className="relative flex min-w-0 flex-1 flex-col">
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

          <main className="mx-auto w-full max-w-[var(--reamora-layout-max-width)] flex-1 px-5 pb-10 pt-2 sm:px-8 lg:px-12">
            {children}
          </main>

          <ReamoraFooter className={showAudioPlayer ? "pb-24" : ""} />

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
