"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ExternalLink, MessageCircle, Send } from "lucide-react";

import type { AdminConversation } from "@/lib/types/admin";
import { formatRelativeDate } from "@/lib/utils/dates";

import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function resolveAdminConversationChannel(conversation: AdminConversation): "whatsapp" | "telegram" {
  if (
    String(conversation.channel || "").toLowerCase() === "whatsapp" ||
    conversation.whatsapp_integration_id != null
  ) {
    return "whatsapp";
  }
  return "telegram";
}

export function AdminConversationsTable({
  conversations,
  emptyTitle = "No conversations",
  emptyDescription = "No cross-company conversations match this view.",
}: {
  conversations: AdminConversation[];
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const columnDefs = useMemo<ColumnDef<AdminConversation, unknown>[]>(
    () => [
      {
        accessorKey: "id",
        header: "Conversation",
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-slate-900">#{row.original.id}</p>
            <p className="text-xs text-slate-500">
              {formatRelativeDate(row.original.last_message_at || row.original.created_at)}
            </p>
          </div>
        ),
      },
      {
        id: "channel",
        accessorFn: (row) => resolveAdminConversationChannel(row),
        header: "Channel",
        cell: ({ row }) => {
          const channel = resolveAdminConversationChannel(row.original);
          return (
            <Badge
              variant="outline"
              className={
                channel === "whatsapp"
                  ? "gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "gap-1.5 border-sky-200 bg-sky-50 text-sky-700"
              }
            >
              {channel === "whatsapp" ? <MessageCircle className="size-3" /> : <Send className="size-3" />}
              {channel === "whatsapp" ? "WhatsApp" : "Telegram"}
            </Badge>
          );
        },
      },
      {
        accessorKey: "owner_id",
        header: "Company",
        cell: ({ row }) => (
          <Link
            href={`/admin/companies/${row.original.owner_id}`}
            className="font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
          >
            Company #{row.original.owner_id}
          </Link>
        ),
      },
      {
        accessorKey: "project_id",
        header: "Project",
        cell: ({ row }) => <span className="text-slate-600">#{row.original.project_id}</span>,
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "needs_human",
        header: "Needs Human",
        cell: ({ row }) => (
          <Badge
            variant="outline"
            className={
              row.original.needs_human
                ? "rounded-md border-amber-200 bg-amber-50 text-amber-700"
                : "rounded-md"
            }
          >
            {row.original.needs_human ? "Yes" : "No"}
          </Badge>
        ),
      },
      {
        id: "actions",
        header: "Inspect",
        enableSorting: false,
        cell: ({ row }) => (
          <Button asChild size="sm" variant="outline">
            <Link href={`/admin/conversations/${row.original.id}`}>
              <ExternalLink className="size-3.5" />
              Inspect
            </Link>
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <DataTable
      caption="Cross-company conversations"
      data={conversations}
      columnDefs={columnDefs}
      searchPlaceholder="Search by ID, company, channel, or status..."
      empty={<EmptyState title={emptyTitle} description={emptyDescription} />}
    />
  );
}
