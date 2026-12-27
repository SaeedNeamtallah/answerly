import Link from "next/link";

import type { WhatsAppIntegration } from "@/lib/api/whatsappIntegrations";
import type { BotIntegration } from "@/lib/types/bot";
import type { Project } from "@/lib/types/project";
import { formatRelativeDate } from "@/lib/utils/dates";
import { cn } from "@/lib/utils/cn";

export function KnowledgeBaseTable({
  projects,
  bots = [],
  whatsappBots = [],
}: {
  projects: Project[];
  bots?: BotIntegration[];
  whatsappBots?: WhatsAppIntegration[];
}) {
  return (
    <div className="w-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-medium">
            <tr>
              <th className="px-6 py-4 font-medium">Knowledge Base</th>
              <th className="px-6 py-4 font-medium">Last Updated</th>
              <th className="px-6 py-4 font-medium">Linked Bots</th>
              <th className="px-6 py-4 font-medium">Channel Status</th>
              <th className="px-6 py-4 font-medium text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {projects.map((project, index) => {
              const colors = [
                "bg-indigo-500",
                "bg-purple-500",
                "bg-amber-500",
                "bg-rose-500",
                "bg-cyan-500",
              ];
              const iconColor = colors[index % colors.length];

              const linkedTelegram = bots
                .filter((b) => b.project_id === project.id)
                .map((b) => ({ key: `tg-${b.id}`, name: b.name, channel: "Telegram" as const }));
              const linkedWhatsApp = whatsappBots
                .filter((b) => b.project_id === project.id)
                .map((b) => ({ key: `wa-${b.id}`, name: b.name, channel: "WhatsApp" as const }));
              const linkedBots = [...linkedTelegram, ...linkedWhatsApp];

              const statusLabel =
                linkedBots.length > 0
                  ? `Linked (${linkedBots.length} ${linkedBots.length === 1 ? "bot" : "bots"})`
                  : "No bot linked";
              const statusColor =
                linkedBots.length > 0
                  ? "text-emerald-600 bg-emerald-50 ring-emerald-200"
                  : "text-amber-600 bg-amber-50 ring-amber-200";

              return (
                <tr key={project.id} className="hover:bg-slate-50/80 transition-colors group">
                  <td className="px-6 py-4">
                    <div className="flex items-start gap-4">
                      <div
                        className={cn(
                          "flex size-10 items-center justify-center rounded-xl text-white shadow-sm shrink-0 font-semibold",
                          iconColor
                        )}
                      >
                        {project.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/knowledge-bases/${project.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600 truncate block"
                        >
                          {project.name}
                        </Link>
                        <div className="text-xs text-slate-500 mt-1 line-clamp-1 max-w-[260px]">
                          {project.description?.trim() || "No description"}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-slate-900 font-medium">
                      {formatRelativeDate(project.updated_at || project.created_at)}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {linkedBots.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {linkedBots.slice(0, 3).map((bot) => (
                          <span
                            key={bot.key}
                            className={cn(
                              "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
                              bot.channel === "WhatsApp"
                                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                : "bg-indigo-50 text-indigo-700 ring-indigo-200"
                            )}
                            title={`${bot.name} (${bot.channel})`}
                          >
                            {bot.name}
                          </span>
                        ))}
                        {linkedBots.length > 3 && (
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                            +{linkedBots.length - 3}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={cn(
                        "inline-flex items-center px-2 py-1 rounded-md text-xs font-medium ring-1 ring-inset",
                        statusColor
                      )}
                    >
                      {statusLabel}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      <Link
                        href={`/knowledge-bases/${project.id}`}
                        className="inline-flex h-8 px-3 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 transition-colors text-sm font-medium"
                        title="Open Knowledge Base"
                      >
                        Open
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between">
        <span className="text-sm text-slate-500">
          Showing {projects.length} {projects.length === 1 ? "knowledge base" : "knowledge bases"}
        </span>
      </div>
    </div>
  );
}
