import Link from "next/link";
import { ArrowRight, MessageSquare } from "lucide-react";

import type { WhatsAppIntegration } from "@/lib/api/whatsappIntegrations";
import type { Project } from "@/lib/types/project";
import { cn } from "@/lib/utils/cn";

export function WhatsAppBotTable({ bots, projects }: { bots: WhatsAppIntegration[]; projects: Project[] }) {
  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case "active":
      case "connected":
        return "text-emerald-700 bg-emerald-50 ring-emerald-200";
      case "error":
      case "expired":
        return "text-rose-700 bg-rose-50 ring-rose-200";
      case "pending":
      case "initializing":
      case "qr_ready":
        return "text-indigo-700 bg-indigo-50 ring-indigo-200";
      case "disconnected":
      case "inactive":
      case "disabled":
      default:
        return "text-slate-600 bg-slate-50 ring-slate-200";
    }
  };

  const getStatusText = (status: string) => {
    switch (status.toLowerCase()) {
      case "active":
      case "connected":
        return "Connected";
      case "error":
        return "With Issues";
      case "expired":
        return "QR Expired";
      case "pending":
        return "Setup Pending";
      case "initializing":
        return "Connecting";
      case "qr_ready":
        return "Scan QR";
      case "disconnected":
      case "inactive":
      case "disabled":
        return "Disconnected";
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
              <th className="px-6 py-4 font-medium">WhatsApp Bot</th>
              <th className="px-6 py-4 font-medium">Phone Number</th>
              <th className="px-6 py-4 font-medium">Knowledge Base</th>
              <th className="px-6 py-4 font-medium">Session Status</th>
              <th className="px-6 py-4 font-medium">Last Error</th>
              <th className="px-6 py-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {bots.map((bot) => {
              const project = projects.find((p) => p.id === bot.project_id);
              const colors = ["bg-emerald-500", "bg-teal-500", "bg-green-500"];
              const avatarColor = colors[bot.id % colors.length];

              return (
                <tr key={bot.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-full text-white shadow-sm", avatarColor)}>
                        <MessageSquare className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <Link href={`/whatsapp-bots/${bot.id}`} className="font-medium text-slate-900 hover:text-emerald-700 truncate block">
                          {bot.name}
                        </Link>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {bot.human_handoff_enabled ? "Human handoff enabled" : "Automated only"}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-slate-600 font-medium">
                      {bot.phone_number || "Not linked"}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-slate-700">{project?.name || `Project #${bot.project_id}`}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn("inline-flex items-center px-2 py-1 rounded-md text-xs font-medium ring-1 ring-inset", getStatusColor(bot.status))}>
                      {getStatusText(bot.status)}
                    </span>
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
                      href={`/whatsapp-bots/${bot.id}`}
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
          Showing {bots.length} WhatsApp {bots.length === 1 ? "bot" : "bots"}
        </span>
      </div>
    </div>
  );
}
