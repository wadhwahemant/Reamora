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
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/shared/Logo";
import { UserMenu } from "@/components/shared/UserMenu";
import { ROUTES } from "@/constants";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores";

export interface SidebarNavItem {
  id: string;
  label: string;
  href: string;
  icon: "home" | "explore" | "ecollection" | "library" | "narrators" | "settings" | "about" | "admin";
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
    className: cn(
      "h-[17px] w-[17px] shrink-0 transition-colors",
      active ? "text-white" : "text-[#d2c1dc]/80 group-hover:text-white"
    ),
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
    case "admin":
      return <ShieldCheck {...props} />;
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
  const isAdmin = useAuthStore((s) => s.user?.role === "ADMIN");

  const isItemActive = (item: SidebarNavItem) => {
    if (activeItemId) return item.id === activeItemId;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const renderItem = (item: SidebarNavItem) => {
    const isActive = isItemActive(item);
    const classes = cn(
      "group flex w-full items-center gap-3 rounded-full px-3.5 py-2.5 text-left text-[13.5px] transition-all duration-200",
      isActive
        ? "bg-gradient-to-r from-[#6c4c82] to-[#563a6a] font-medium text-white shadow-[0_6px_18px_rgba(108,76,130,0.38)]"
        : "font-normal text-[#ddd0e5]/85 hover:bg-white/10 hover:text-white"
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
    <div
      className="relative flex h-full flex-col justify-between overflow-hidden px-4 py-6 text-[#f6eef3]"
      style={{
        background:
          "linear-gradient(180deg, #271932 0%, #20132a 55%, #160d1e 100%)",
      }}
    >
      {/* Subtle literary arch & botanical silhouette */}
      <svg
        aria-hidden="true"
        viewBox="0 0 220 200"
        className="pointer-events-none absolute bottom-14 left-0 w-full opacity-20"
        fill="none"
      >
        <path
          d="M24 200V95C24 52 54 22 92 22C130 22 160 52 160 95V200"
          stroke="#9e7cb5"
          strokeWidth="1.2"
        />
        <path
          d="M42 200V100C42 66 64 42 92 42C120 42 142 66 142 100V200"
          stroke="#7e5f94"
          strokeWidth="1"
        />
        <path
          d="M150 200C156 170 172 152 192 144C182 162 178 180 178 200H150Z"
          fill="#624678"
        />
      </svg>

      <div className="relative z-10">
        <div className="mb-8 flex justify-center">
          <Logo className="text-[#f6eef3]" />
        </div>

        <nav aria-label="Main navigation" className="flex flex-col gap-1.5">
          {PRIMARY_SIDEBAR_ITEMS.map(renderItem)}
          {isAdmin &&
            renderItem({
              id: "admin",
              label: "Admin Dashboard",
              href: ROUTES.ADMIN,
              icon: "admin",
              implemented: true,
            })}
        </nav>
      </div>

      <div className="relative z-10 flex flex-col gap-3">
        <div className="mx-2 border-t border-white/10" />

        <nav aria-label="Secondary navigation" className="flex flex-col gap-1">
          {SECONDARY_SIDEBAR_ITEMS.map(renderItem)}
        </nav>

        <div className="px-1.5 pt-2 text-[#f6eef3]">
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
        "hidden w-[var(--reamora-sidebar-width)] shrink-0 border-r border-white/10 lg:block",
        className
      )}
    >
      <div className="sticky top-0 h-screen">
        <SidebarContent {...props} />
      </div>
    </aside>
  );
}
