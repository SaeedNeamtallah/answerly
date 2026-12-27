"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  MessageSquare,
  Plus,
} from "lucide-react";

import { createBotIntegration, listBotIntegrations } from "@/lib/api/botIntegrations";
import { getApiErrorMessage } from "@/lib/api/client";
import { listProjects, normalizeProjectListResponse } from "@/lib/api/projects";
import { queryKeys } from "@/lib/api/queryKeys";
import { createWhatsAppIntegration, listWhatsAppIntegrations } from "@/lib/api/whatsappIntegrations";
import { cn } from "@/lib/utils/cn";

import { BotFormDrawer, type BotFormValues } from "@/components/bots/BotFormDrawer";
import { BotTable } from "@/components/bots/BotTable";
import {
  WhatsAppBotFormDrawer,
  type BotFormValues as WhatsAppFormValues,
} from "@/components/whatsapp-bots/WhatsAppBotFormDrawer";
import { WhatsAppBotTable } from "@/components/whatsapp-bots/WhatsAppBotTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { Button } from "@/components/ui/button";

type ChannelTab = "all" | "telegram" | "whatsapp";

function isOnlineStatus(status?: string | null) {
  return ["active", "online", "ready", "connected"].includes(String(status || "").toLowerCase());
}

function hasErrorState(bot: { status?: string | null; last_error?: string | null }) {
  const status = String(bot.status || "").toLowerCase();
  return Boolean(bot.last_error) || status === "error" || status === "degraded" || status === "expired";
}

function normalizeChannelParam(raw: string | null): ChannelTab {
  if (raw === "telegram" || raw === "whatsapp") return raw;
  return "all";
}

function UnifiedBotsContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const initialChannel = normalizeChannelParam(searchParams.get("channel"));
  const initialErrorsOnly = searchParams.get("filter") === "errors";

  const [channelTab, setChannelTab] = useState<ChannelTab>(initialChannel);
  const [errorsOnly, setErrorsOnly] = useState<boolean>(initialErrorsOnly);

  const telegramBotsQuery = useQuery({
    queryKey: queryKeys.bots.all,
    queryFn: listBotIntegrations,
  });

  const whatsappBotsQuery = useQuery({
    queryKey: queryKeys.whatsappBots.all,
    queryFn: listWhatsAppIntegrations,
  });

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects.all,
    queryFn: listProjects,
    select: normalizeProjectListResponse,
  });

  const createTelegramMutation = useMutation({
    mutationFn: (values: BotFormValues) =>
      createBotIntegration({
        project_id: values.project_id,
        name: values.name,
        bot_token: values.bot_token || "",
        fallback_message: values.fallback_message,
        system_prompt: values.system_prompt,
        human_handoff_enabled: values.human_handoff_enabled,
        show_sources_to_customer: values.show_sources_to_customer,
      }),
    onSuccess: () => {
      toast.success("Telegram bot connected");
      queryClient.invalidateQueries({ queryKey: queryKeys.bots.all });
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to connect Telegram bot"));
    },
  });

  const createWhatsAppMutation = useMutation({
    mutationFn: (values: WhatsAppFormValues) =>
      createWhatsAppIntegration({
        project_id: values.project_id,
        name: values.name,
        phone_number: values.phone_number,
        fallback_message: values.fallback_message,
        system_prompt: values.system_prompt,
        human_handoff_enabled: values.human_handoff_enabled,
        show_sources_to_customer: values.show_sources_to_customer,
      }),
    onSuccess: () => {
      toast.success("WhatsApp bot created — open it to scan the QR code");
      queryClient.invalidateQueries({ queryKey: queryKeys.whatsappBots.all });
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to create WhatsApp bot"));
    },
  });

  if (telegramBotsQuery.isLoading || whatsappBotsQuery.isLoading || projectsQuery.isLoading) {
    return <LoadingState label="Loading bots & channels..." />;
  }

  if (telegramBotsQuery.isError && whatsappBotsQuery.isError) {
    return (
      <ErrorState
        description="Failed to load bot integrations."
        onRetry={() => {
          void telegramBotsQuery.refetch();
          void whatsappBotsQuery.refetch();
          void projectsQuery.refetch();
        }}
      />
    );
  }

  if (projectsQuery.isError) {
    return <ErrorState description="Failed to load knowledge bases." onRetry={() => void projectsQuery.refetch()} />;
  }

  const telegramBots = telegramBotsQuery.data || [];
  const whatsappBots = whatsappBotsQuery.data || [];
  const projects = projectsQuery.data || [];

  const allUnified = [
    ...telegramBots.map((bot) => ({
      key: `tg-${bot.id}`,
      id: bot.id,
      channel: "telegram" as const,
      name: bot.name,
      handle: bot.telegram_username ? `@${bot.telegram_username.replace(/^@/, "")}` : "Username pending",
      project_id: bot.project_id,
      status: bot.status,
      connectionText: bot.webhook_configured ? "Webhook configured" : "Webhook not configured",
      connectionOk: Boolean(bot.webhook_configured),
      last_error: bot.last_error || null,
      href: `/telegram-bots/${bot.id}`,
    })),
    ...whatsappBots.map((bot) => ({
      key: `wa-${bot.id}`,
      id: bot.id,
      channel: "whatsapp" as const,
      name: bot.name,
      handle: bot.phone_number || "Not linked",
      project_id: bot.project_id,
      status: bot.status,
      connectionText:
        bot.status === "connected"
          ? "Session connected"
          : bot.status === "qr_ready"
            ? "Scan QR code"
            : bot.status === "initializing"
              ? "Connecting..."
              : bot.status === "expired"
                ? "QR expired"
                : bot.status === "error"
                  ? "Session error"
                  : "Session disconnected",
      connectionOk: bot.status === "connected",
      last_error: bot.last_error || null,
      href: `/whatsapp-bots/${bot.id}`,
    })),
  ];

  const totalBots = allUnified.length;
  const errorBotsCount = allUnified.filter((bot) => hasErrorState(bot)).length;
  const onlineBotsCount = allUnified.filter((bot) => !hasErrorState(bot) && isOnlineStatus(bot.status)).length;
  const linkedKnowledgeBasesCount = new Set(allUnified.map((bot) => bot.project_id)).size;

  const filteredTelegram = errorsOnly
    ? telegramBots.filter((bot) => hasErrorState(bot))
    : telegramBots;
  const filteredWhatsApp = errorsOnly
    ? whatsappBots.filter((bot) => hasErrorState(bot))
    : whatsappBots;
  const filteredUnified = allUnified.filter((bot) => {
    if (channelTab !== "all" && bot.channel !== channelTab) return false;
    if (errorsOnly && !hasErrorState(bot)) return false;
    return true;
  });

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Bots &amp; Channels</h1>
          <p className="text-sm text-slate-500 mt-1">
            Connect and manage your Telegram and WhatsApp customer-support bots from one workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <BotFormDrawer
            projects={projects}
            isPending={createTelegramMutation.isPending}
            onSubmit={(values) => createTelegramMutation.mutateAsync(values)}
            trigger={
              <Button className="h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm px-4">
                <Plus className="mr-2 size-4" />
                Connect Telegram Bot
              </Button>
            }
          />
          <WhatsAppBotFormDrawer
            projects={projects}
            isPending={createWhatsAppMutation.isPending}
            onSubmit={(values) => createWhatsAppMutation.mutateAsync(values)}
            trigger={
              <Button className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm px-4">
                <Plus className="mr-2 size-4" />
                Connect WhatsApp Bot
              </Button>
            }
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600 ring-1 ring-indigo-100">
              <Bot className="size-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Total Bots</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-1">{totalBots}</h3>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600 ring-1 ring-emerald-100">
              <CheckCircle2 className="size-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Online / Connected</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-1">{onlineBotsCount}</h3>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="rounded-xl bg-amber-50 p-3 text-amber-600 ring-1 ring-amber-100">
              <AlertCircle className="size-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Bots with Errors</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-1">{errorBotsCount}</h3>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-4">
            <div className="rounded-xl bg-purple-50 p-3 text-purple-600 ring-1 ring-purple-100">
              <BookOpen className="size-6" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500">Linked Knowledge Bases</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-1">{linkedKnowledgeBasesCount}</h3>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-sm w-fit">
          {(
            [
              { id: "all", label: `All (${totalBots})` },
              { id: "telegram", label: `Telegram (${telegramBots.length})` },
              { id: "whatsapp", label: `WhatsApp (${whatsappBots.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setChannelTab(tab.id)}
              className={cn(
                "px-3.5 py-1.5 text-sm font-medium rounded-lg transition-colors",
                channelTab === tab.id
                  ? "bg-indigo-50 text-indigo-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Button
          type="button"
          variant={errorsOnly ? "destructive" : "outline"}
          size="sm"
          onClick={() => setErrorsOnly((prev) => !prev)}
          className="w-fit rounded-xl"
        >
          <AlertCircle className="size-4 mr-2" />
          With Errors ({errorBotsCount})
        </Button>
      </div>

      {channelTab === "telegram" ? (
        filteredTelegram.length === 0 ? (
          <EmptyState
            title={errorsOnly ? "No Telegram bots with errors" : "No Telegram bots"}
            description={
              errorsOnly
                ? "All Telegram integrations are currently free of errors."
                : "Connect your first Telegram bot using a token from @BotFather."
            }
          />
        ) : (
          <BotTable bots={filteredTelegram} projects={projects} />
        )
      ) : channelTab === "whatsapp" ? (
        filteredWhatsApp.length === 0 ? (
          <EmptyState
            title={errorsOnly ? "No WhatsApp bots with errors" : "No WhatsApp bots"}
            description={
              errorsOnly
                ? "All WhatsApp integrations are currently free of errors."
                : "Create a WhatsApp bot integration and scan its QR code to start answering customers."
            }
          />
        ) : (
          <WhatsAppBotTable bots={filteredWhatsApp} projects={projects} />
        )
      ) : filteredUnified.length === 0 ? (
        <EmptyState
          title={errorsOnly ? "No bots with errors" : "No bots connected yet"}
          description={
            errorsOnly
              ? "None of your connected bots currently report errors."
              : "Connect a Telegram or WhatsApp bot above to start automating customer support."
          }
        />
      ) : (
        <div className="w-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50/50 border-b border-slate-200 text-slate-500 font-medium">
                <tr>
                  <th className="px-6 py-4 font-medium">Bot</th>
                  <th className="px-6 py-4 font-medium">Channel</th>
                  <th className="px-6 py-4 font-medium">Knowledge Base</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium">Connection</th>
                  <th className="px-6 py-4 font-medium">Last Error</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUnified.map((bot) => {
                  const project = projects.find((p) => p.id === bot.project_id);
                  const isWhatsApp = bot.channel === "whatsapp";
                  const isErr = hasErrorState(bot);
                  const isOnline = !isErr && isOnlineStatus(bot.status);

                  return (
                    <tr key={bot.key} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={cn(
                              "flex size-9 shrink-0 items-center justify-center rounded-full text-white shadow-sm",
                              isWhatsApp ? "bg-emerald-500" : "bg-indigo-500"
                            )}
                          >
                            {isWhatsApp ? <MessageSquare className="size-4" /> : <Bot className="size-4" />}
                          </div>
                          <div className="min-w-0">
                            <Link href={bot.href} className="font-medium text-slate-900 hover:text-indigo-600 truncate block">
                              {bot.name}
                            </Link>
                            <div className="text-xs text-slate-500 truncate">{bot.handle}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ring-1 ring-inset",
                            isWhatsApp
                              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                              : "bg-blue-50 text-blue-700 ring-blue-200"
                          )}
                        >
                          {isWhatsApp ? "WhatsApp" : "Telegram"}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-medium text-slate-700">
                        {project?.name || `Project #${bot.project_id}`}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={cn(
                            "inline-flex items-center px-2 py-1 rounded-md text-xs font-medium ring-1 ring-inset capitalize",
                            isErr
                              ? "bg-rose-50 text-rose-700 ring-rose-200"
                              : isOnline
                                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                : "bg-slate-50 text-slate-600 ring-slate-200"
                          )}
                        >
                          {isOnline ? "Online" : bot.status}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1.5">
                          <div className={cn("size-1.5 rounded-full", bot.connectionOk ? "bg-emerald-500" : "bg-amber-500")} />
                          <span className="text-slate-700 text-xs">{bot.connectionText}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 max-w-[200px]">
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
                          href={bot.href}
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
              Showing {filteredUnified.length} {filteredUnified.length === 1 ? "bot" : "bots"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BotsPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading bots & channels..." />}>
      <UnifiedBotsContent />
    </Suspense>
  );
}
