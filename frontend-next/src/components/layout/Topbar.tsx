"use client";

import Link from "next/link";
import { ArrowLeftRight, LogOut, UserRound } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MobileNav } from "@/components/layout/MobileNav";
import { getNavigationItems, type NavItem } from "@/components/layout/Sidebar";
import { canAccessAdmin, formatUserRole } from "@/lib/auth/permissions";
import { useAuthStore } from "@/store/auth-store";

export function Topbar({
  variant,
  items,
}: {
  variant: "company" | "admin";
  items?: NavItem[];
}) {
  const user = useAuthStore((state) => state.currentUser);
  const clearSession = useAuthStore((state) => state.clearSession);
  const navItems = items ?? getNavigationItems(variant, user);

  const initials = (user?.company_name || user?.username || "A").slice(0, 2).toUpperCase();
  const displayName = user?.company_name || user?.username || "Answerly";
  const roleName = formatUserRole(user);
  const isOwner = canAccessAdmin(user);

  return (
    <header className="sticky top-0 z-20 bg-background/92 pb-2 pt-4 backdrop-blur">
      <div className="flex items-center justify-between gap-4 px-4 md:px-6 xl:px-7">
        <div className="flex items-center gap-3 lg:hidden">
          <MobileNav items={navItems} />
        </div>
        <div className="hidden flex-1 lg:flex" />

        <div className="flex items-center gap-4 pl-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-3 rounded-full p-1 pr-3 text-left outline-none transition-colors hover:bg-slate-100">
                <div className="flex size-9 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">
                  {initials}
                </div>
                <div className="hidden md:block">
                  <p className="text-sm font-semibold leading-tight text-slate-900">{displayName}</p>
                  <p className="text-xs text-slate-500">{roleName}</p>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem asChild>
                <Link href="/account">
                  <UserRound className="mr-2 size-4" />
                  Account Settings
                </Link>
              </DropdownMenuItem>
              {isOwner ? (
                <DropdownMenuItem asChild>
                  <Link href={variant === "admin" ? "/dashboard" : "/admin"}>
                    <ArrowLeftRight className="mr-2 size-4" />
                    {variant === "admin" ? "Company Workspace" : "Admin Console"}
                  </Link>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-red-600 focus:text-red-600"
                onClick={() => {
                  clearSession();
                  window.location.replace("/login");
                }}
              >
                <LogOut className="mr-2 size-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
