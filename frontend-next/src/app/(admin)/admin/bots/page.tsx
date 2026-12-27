"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Bot, Search } from "lucide-react";

import { listAdminBotIntegrations } from "@/lib/api/admin";
import { queryKeys } from "@/lib/api/queryKeys";

import { AdminBotsTable } from "@/components/admin/AdminBotsTable";
import { AdminErrorsFeed } from "@/components/admin/AdminErrorsFeed";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function AdminBotsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = searchParams.get("filter") === "errors" ? "errors" : "all";
  const [errorSearch, setErrorSearch] = useState("");

  const query = useQuery({
    queryKey: queryKeys.admin.bots,
    queryFn: listAdminBotIntegrations,
  });

  const bots = useMemo(() => query.data || [], [query.data]);
  const erroredBots = useMemo(() => bots.filter((bot) => Boolean(bot.last_error)), [bots]);
  const filteredErrorBots = useMemo(() => {
    const q = errorSearch.trim().toLowerCase();
    if (!q) return erroredBots;
    return erroredBots.filter((bot) =>
      [bot.name, bot.owner_username || "", String(bot.owner_id), String(bot.project_id), bot.last_error || ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [erroredBots, errorSearch]);

  const handleTabChange = (nextTab: string) => {
    if (nextTab === "errors") {
      router.replace("/admin/bots?filter=errors", { scroll: false });
    } else {
      router.replace("/admin/bots", { scroll: false });
    }
  };

  if (query.isLoading) {
    return <LoadingState label="Loading admin bots..." />;
  }

  if (query.isError) {
    return <ErrorState description="Failed to load admin bots." />;
  }

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Platform inventory"
        title="Admin Bots"
        description="Cross-company bot inventory and active integration error tracking."
      />

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-5">
        <TabsList>
          <TabsTrigger value="all" className="gap-2">
            <Bot className="size-4" />
            All Bots
            <Badge variant="secondary" className="ml-1 rounded-md px-1.5 py-0 text-xs">
              {bots.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="errors" className="gap-2">
            <AlertCircle className="size-4 text-rose-500" />
            With Errors
            <Badge
              variant={erroredBots.length > 0 ? "destructive" : "secondary"}
              className="ml-1 rounded-md px-1.5 py-0 text-xs"
            >
              {erroredBots.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="all">
          <AdminBotsTable
            bots={bots}
            emptyTitle="No bot integrations"
            emptyDescription="No bot integrations have been configured across companies yet."
          />
        </TabsContent>

        <TabsContent value="errors" className="space-y-4">
          {erroredBots.length > 0 ? (
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={errorSearch}
                onChange={(event) => setErrorSearch(event.target.value)}
                placeholder="Filter bot errors by name, company, or message..."
                className="h-9 bg-white pl-9 text-sm"
              />
            </div>
          ) : null}
          <AdminErrorsFeed bots={filteredErrorBots} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function AdminBotsPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading admin bots..." />}>
      <AdminBotsContent />
    </Suspense>
  );
}
