"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AudioLines,
  BookOpen,
  Compass,
  FolderOpen,
  Home,
  Info,
  Settings,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/shared/Logo";
import { UserMenu } from "@/components/shared/UserMenu";
import { ROUTES } from "@/constants";
import { cn } from "@/lib/utils";

export interface SidebarNavItem {
  id: string;
  label: string;
  href: string;
  icon: "home" | "explore" | "ecollection" | "library" | "narrators" | "settings" | "about";
  implemented?: boolean;
}

export const PRIMARY_SIDEBAR_ITEMS: SidebarNavItem[] = [
  { id: "home", label: "Home", href: ROUTES.APP_HOME, icon: "home", implemented: true },
  { id: "explore", label: "Explore", href: ROUTES.EXPLORE, icon: "explore", implemented: true },
  {
    id: "ecollection",
    label: "E-Collection",
    href: ROUTES.E_COLLECTION,
    icon: "ecollection",
    implemented: true,
  },
  { id: "library", label: "Library", href: ROUTES.LIBRARY, icon: "library", implemented: true },
  {
    id: "narrators",
    label: "Explore Narrators",
    href: ROUTES.NARRATORS,
    icon: "narrators",
    implemented: true,
  },
];

export const SECONDARY_SIDEBAR_ITEMS: SidebarNavItem[] = [
  { id: "settings", label: "Settings", href: ROUTES.SETTINGS, icon: "settings", implemented: true },
  { id: "about", label: "About", href: ROUTES.ABOUT, icon: "about", implemented: true },
];

function NavIcon({ icon, active }: { icon: SidebarNavItem["icon"]; active: boolean }) {
  const props = {
    className: cn("h-[17px] w-[17px] shrink-0", active ? "text-foreground" : "text-foreground/75"),
    strokeWidth: 1.65,
  };

  switch (icon) {
    case "home":
      return <Home {...props} />;
    case "explore":
      return <Compass {...props} />;
    case "ecollection":
      return <FolderOpen {...props} />;
    case "library":
      return <BookOpen {...props} />;
    case "narrators":
      return <AudioLines {...props} />;
    case "settings":
      return <Settings {...props} />;
    case "about":
      return <Info {...props} />;
  }
}

interface SidebarContentProps {
  activeItemId?: string;
  onSelectNav?: (item: SidebarNavItem) => void;
  userName?: string;
  userEmail?: string;
  userAvatarUrl?: string | null;
}

export function SidebarContent({
  activeItemId,
  onSelectNav,
  userName,
  userEmail,
  userAvatarUrl,
}: SidebarContentProps) {
  const pathname = usePathname();

  const isItemActive = (item: SidebarNavItem) => {
    if (activeItemId) return item.id === activeItemId;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const renderItem = (item: SidebarNavItem) => {
    const isActive = isItemActive(item);
    const classes = cn(
      "flex w-full items-center gap-3 rounded-full px-3.5 py-2 text-left text-[13.5px] transition-colors",
      isActive
        ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
        : "font-normal text-foreground/80 hover:bg-sidebar-accent/55 hover:text-foreground"
    );

    if (!item.implemented) {
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            onSelectNav?.(item);
            toast.info("Reamora v1.0.0 — AI-powered listening-first reading platform.");
          }}
          className={classes}
        >
          <NavIcon icon={item.icon} active={isActive} />
          <span className="leading-snug">{item.label}</span>
        </button>
      );
    }

    return (
      <Link
        key={item.id}
        href={item.href}
        onClick={() => onSelectNav?.(item)}
        aria-current={isActive ? "page" : undefined}
        className={classes}
      >
        <NavIcon icon={item.icon} active={isActive} />
        <span className="leading-snug">{item.label}</span>
      </Link>
    );
  };

  return (
    <div className="flex h-full flex-col justify-between bg-sidebar px-4 py-7 text-sidebar-foreground">
      <div>
        <div className="mb-9 flex justify-center">
          <Logo />
        </div>

        <nav aria-label="Main navigation" className="flex flex-col gap-1.5">
          {PRIMARY_SIDEBAR_ITEMS.map(renderItem)}
        </nav>
      </div>

      <div className="flex flex-col gap-3">
        <div className="mx-2 border-t border-sidebar-border" />

        <nav aria-label="Secondary navigation" className="flex flex-col gap-1">
          {SECONDARY_SIDEBAR_ITEMS.map(renderItem)}
        </nav>

        <div className="px-2 pt-2">
          <UserMenu
            name={userName}
            email={userEmail}
            avatarUrl={userAvatarUrl}
            align="start"
          />
        </div>
      </div>
    </div>
  );
}

interface SidebarProps extends SidebarContentProps {
  className?: string;
}

export function Sidebar({ className, ...props }: SidebarProps) {
  return (
    <aside
      className={cn(
        "hidden w-[var(--reamora-sidebar-width)] shrink-0 border-r border-sidebar-border/80 lg:block",
        className
      )}
    >
      <div className="sticky top-0 h-screen">
        <SidebarContent {...props} />
      </div>
    </aside>
  );
}
