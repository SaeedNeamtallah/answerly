"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Bot,
  Loader2,
  MessageSquareText,
  Power,
  PowerOff,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";

import {
  deleteBotIntegration,
  disableBotIntegration,
  enableBotIntegration,
  getBotIntegration,
  getBotReadiness,
  rotateBotToken,
  testBotIntegration,
  updateBotIntegration,
} from "@/lib/api/botIntegrations";
import { getApiErrorMessage } from "@/lib/api/client";
import { listConversations } from "@/lib/api/conversations";
import { listProjects, normalizeProjectListResponse } from "@/lib/api/projects";
import { queryKeys } from "@/lib/api/queryKeys";

import { BotFormDrawer, type BotFormValues } from "@/components/bots/BotFormDrawer";
import { BotReadinessChecklist } from "@/components/bots/BotReadinessChecklist";
import { RotateTokenDialog } from "@/components/bots/RotateTokenDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { ConversationList } from "@/components/conversations/ConversationList";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DangerZone } from "@/components/shared/DangerZone";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { Button } from "@/components/ui/button";
import { MetricCard } from "@/components/shared/MetricCard";
import { StatusBadge } from "@/components/shared/StatusBadge";

export default function TelegramBotDetailPage() {
  const { botId } = useParams<{ botId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  const botQuery = useQuery({
    queryKey: queryKeys.bots.detail(botId),
    queryFn: () => getBotIntegration(botId),
  });
  const readinessQuery = useQuery({
    queryKey: queryKeys.bots.readiness(botId),
    queryFn: () => getBotReadiness(botId),
  });
  const projectsQuery = useQuery({
    queryKey: queryKeys.projects.all,
    queryFn: listProjects,
    select: normalizeProjectListResponse,
  });
  const conversationsQuery = useQuery({
    queryKey: queryKeys.conversations.byBot(botId),
    queryFn: () => listConversations(),
    select: (items) => items.filter((conversation) => String(conversation.bot_integration_id) === botId),
  });

  const updateMutation = useMutation({
    mutationFn: (values: BotFormValues) =>
      updateBotIntegration(botId, {
        name: values.name,
        project_id: values.project_id,
        fallback_message: values.fallback_message,
        system_prompt: values.system_prompt,
        show_sources_to_customer: values.show_sources_to_customer,
        human_handoff_enabled: values.human_handoff_enabled,
      }),
    onSuccess: () => {
      toast.success("Telegram bot updated");
      queryClient.invalidateQueries({ queryKey: queryKeys.bots.detail(botId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.bots.readiness(botId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.bots.all });
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to update bot"));
    },
  });

  const rotateMutation = useMutation({
    mutationFn: (token: string) => rotateBotToken(botId, { bot_token: token }),
    onSuccess: () => {
      toast.success("Bot token rotated");
      queryClient.invalidateQueries({ queryKey: queryKeys.bots.detail(botId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.bots.readiness(botId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.bots.all });
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to rotate bot token"));
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (nextActive: boolean) =>
      nextActive ? enableBotIntegration(botId) : disableBotIntegration(botId),
    onSuccess: (_, nextActive) => {
      toast.success(nextActive ? "Telegram bot enabled" : "Telegram bot disabled");
      queryClient.invalidateQueries({ queryKey: queryKeys.bots.detail(botId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.bots.readiness(botId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.bots.all });
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to change bot status"));
    },
  });

  const testMutation = useMutation({
    mutationFn: () => testBotIntegration(botId),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.bots.readiness(botId), data);
      if (data?.ready) {
        toast.success("Readiness test passed — bot is ready");
      } else {
        toast.warning("Readiness test completed with items needing attention");
      }
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Readiness test failed"));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteBotIntegration(botId),
    onSuccess: () => {
      toast.success("Telegram bot deleted");
      queryClient.invalidateQueries({ queryKey: queryKeys.bots.all });
      router.push("/bots?channel=telegram");
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to delete bot"));
    },
  });

  if (botQuery.isLoading || readinessQuery.isLoading || projectsQuery.isLoading || conversationsQuery.isLoading) {
    return <LoadingState label="Loading bot details..." />;
  }

  if (botQuery.isError || readinessQuery.isError || projectsQuery.isError || conversationsQuery.isError) {
    return <ErrorState description="Failed to load bot details." />;
  }

  const bot = botQuery.data!;
  const conversations = conversationsQuery.data || [];
  const escalated = conversations.filter((conversation) => conversation.needs_human || conversation.status === "escalated").length;
  const isActive = bot.status.toLowerCase() === "active";
  const cleanHandle = bot.telegram_username ? bot.telegram_username.replace(/^@/, "") : null;

  return (
    <div className="space-y-6 pb-10">
      <div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/bots?channel=telegram">
            <ArrowLeft className="size-4 mr-1.5" />
            Back to Bots &amp; Channels
          </Link>
        </Button>
      </div>

      <PageHeader
        eyebrow="Telegram bot"
        title={bot.name}
        description={
          cleanHandle ? (
            <a
              href={`https://t.me/${cleanHandle}`}
              target="_blank"
              rel="noreferrer"
              className="text-indigo-600 hover:underline inline-flex items-center gap-1"
            >
              @{cleanHandle}
            </a>
          ) : (
            "Telegram username pending"
          )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              disabled={testMutation.isPending}
              onClick={() => testMutation.mutate()}
            >
              {testMutation.isPending ? (
                <Loader2 className="size-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="size-4 mr-2" />
              )}
              Run Readiness Test
            </Button>
            <Button
              variant={isActive ? "outline" : "default"}
              disabled={toggleStatusMutation.isPending}
              onClick={() => toggleStatusMutation.mutate(!isActive)}
            >
              {toggleStatusMutation.isPending ? (
                <Loader2 className="size-4 mr-2 animate-spin" />
              ) : isActive ? (
                <PowerOff className="size-4 mr-2" />
              ) : (
                <Power className="size-4 mr-2" />
              )}
              {isActive ? "Disable Bot" : "Enable Bot"}
            </Button>
            <RotateTokenDialog
              onSubmit={(token) => rotateMutation.mutateAsync(token)}
              isPending={rotateMutation.isPending}
            />
          </div>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard title="Status" value={<StatusBadge status={bot.status} />} icon={<Bot className="size-4" />} tone="info" />
        <MetricCard
          title="Readiness"
          value={readinessQuery.data?.ready ? "Ready" : "Needs Review"}
          icon={<ShieldCheck className="size-4" />}
          tone={readinessQuery.data?.ready ? "success" : "warning"}
        />
        <MetricCard title="Conversations" value={conversations.length} icon={<MessageSquareText className="size-4" />} tone="default" />
        <MetricCard
          title="Needs Human"
          value={escalated}
          icon={<TriangleAlert className="size-4" />}
          tone={escalated > 0 ? "warning" : "success"}
        />
      </div>

      <BotReadinessChecklist readiness={readinessQuery.data} />

      <div>
        <BotFormDrawer
          projects={projectsQuery.data || []}
          initialValues={bot}
          isPending={updateMutation.isPending}
          triggerLabel="Edit bot"
          onSubmit={(values) => updateMutation.mutateAsync(values)}
        />
      </div>

      <ConversationList conversations={conversations} />

      <DangerZone title="Danger zone" description="Deleting this integration removes it and disconnects its webhook.">
        <ConfirmDialog
          trigger={
            <Button variant="destructive" disabled={deleteMutation.isPending}>
              Delete bot
            </Button>
          }
          title="Delete bot"
          description="This permanently removes the Telegram bot integration. Saved token values are never shown."
          variant="destructive"
          onConfirm={() => deleteMutation.mutate()}
        />
      </DangerZone>
    </div>
  );
}
