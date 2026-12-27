"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, Building2, Hash, MessageCircle, Send, UserRoundCheck } from "lucide-react";

import { getAdminConversation, getAdminConversationMessages } from "@/lib/api/admin";
import { queryKeys } from "@/lib/api/queryKeys";
import { formatDateTime } from "@/lib/utils/dates";

import { resolveAdminConversationChannel } from "@/components/admin/AdminConversationsTable";
import { ConversationThread } from "@/components/conversations/ConversationThread";
import { SourceMetadataPanel } from "@/components/conversations/SourceMetadataPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function AdminConversationDetailPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const conversationQuery = useQuery({
    queryKey: queryKeys.admin.conversation(conversationId),
    queryFn: () => getAdminConversation(conversationId),
  });
  const messagesQuery = useQuery({
    queryKey: queryKeys.admin.conversationMessages(conversationId),
    queryFn: () => getAdminConversationMessages(conversationId),
  });

  if (conversationQuery.isLoading || messagesQuery.isLoading) {
    return <LoadingState label="Loading admin conversation..." />;
  }

  if (conversationQuery.isError || messagesQuery.isError) {
    return <ErrorState description="Failed to load admin conversation detail." />;
  }

  const conversation = conversationQuery.data!;
  const channel = resolveAdminConversationChannel(conversation);
  const messages = (messagesQuery.data || []).map((message) => ({
    id: message.id,
    conversation_id: message.conversation_id,
    sender_type: message.sender_type,
    text: message.text,
    answer_sources_json: message.answer_sources_json,
    retrieval_metadata_json: message.retrieval_metadata_json,
    created_at: message.created_at,
  }));

  const lastMessageWithSources = [...messages]
    .reverse()
    .find((message) => message.answer_sources_json?.length || message.retrieval_metadata_json);

  return (
    <div className="space-y-6 pb-10">
      <div className="flex items-center">
        <Button asChild variant="outline" size="sm">
          <Link href="/admin/conversations">
            <ArrowLeft className="mr-1.5 size-4" />
            Back to Conversations
          </Link>
        </Button>
      </div>

      <PageHeader
        eyebrow="Read-only detail"
        title={`Conversation #${conversation.id}`}
        description="Platform-owner read-only thread and internal retrieval inspection."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={conversation.status} />
            <Badge
              variant="outline"
              className={
                channel === "whatsapp"
                  ? "gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "gap-1.5 border-sky-200 bg-sky-50 text-sky-700"
              }
            >
              {channel === "whatsapp" ? <MessageCircle className="size-3.5" /> : <Send className="size-3.5" />}
              {channel === "whatsapp" ? "WhatsApp" : "Telegram"}
            </Badge>
            {conversation.needs_human ? (
              <Badge variant="outline" className="gap-1.5 border-amber-200 bg-amber-50 text-amber-700">
                <UserRoundCheck className="size-3.5" />
                Needs Human
              </Badge>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-xs text-slate-500">Company</p>
          <Link
            href={`/admin/companies/${conversation.owner_id}`}
            className="mt-1 inline-flex items-center gap-1.5 font-medium text-indigo-600 hover:underline"
          >
            <Building2 className="size-3.5" />
            Company #{conversation.owner_id}
          </Link>
        </div>
        <div>
          <p className="text-xs text-slate-500">Project</p>
          <p className="mt-1 flex items-center gap-1.5 font-medium text-slate-900">
            <Hash className="size-3.5 text-slate-400" />
            Project #{conversation.project_id}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Last Activity</p>
          <p className="mt-1 font-medium text-slate-900">
            {formatDateTime(conversation.last_message_at || conversation.created_at)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Created</p>
          <p className="mt-1 font-medium text-slate-900">{formatDateTime(conversation.created_at)}</p>
        </div>
      </div>

      {conversation.last_error ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Last Conversation Error</AlertTitle>
          <AlertDescription>{conversation.last_error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.3fr_0.7fr]">
        <div className="relative h-[600px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/50 shadow-sm">
          <ConversationThread messages={messages} />
        </div>

        <div className="space-y-4">
          <SourceMetadataPanel message={lastMessageWithSources || null} />
        </div>
      </div>
    </div>
  );
}
