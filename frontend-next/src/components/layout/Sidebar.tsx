"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ArrowLeftRight,
  Bot,
  Building2,
  FolderKanban,
  LayoutDashboard,
  MessageCircle,
  MessageSquareText,
  Settings2,
  Shield,
} from "lucide-react";

import { AnswerlyLogo } from "@/components/shared/AnswerlyLogo";
import {
  canAccessAdmin,
  canAccessSecurityCenter,
  formatUserRole,
} from "@/lib/auth/permissions";
import type { CurrentUser } from "@/lib/types/auth";
import { cn } from "@/lib/utils/cn";
import { useAuthStore } from "@/store/auth-store";

export interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  matchPrefixes?: string[];
}

export const companyNav: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/knowledge-bases", label: "Knowledge Bases", icon: FolderKanban },
  { href: "/smart-chat", label: "Smart Chat", icon: MessageCircle },
  {
    href: "/bots",
    label: "Bots & Channels",
    icon: Bot,
    matchPrefixes: ["/bots", "/telegram-bots", "/whatsapp-bots"],
  },
  { href: "/conversations", label: "Conversations", icon: MessageSquareText },
];

export const adminNav: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/companies", label: "Companies & Users", icon: Building2 },
  { href: "/admin/bots", label: "Bots", icon: Bot },
  { href: "/admin/conversations", label: "Conversations", icon: MessageSquareText },
  { href: "/admin/observability", label: "Observability", icon: Activity },
  { href: "/security", label: "Security Center", icon: Shield },
  { href: "/admin/settings", label: "Platform Settings", icon: Settings2 },
];

export function getNavigationItems(
  variant: "company" | "admin",
  user: CurrentUser | null,
): NavItem[] {
  if (variant === "admin") {
    return adminNav;
  }

  if (canAccessSecurityCenter(user)) {
    return [
      ...companyNav,
      { href: "/security", label: "Security Center", icon: Shield },
    ];
  }

  return companyNav;
}

function isNavItemActive(pathname: string, item: NavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }

  if (item.matchPrefixes && item.matchPrefixes.length > 0) {
    return item.matchPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );
  }

  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function Sidebar({
  items,
  embedded = false,
  onNavigate,
}: {
  items: NavItem[];
  embedded?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const user = useAuthStore((state) => state.currentUser);
  const platformMode = items.some((item) => item.href.startsWith("/admin"));

  const finalItems = [...items];
  if (
    !platformMode &&
    canAccessSecurityCenter(user) &&
    !finalItems.some((item) => item.href === "/security")
  ) {
    finalItems.push({ href: "/security", label: "Security Center", icon: Shield });
  }

  const workspaceName = user?.company_name || user?.username || "Workspace";
  const roleLabel = formatUserRole(user);
  const isOwner = canAccessAdmin(user);

  return (
    <aside
      className={cn(
        "w-64 shrink-0 border-r border-slate-200 bg-white text-slate-700 shadow-[4px_0_24px_rgba(0,0,0,0.02)]",
        embedded ? "flex min-h-full flex-col" : "hidden min-h-screen lg:flex lg:flex-col",
      )}
    >
      <div className="px-5 py-8">
        <Link
          href={platformMode ? "/admin" : "/dashboard"}
          onClick={onNavigate}
          className="flex items-center"
        >
          <AnswerlyLogo variant="dark" className="h-8" />
        </Link>
      </div>
      <nav className="flex flex-1 flex-col gap-1.5 px-3">
        {finalItems.map((item) => {
          const Icon = item.icon;
          const active = isNavItemActive(pathname, item);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all duration-200",
                active
                  ? "border border-indigo-100 bg-indigo-50 text-indigo-700 shadow-sm"
                  : "border border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              <Icon
                className={cn("size-[18px]", active ? "text-indigo-600" : "text-slate-400")}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="flex flex-col gap-3 p-4">
        {isOwner ? (
          <Link
            href={platformMode ? "/dashboard" : "/admin"}
            onClick={onNavigate}
            className="group rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
          >
            <div className="flex items-center gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 group-hover:bg-white group-hover:text-indigo-600 group-hover:ring-indigo-200">
                <Building2 className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{workspaceName}</p>
                <p className="truncate text-xs font-medium text-indigo-600">{roleLabel}</p>
                <p className="mt-0.5 truncate text-[11px] text-slate-500 group-hover:text-indigo-600">
                  {platformMode ? "Switch to Company Workspace" : "Switch to Admin Console"}
                </p>
              </div>
              <ArrowLeftRight
                className="size-4 shrink-0 text-slate-400 group-hover:text-indigo-600"
                aria-hidden="true"
              />
            </div>
          </Link>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-sm font-semibold text-slate-700 ring-1 ring-slate-200">
                <Building2 className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{workspaceName}</p>
                <p className="truncate text-xs font-medium text-indigo-600">{roleLabel}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
