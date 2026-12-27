"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ExternalLink, Building2, LayoutGrid, Bot, MessageSquareText, Search } from "lucide-react";

import { AdminCompany } from "@/lib/types/admin";
import { cn } from "@/lib/utils/cn";
import { Input } from "@/components/ui/input";

function getCompanyStatusBadgeClass(status?: string | null) {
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

export function CompaniesTable({
  companies,
  renderActions,
  searchable = false,
}: {
  companies: AdminCompany[];
  renderActions?: (company: AdminCompany) => ReactNode;
  searchable?: boolean;
}) {
  const [search, setSearch] = useState("");

  const filteredCompanies = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return companies;
    return companies.filter((company) => {
      const haystack = [
        company.company_name || "",
        company.username,
        company.role,
        company.status,
        String(company.id),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [companies, search]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="border-b border-slate-200 bg-slate-50/50 px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <h3 className="font-semibold text-slate-900 flex items-center gap-2">
            <Building2 className="size-4 text-indigo-500" />
            Platform Companies
          </h3>
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-600">
            {filteredCompanies.length} Total
          </span>
        </div>
        {searchable ? (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search companies or usernames..."
              className="h-9 bg-white pl-9 text-sm"
            />
          </div>
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left text-slate-600">
          <thead className="text-xs text-slate-500 bg-slate-50/80 border-b border-slate-200 uppercase font-semibold">
            <tr>
              <th className="px-5 py-4">Company</th>
              <th className="px-5 py-4">Role</th>
              <th className="px-5 py-4">Metrics</th>
              <th className="px-5 py-4">Status</th>
              <th className="px-5 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {filteredCompanies.map((company) => {
              const normalizedStatus = String(company.status || "UNKNOWN").toUpperCase();
              return (
                <tr key={company.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                        <Building2 className="size-4" />
                      </div>
                      <div>
                        <p className="font-medium text-slate-900">{company.company_name || company.username}</p>
                        {company.company_name && (
                          <p className="text-xs text-slate-500 mt-0.5">{company.username}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={cn(
                        "inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium capitalize",
                        company.role === "platform_owner"
                          ? "bg-purple-50 text-purple-700 ring-1 ring-inset ring-purple-200"
                          : "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200",
                      )}
                    >
                      {company.role.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-4 text-xs font-medium text-slate-500">
                      <div className="flex items-center gap-1.5" title="Projects">
                        <LayoutGrid className="size-3.5 text-slate-400" />
                        {company.project_count || 0}
                      </div>
                      <div className="flex items-center gap-1.5" title="Bots">
                        <Bot className="size-3.5 text-slate-400" />
                        {company.bot_count || 0}
                      </div>
                      <div className="flex items-center gap-1.5" title="Conversations">
                        <MessageSquareText className="size-3.5 text-slate-400" />
                        {company.conversation_count || 0}
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={cn(
                        "inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium capitalize",
                        getCompanyStatusBadgeClass(normalizedStatus),
                      )}
                    >
                      {normalizedStatus.toLowerCase()}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Link
                        href={`/admin/companies/${company.id}`}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm hover:bg-slate-50 hover:text-slate-900 transition-colors"
                      >
                        <ExternalLink className="mr-1.5 size-3" />
                        Details
                      </Link>
                      {renderActions?.(company)}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filteredCompanies.length === 0 && (
          <div className="p-8 text-center text-sm text-slate-500">
            {search.trim() ? "No companies match your search." : "No companies found."}
          </div>
        )}
      </div>
    </div>
  );
}
