"use client";

import { type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { RoleGuard } from "@/components/layout/RoleGuard";
import { Sidebar, getNavigationItems } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { canAccessAdmin } from "@/lib/auth/permissions";
import { useAuthStore } from "@/store/auth-store";

export function AppShell({
  variant,
  children,
}: {
  variant: "company" | "admin";
  children: ReactNode;
}) {
  const pathname = usePathname();
  const currentUser = useAuthStore((state) => state.currentUser);
  const effectiveVariant: "company" | "admin" =
    variant === "company" && pathname.startsWith("/security") && canAccessAdmin(currentUser)
      ? "admin"
      : variant;
  const items = getNavigationItems(effectiveVariant, currentUser);

  return (
    <RoleGuard variant={variant}>
      <div className="flex min-h-screen bg-background" suppressHydrationWarning>
        <Sidebar items={items} />
        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <Topbar variant={effectiveVariant} items={items} />
          <main className="flex-1 px-4 py-5 md:px-6 xl:px-7">{children}</main>
        </div>
      </div>
    </RoleGuard>
  );
}
