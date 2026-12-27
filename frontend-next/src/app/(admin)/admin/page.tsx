"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  MessageCircle,
  RotateCcw,
  Send,
  Settings2,
  UserRoundCheck,
} from "lucide-react";

import {
  getAdminOverview,
  listAdminBotIntegrations,
  listAdminCompanies,
  listAdminConversations,
} from "@/lib/api/admin";
import { queryKeys } from "@/lib/api/queryKeys";
import { formatRelativeDate } from "@/lib/utils/dates";
import { cn } from "@/lib/utils/cn";

import { AdminMetricCards } from "@/components/admin/AdminMetricCards";
import { AdminErrorsFeed } from "@/components/admin/AdminErrorsFeed";
import { resolveAdminConversationChannel } from "@/components/admin/AdminConversationsTable";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const AdminOverviewCharts = dynamic(
  () => import("@/components/admin/AdminOverviewCharts").then((mod) => mod.AdminOverviewCharts),
  {
    ssr: false,
    loading: () => <LoadingState label="Loading analytics charts..." />,
  },
);

function getStatusPillClass(status?: string | null) {
  switch (String(status || "").toUpperCase()) {
    case "ACTIVE":
      return "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200";
    case "SUSPENDED":
      return "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200";
    case "BLOCKED":
      return "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200";
    default:
      return "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200";
  }
}

export default function AdminOverviewPage() {
  const overviewQuery = useQuery({ queryKey: queryKeys.admin.overview, queryFn: getAdminOverview });
  const companiesQuery = useQuery({ queryKey: queryKeys.admin.companies, queryFn: listAdminCompanies });
  const botsQuery = useQuery({ queryKey: queryKeys.admin.bots, queryFn: listAdminBotIntegrations });
  const conversationsQuery = useQuery({
    queryKey: queryKeys.admin.conversations,
    queryFn: () => listAdminConversations(),
  });

  const isRefreshing =
    overviewQuery.isFetching ||
    companiesQuery.isFetching ||
    botsQuery.isFetching ||
    conversationsQuery.isFetching;

  const handleRefresh = () => {
    void Promise.all([
      overviewQuery.refetch(),
      companiesQuery.refetch(),
      botsQuery.refetch(),
      conversationsQuery.refetch(),
    ]);
  };

  if (overviewQuery.isLoading || companiesQuery.isLoading || botsQuery.isLoading || conversationsQuery.isLoading) {
    return <LoadingState label="Loading admin overview..." />;
  }

  if (overviewQuery.isError || companiesQuery.isError || botsQuery.isError || conversationsQuery.isError) {
    return <ErrorState description="Failed to load admin overview." />;
  }

  const recentCompanies = (companiesQuery.data || []).slice(0, 5);
  const recentConversations = (conversationsQuery.data || []).slice(0, 8);

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Admin Overview</h1>
          <p className="text-sm text-slate-500 mt-1">
            Platform-owner visibility across companies, bots, conversations, and operational metrics.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={isRefreshing}
            onClick={handleRefresh}
            className="h-10 rounded-xl px-4 border-slate-200 text-slate-600 bg-white"
          >
            <RotateCcw className={cn("size-4 mr-2", isRefreshing && "animate-spin")} />
            {isRefreshing ? "Refreshing..." : "Refresh Data"}
          </Button>
          <Button asChild className="h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm px-4">
            <Link href="/admin/settings">
              <Settings2 className="mr-2 size-4" />
              Platform Settings
            </Link>
          </Button>
        </div>
      </div>

      <AdminMetricCards overview={overviewQuery.data || {}} />

      <AdminOverviewCharts overview={overviewQuery.data || {}} />

      <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col">
          <div className="border-b border-slate-200 bg-slate-50/50 px-5 py-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="size-4 text-indigo-500" />
              <h3 className="font-semibold text-slate-900">Recent Companies</h3>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-600">
                {(companiesQuery.data || []).length}
              </span>
            </div>
            <Link
              href="/admin/companies"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Manage all companies
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {recentCompanies.length > 0 ? (
            <div className="divide-y divide-slate-200">
              {recentCompanies.map((company) => {
                const normalizedStatus = String(company.status || "UNKNOWN").toUpperCase();
                return (
                  <Link
                    key={company.id}
                    href={`/admin/companies/${company.id}`}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {company.company_name || company.username}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {company.username} · {company.project_count || 0} projects · {company.bot_count || 0} bots
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium capitalize",
                          getStatusPillClass(normalizedStatus),
                        )}
                      >
                        {normalizedStatus.toLowerCase()}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-slate-500">No companies registered yet.</div>
          )}
        </div>

        <AdminErrorsFeed bots={botsQuery.data || []} viewAllHref="/admin/bots?filter=errors" />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50/50 px-5 py-4 flex items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-900">Recent Platform Conversations</h2>
          <Link
            href="/admin/conversations"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            View all conversations
            <ArrowRight className="size-3.5" />
          </Link>
        </div>

        {recentConversations.length > 0 ? (
          <div className="divide-y divide-slate-200">
            {recentConversations.map((conversation) => {
              const channel = resolveAdminConversationChannel(conversation);
              return (
                <Link
                  key={conversation.id}
                  href={`/admin/conversations/${conversation.id}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">Conversation #{conversation.id}</span>
                      <Badge
                        variant="outline"
                        className={
                          channel === "whatsapp"
                            ? "gap-1 border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "gap-1 border-sky-200 bg-sky-50 text-sky-700"
                        }
                      >
                        {channel === "whatsapp" ? (
                          <MessageCircle className="size-3" />
                        ) : (
                          <Send className="size-3" />
                        )}
                        {channel === "whatsapp" ? "WhatsApp" : "Telegram"}
                      </Badge>
                      {conversation.needs_human ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
                          <UserRoundCheck className="size-3" />
                          Human requested
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-500">
                      Company #{conversation.owner_id} · Project #{conversation.project_id} ·{" "}
                      {formatRelativeDate(conversation.last_message_at || conversation.created_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <StatusBadge status={conversation.status} />
                    <ArrowRight className="size-4 text-slate-400" />
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="p-12 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-slate-50 text-slate-400 mb-4">
              <Building2 className="size-6" />
            </div>
            <h3 className="text-sm font-medium text-slate-900">No conversations</h3>
            <p className="mt-1 text-sm text-slate-500">
              No cross-company conversations have been recorded yet.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
