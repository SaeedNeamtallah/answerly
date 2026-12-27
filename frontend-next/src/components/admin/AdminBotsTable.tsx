"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";

import type { AdminBotIntegration } from "@/lib/types/admin";

import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";

export function AdminBotsTable({
  bots,
  emptyTitle = "No bot integrations",
  emptyDescription = "No bot integrations match the current view.",
}: {
  bots: AdminBotIntegration[];
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const columnDefs = useMemo<ColumnDef<AdminBotIntegration, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Bot",
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-slate-900">{row.original.name}</p>
            {row.original.telegram_username ? (
              <p className="text-xs text-slate-500">@{row.original.telegram_username.replace(/^@/, "")}</p>
            ) : null}
          </div>
        ),
      },
      {
        id: "company",
        accessorFn: (row) => row.owner_username || String(row.owner_id),
        header: "Company",
        cell: ({ row }) => (
          <Link
            href={`/admin/companies/${row.original.owner_id}`}
            className="font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
          >
            {row.original.owner_username || `Company #${row.original.owner_id}`}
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
        accessorKey: "last_error",
        header: "Last Error",
        cell: ({ row }) =>
          row.original.last_error ? (
            <span className="block max-w-md truncate text-xs text-rose-700" title={row.original.last_error}>
              {row.original.last_error}
            </span>
          ) : (
            <span className="text-slate-400">—</span>
          ),
      },
    ],
    [],
  );

  return (
    <DataTable
      caption="Cross-company bot integrations"
      data={bots}
      columnDefs={columnDefs}
      searchPlaceholder="Search bots, companies, status, or errors..."
      empty={<EmptyState title={emptyTitle} description={emptyDescription} />}
    />
  );
}
