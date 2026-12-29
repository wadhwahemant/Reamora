"use client";

import { Bell, Menu, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { SearchBar } from "@/components/shared/SearchBar";
import { UserMenu } from "@/components/shared/UserMenu";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { EnchantedStreakWidget } from "@/features/streaks";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores";
import { SidebarContent, type SidebarNavItem } from "./Sidebar";

interface TopbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  activeItemId: string;
  onSelectNav: (item: SidebarNavItem) => void;
  mobileMenuOpen: boolean;
  onMobileMenuOpenChange: (open: boolean) => void;
  userName?: string;
  userEmail?: string;
  userAvatarUrl?: string | null;
}

export function Topbar({
  searchQuery,
  onSearchChange,
  isDark,
  onToggleTheme,
  activeItemId,
  onSelectNav,
  mobileMenuOpen,
  onMobileMenuOpenChange,
  userName,
  userEmail,
  userAvatarUrl,
}: TopbarProps) {
  const isDemo = useAuthStore((s) => Boolean(s.user?.isDemo));
  return (
    <header className="relative z-20 flex h-14 w-full items-center gap-2 px-3.5 sm:gap-4 sm:px-8 lg:px-10">
      {/* Mobile / Tablet menu trigger */}
      <div className="lg:hidden">
        <Sheet open={mobileMenuOpen} onOpenChange={onMobileMenuOpenChange}>
          <SheetTrigger
            aria-label="Open navigation menu"
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "h-9 w-9 text-foreground"
            )}
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} />
          </SheetTrigger>
          <SheetContent side="left" className="w-[224px] border-r-0 p-0">
            <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
            <SidebarContent
              activeItemId={activeItemId}
              onSelectNav={(item) => {
                onSelectNav(item);
                onMobileMenuOpenChange(false);
              }}
              userName={userName}
              userEmail={userEmail}
              userAvatarUrl={userAvatarUrl}
            />
          </SheetContent>
        </Sheet>
      </div>

      {/* Subtle left hairline */}
      <div className="hidden flex-1 border-b border-border/60 sm:block" />

      {/* Right utility controls */}
      <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2 sm:flex-initial sm:gap-3">
        <SearchBar
          value={searchQuery}
          onChange={onSearchChange}
          className="min-w-0 max-w-[140px] flex-1 sm:max-w-[230px]"
        />

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card/75 text-foreground/80 backdrop-blur-sm transition-colors hover:bg-card hover:text-foreground"
        >
          {isDark ? (
            <Sun className="h-[17px] w-[17px]" strokeWidth={1.75} />
          ) : (
            <Moon className="h-[17px] w-[17px]" strokeWidth={1.75} />
          )}
        </button>

        <button
          type="button"
          aria-label="Notifications"
          onClick={() => toast.message("Your library and reading progress are up to date.")}
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card/75 text-foreground/80 backdrop-blur-sm transition-colors hover:bg-card hover:text-foreground sm:inline-flex"
        >
          <Bell className="h-[17px] w-[17px]" strokeWidth={1.75} />
        </button>

        <EnchantedStreakWidget className="shrink-0" />

        {isDemo && (
          <span
            title="Signed in with the shared reviewer demo account"
            className="hidden shrink-0 items-center rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary sm:inline-flex"
          >
            Demo Account
          </span>
        )}

        <UserMenu name={userName} email={userEmail} avatarUrl={userAvatarUrl} />
      </div>
    </header>
  );
}
