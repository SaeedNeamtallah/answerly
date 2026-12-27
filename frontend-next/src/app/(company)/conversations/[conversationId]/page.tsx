"use client";

import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Hand, ShieldAlert, UserRoundCheck, ArrowLeft, MoreHorizontal, Hash } from "lucide-react";

import { getApiErrorMessage } from "@/lib/api/client";
import {
  assignConversation,
  blockCustomer,
  escalateConversation,
  getConversation,
  getConversationMessages,
  replyToConversation,
  resolveConversation,
  resolveConversationMessage,
} from "@/lib/api/conversations";
import { queryKeys } from "@/lib/api/queryKeys";
import type { MessageResolution } from "@/lib/types/conversation";
import { useAuthStore } from "@/store/auth-store";

import { ConversationMetadataPanel } from "@/components/conversations/ConversationMetadataPanel";
import { ConversationThread } from "@/components/conversations/ConversationThread";
import { ReplyComposer } from "@/components/conversations/ReplyComposer";
import { SourceMetadataPanel } from "@/components/conversations/SourceMetadataPanel";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";

export default function ConversationDetailPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.currentUser);

  const conversationQuery = useQuery({
    queryKey: queryKeys.conversations.detail(conversationId),
    queryFn: () => getConversation(conversationId),
  });
  const messagesQuery = useQuery({
    queryKey: queryKeys.conversations.messages(conversationId),
    queryFn: () => getConversationMessages(conversationId),
  });

  const refreshKeys = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.conversations.all });
    queryClient.invalidateQueries({ queryKey: queryKeys.conversations.detail(conversationId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.conversations.messages(conversationId) });
  };

  const replyMutation = useMutation({
    mutationFn: ({ text, requestKey }: { text: string; requestKey: string }) =>
      replyToConversation(conversationId, { text }, requestKey),
    onSuccess: () => {
      toast.success("Reply queued");
      refreshKeys();
    },
    onError: () => toast.error("Could not confirm the reply. Retry to check the same submission."),
  });

  const messageMutation = useMutation({
    mutationFn: ({ messageId, action }: { messageId: number; action: MessageResolution }) =>
      resolveConversationMessage(conversationId, messageId, action),
    onSuccess: () => refreshKeys(),
    onError: () => {
      toast.error("Could not update this message.");
      refreshKeys();
    },
  });

  const statusMutation = useMutation({
    mutationFn: async (action: "assign" | "resolve" | "escalate" | "block") => {
      if (action === "assign") return assignConversation(conversationId);
      if (action === "resolve") return resolveConversation(conversationId);
      if (action === "escalate") return escalateConversation(conversationId);
      return blockCustomer(conversationId);
    },
    onSuccess: (_, action) => {
      const labels: Record<typeof action, string> = {
        assign: "Conversation assigned to you",
        escalate: "Conversation escalated",
        resolve: "Conversation resolved",
        block: "Customer blocked",
      };
      toast.success(labels[action]);
      refreshKeys();
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Could not update conversation status."));
    },
  });

  if (conversationQuery.isLoading || messagesQuery.isLoading) {
    return <LoadingState label="Loading conversation..." />;
  }

  if (conversationQuery.isError || messagesQuery.isError) {
    return <ErrorState description="Failed to load conversation." />;
  }

  const lastMessageWithSources = [...(messagesQuery.data || [])]
    .reverse()
    .find((message) => message.answer_sources_json?.length || message.retrieval_metadata_json);

  const conversation = conversationQuery.data!;
  const assignedLabel = conversation.assigned_to_user_id
    ? conversation.assigned_to_user_id === currentUser?.id
      ? "You"
      : `Agent #${conversation.assigned_to_user_id}`
    : "Unassigned";

  return (
    <div className="space-y-6 pb-10">
      <div className="flex items-center gap-4 border-b border-slate-200 pb-4">
        <button
          type="button"
          onClick={() => router.push("/conversations")}
          aria-label="Back to Inbox"
          className="flex size-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <ArrowLeft className="size-4" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="truncate text-2xl font-bold text-slate-900 tracking-tight">
              {conversation.customer_label}
            </h1>
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium ring-1 ring-inset capitalize bg-indigo-50 text-indigo-700 ring-indigo-200">
              {conversation.status}
            </span>
            {conversation.needs_human && (
              <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-1 text-xs font-medium text-rose-600 ring-1 ring-inset ring-rose-200">
                <UserRoundCheck className="size-3.5" />
                Human requested
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-1 flex items-center gap-2">
            <Hash className="size-4 text-slate-400" />
            Conversation #{conversation.id} • Assigned to: {assignedLabel}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            <Button
              variant="ghost"
              size="sm"
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate("assign")}
              className="h-8 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50"
            >
              <UserRoundCheck className="mr-2 size-4" /> Assign
            </Button>
            <div className="w-px h-4 bg-slate-200" />
            <Button
              variant="ghost"
              size="sm"
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate("escalate")}
              className="h-8 text-slate-600 hover:text-amber-600 hover:bg-amber-50"
            >
              <Hand className="mr-2 size-4" /> Escalate
            </Button>
            <div className="w-px h-4 bg-slate-200" />
            <Button
              variant="ghost"
              size="sm"
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate("resolve")}
              className="h-8 text-slate-600 hover:text-emerald-600 hover:bg-emerald-50"
            >
              <CheckCircle2 className="mr-2 size-4" /> Resolve
            </Button>
            <div className="w-px h-4 bg-slate-200" />
            <Button
              variant="ghost"
              size="sm"
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate("block")}
              className="h-8 text-slate-600 hover:text-rose-600 hover:bg-rose-50"
            >
              <ShieldAlert className="mr-2 size-4" /> Block
            </Button>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Conversation actions"
                disabled={statusMutation.isPending}
                className="flex size-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
              >
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={() => statusMutation.mutate("assign")}>
                <UserRoundCheck className="size-4 text-indigo-600" />
                Assign to me
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => statusMutation.mutate("escalate")}>
                <Hand className="size-4 text-amber-600" />
                Escalate
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => statusMutation.mutate("resolve")}>
                <CheckCircle2 className="size-4 text-emerald-600" />
                Resolve
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => statusMutation.mutate("block")}>
                <ShieldAlert className="size-4" />
                Block customer
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="grid gap-6 xl:h-[calc(100vh-200px)] xl:min-h-[600px] xl:grid-cols-[1.2fr_0.8fr]">
        <div className="flex h-[min(680px,75vh)] min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:h-full xl:min-h-0">
          <div className="relative min-h-0 flex-1 overflow-hidden">
            <div className="absolute inset-0 bg-slate-50/50" />
            <ConversationThread
              messages={messagesQuery.data || []}
              pendingMessageId={messageMutation.isPending ? messageMutation.variables?.messageId : undefined}
              onResolve={(messageId, action) => messageMutation.mutate({ messageId, action })}
            />
          </div>
          <div className="shrink-0 border-t border-slate-200 bg-white p-4">
            <ReplyComposer
              key={conversationId}
              isPending={replyMutation.isPending}
              onSend={async (text, requestKey) => {
                await replyMutation.mutateAsync({ text, requestKey });
              }}
            />
          </div>
        </div>
        <div className="space-y-6 overflow-y-auto pr-2 custom-scrollbar">
          <ConversationMetadataPanel conversation={conversationQuery.data} />
          <SourceMetadataPanel message={lastMessageWithSources} />
        </div>
      </div>
    </div>
  );
}
