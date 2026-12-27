import Link from "next/link";
import { ArrowRight, Bot as BotIcon } from "lucide-react";

import type { BotIntegration } from "@/lib/types/bot";
import type { Project } from "@/lib/types/project";
import { cn } from "@/lib/utils/cn";

export function BotTable({ bots, projects }: { bots: BotIntegration[]; projects: Project[] }) {
  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case "active":
      case "ready":
      case "online":
        return "text-emerald-700 bg-emerald-50 ring-emerald-200";
      case "error":
      case "degraded":
        return "text-rose-700 bg-rose-50 ring-rose-200";
      case "inactive":
      case "disabled":
      default:
        return "text-slate-600 bg-slate-50 ring-slate-200";
    }
  };

  const getStatusText = (status: string) => {
    switch (status.toLowerCase()) {
      case "active":
      case "ready":
      case "online":
        return "Online";
      case "error":
      case "degraded":
        return "With Issues";
      case "inactive":
      case "disabled":
        return "Disabled";
      default:
        return status || "Unknown";
    }
  };

  return (
    <div className="w-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-medium">
            <tr>
              <th className="px-6 py-4 font-medium">Telegram Bot</th>
              <th className="px-6 py-4 font-medium">Username</th>
              <th className="px-6 py-4 font-medium">Knowledge Base</th>
              <th className="px-6 py-4 font-medium">Status</th>
              <th className="px-6 py-4 font-medium">Webhook</th>
              <th className="px-6 py-4 font-medium">Last Error</th>
              <th className="px-6 py-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {bots.map((bot) => {
              const project = projects.find((p) => p.id === bot.project_id);
              const handle = bot.telegram_username
                ? bot.telegram_username.replace(/^@/, "")
                : null;
              const colors = [
                "bg-indigo-500",
                "bg-blue-500",
                "bg-violet-500",
                "bg-cyan-500",
              ];
              const avatarColor = colors[bot.id % colors.length];

              return (
                <tr key={bot.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-white shadow-sm", avatarColor)}>
                        <BotIcon className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <Link href={`/telegram-bots/${bot.id}`} className="font-medium text-slate-900 hover:text-indigo-600 truncate block">
                          {bot.name}
                        </Link>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {bot.human_handoff_enabled ? "Human handoff enabled" : "Automated only"}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {handle ? (
                      <a
                        href={`https://t.me/${handle}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-indigo-600 hover:underline font-medium"
                      >
                        @{handle}
                      </a>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-slate-700">{project?.name || `Project #${bot.project_id}`}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn("inline-flex items-center px-2 py-1 rounded-md text-xs font-medium ring-1 ring-inset", getStatusColor(bot.status))}>
                      {getStatusText(bot.status)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1.5">
                      <div className={cn("size-1.5 rounded-full", bot.webhook_configured ? "bg-emerald-500" : "bg-amber-500")} />
                      <span className={bot.webhook_configured ? "text-slate-700" : "text-amber-700"}>
                        {bot.webhook_configured ? "Configured" : "Not configured"}
                      </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 max-w-[220px]">
                    {bot.last_error ? (
                      <span className="text-xs text-rose-600 line-clamp-1" title={bot.last_error}>
                        {bot.last_error}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">None</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Link
                      href={`/telegram-bots/${bot.id}`}
                      className="inline-flex h-8 px-3 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 transition-colors text-xs font-medium"
                    >
                      Manage
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/50 flex items-center justify-between">
        <span className="text-sm text-slate-500">
          Showing {bots.length} Telegram {bots.length === 1 ? "bot" : "bots"}
        </span>
      </div>
    </div>
  );
}
