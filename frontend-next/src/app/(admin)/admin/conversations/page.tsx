"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { listAdminConversations } from "@/lib/api/admin";
import { queryKeys } from "@/lib/api/queryKeys";

import { AdminConversationsTable } from "@/components/admin/AdminConversationsTable";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { Button } from "@/components/ui/button";

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "escalated", label: "Escalated" },
  { value: "resolved", label: "Resolved" },
] as const;

export default function AdminConversationsPage() {
  const [status, setStatus] = useState<(typeof STATUS_OPTIONS)[number]["value"]>("all");

  const query = useQuery({
    queryKey: [...queryKeys.admin.conversations, status],
    queryFn: () => listAdminConversations(status === "all" ? undefined : { status }),
  });

  if (query.isLoading) {
    return <LoadingState label="Loading admin conversations..." />;
  }

  if (query.isError) {
    return <ErrorState description="Failed to load admin conversations." />;
  }

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Read-only"
        title="Admin Conversations"
        description="Cross-company conversation visibility for platform owners."
        actions={
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
            {STATUS_OPTIONS.map((option) => (
              <Button
                key={option.value}
                type="button"
                size="sm"
                variant={status === option.value ? "default" : "ghost"}
                onClick={() => setStatus(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        }
      />

      <AdminConversationsTable
        conversations={query.data || []}
        emptyTitle="No conversations found"
        emptyDescription={
          status === "all"
            ? "No cross-company conversations have been recorded yet."
            : `No conversations with status "${status}" were found.`
        }
      />
    </div>
  );
}
