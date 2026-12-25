"use client";

import { Menu, Moon, Sun } from "lucide-react";
import { SearchBar } from "@/components/shared/SearchBar";
import { UserMenu } from "@/components/shared/UserMenu";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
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
  return (
    <header className="flex h-14 w-full items-center gap-4 px-5 sm:px-8 lg:px-12">
      {/* Mobile / Tablet menu trigger */}
      <div className="lg:hidden">
        <Sheet open={mobileMenuOpen} onOpenChange={onMobileMenuOpenChange}>
          <SheetTrigger
            aria-label="Open navigation menu"
            className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "h-9 w-9 text-foreground")}
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} />
          </SheetTrigger>
          <SheetContent side="left" className="w-[220px] p-0">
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

      {/* Subtle left hairline rule matching reference */}
      <div className="hidden flex-1 border-b border-border/80 sm:block" />

      {/* Right utility controls */}
      <div className="ml-auto flex items-center gap-3 sm:gap-4">
        <SearchBar value={searchQuery} onChange={onSearchChange} />

        <div className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
        >
          {isDark ? (
            <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} />
          ) : (
            <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} />
          )}
        </button>

        <UserMenu name={userName} email={userEmail} avatarUrl={userAvatarUrl} />
      </div>
    </header>
  );
}
