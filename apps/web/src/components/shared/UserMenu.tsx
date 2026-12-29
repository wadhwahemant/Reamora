"use client";

import { ChevronDown, LogOut, Settings, ShieldCheck, User as UserIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { notifyAuthBroadcast } from "@/components/shared/auth-session-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROUTES } from "@/constants";
import { clearCsrfToken } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { services } from "@/services";
import { useAuthStore, useLibraryStore, useStreakStore } from "@/stores";

interface UserMenuProps {
  name?: string;
  email?: string;
  avatarUrl?: string | null;
  align?: "start" | "end";
  className?: string;
}

export function UserMenu({
  name = "Reader",
  email = "",
  avatarUrl = null,
  align = "end",
  className,
}: UserMenuProps) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const resetLibrary = useLibraryStore((s) => s.resetLibrary);
  const isAdmin = user?.role === "ADMIN";
  const initial = name.trim().charAt(0).toUpperCase() || "R";

  const handleSignOut = async () => {
    try {
      await services.auth.logout();
      clearCsrfToken();
      clearAuth();
      resetLibrary();
      useStreakStore.getState().resetStreak();
      notifyAuthBroadcast("signed_out");
      toast.success("Signed out.");
      router.replace(ROUTES.LOGIN);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to sign out.";
      toast.error(msg);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Open user menu"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full py-0.5 pr-1 text-foreground transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className
        )}
      >
        <Avatar className="h-8 w-8 bg-card/90 text-foreground shadow-xs">
          {avatarUrl ? (
            <AvatarImage
              src={avatarUrl}
              alt={name}
              referrerPolicy="no-referrer"
            />
          ) : null}
          <AvatarFallback className="bg-card text-xs font-semibold text-foreground">
            {initial}
          </AvatarFallback>
        </Avatar>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.75} />
        {isAdmin && (
          <span
            aria-label="Administrator badge"
            className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-primary"
          >
            <ShieldCheck className="h-3 w-3" />
            <span>ADMIN</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-56 bg-card">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium leading-none text-foreground">{name}</p>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-primary">
                    ADMIN
                  </span>
                )}
              </div>
              {email && (
                <p className="truncate text-xs leading-none text-muted-foreground">{email}</p>
              )}
              {isAdmin && (
                <p className="text-[11px] font-medium text-primary">
                  Logged in as Administrator
                </p>
              )}
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {isAdmin && (
          <DropdownMenuItem
            onClick={() => router.push(ROUTES.ADMIN)}
            className="cursor-pointer font-medium text-primary"
          >
            <ShieldCheck className="mr-2 h-4 w-4" />
            <span>Admin Dashboard</span>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={() => router.push(ROUTES.PROFILE)}
          className="cursor-pointer"
        >
          <UserIcon className="mr-2 h-4 w-4" />
          <span>Profile</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => router.push(ROUTES.SETTINGS)}
          className="cursor-pointer"
        >
          <Settings className="mr-2 h-4 w-4" />
          <span>Settings</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void handleSignOut()} className="cursor-pointer">
          <LogOut className="mr-2 h-4 w-4" />
          <span>Sign out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
