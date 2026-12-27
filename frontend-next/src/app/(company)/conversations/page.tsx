"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, MessageCircle, MessageSquareWarning, UsersRound } from "lucide-react";

import { listConversations } from "@/lib/api/conversations";
import { queryKeys } from "@/lib/api/queryKeys";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/formatters";

import { ConversationFilters } from "@/components/conversations/ConversationFilters";
import { ConversationList } from "@/components/conversations/ConversationList";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";

export default function ConversationsPage() {
  const [status, setStatus] = useState("all");
  const [channel, setChannel] = useState<"all" | "telegram" | "whatsapp">("all");
  const [needsHumanOnly, setNeedsHumanOnly] = useState(false);

  const query = useQuery({
    queryKey: [...queryKeys.conversations.filtered(status), needsHumanOnly ? "needs-human" : "all-needs"],
    queryFn: () =>
      listConversations({
        status: status === "all" ? undefined : status,
        needs_human: needsHumanOnly ? true : undefined,
      }),
  });

  if (query.isLoading) {
    return <LoadingState label="Loading conversations..." />;
  }

  if (query.isError) {
    return <ErrorState description="Failed to load conversations." onRetry={() => void query.refetch()} />;
  }

  const rawConversations = query.data || [];
  const conversations = rawConversations.filter((conversation) => {
    if (channel === "all") return true;
    const isWhatsApp = conversation.channel === "whatsapp" || Boolean(conversation.whatsapp_integration_id);
    return channel === "whatsapp" ? isWhatsApp : !isWhatsApp;
  });

  const needsHuman = conversations.filter((conversation) => conversation.needs_human).length;
  const open = conversations.filter((conversation) => conversation.status === "open").length;

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Inbox</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage Telegram and WhatsApp customer conversations and step in when human assistance is needed.
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 size-24 rounded-full bg-blue-50 transition-transform group-hover:scale-150 duration-500 ease-out" />
          <div className="relative z-10">
            <div className="flex items-center gap-3 text-slate-500 mb-3">
              <div className="rounded-lg bg-blue-100 p-2 text-blue-600">
                <MessageCircle className="size-4" />
              </div>
              <h3 className="text-sm font-medium">Total Conversations</h3>
            </div>
            <div className="text-3xl font-bold text-slate-900">{formatNumber(conversations.length)}</div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm relative overflow-hidden group">
          <div className="absolute -right-4 -top-4 size-24 rounded-full bg-emerald-50 transition-transform group-hover:scale-150 duration-500 ease-out" />
          <div className="relative z-10">
            <div className="flex items-center gap-3 text-slate-500 mb-3">
              <div className="rounded-lg bg-emerald-100 p-2 text-emerald-600">
                <UsersRound className="size-4" />
              </div>
              <h3 className="text-sm font-medium">Open Tickets</h3>
            </div>
            <div className="text-3xl font-bold text-slate-900">{formatNumber(open)}</div>
          </div>
        </div>

        <div
          className={cn(
            "rounded-2xl border p-6 shadow-sm relative overflow-hidden group",
            needsHuman > 0
              ? "border-rose-200 bg-rose-50"
              : "border-slate-200 bg-white"
          )}
        >
          <div
            className={cn(
              "absolute -right-4 -top-4 size-24 rounded-full transition-transform group-hover:scale-150 duration-500 ease-out",
              needsHuman > 0 ? "bg-rose-100" : "bg-emerald-50"
            )}
          />
          <div className="relative z-10">
            <div className={cn("flex items-center gap-3 mb-3", needsHuman > 0 ? "text-rose-600" : "text-slate-500")}>
              <div
                className={cn(
                  "rounded-lg p-2",
                  needsHuman > 0 ? "bg-rose-200 text-rose-700" : "bg-emerald-100 text-emerald-600"
                )}
              >
                {needsHuman > 0 ? <MessageSquareWarning className="size-4" /> : <CheckCircle2 className="size-4" />}
              </div>
              <h3 className="text-sm font-medium">Needs Human</h3>
            </div>
            <div className={cn("text-3xl font-bold", needsHuman > 0 ? "text-rose-900" : "text-slate-900")}>
              {formatNumber(needsHuman)}
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs">
              {needsHuman > 0 ? (
                <span className="text-rose-600 font-semibold">Requires immediate attention</span>
              ) : (
                <span className="text-emerald-600 font-medium">All caught up</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <ConversationFilters
          status={status}
          onStatusChange={setStatus}
          channel={channel}
          onChannelChange={setChannel}
          needsHumanOnly={needsHumanOnly}
          onNeedsHumanOnlyChange={setNeedsHumanOnly}
        />
        <ConversationList conversations={conversations} />
      </div>
    </div>
  );
}
