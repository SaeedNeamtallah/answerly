import type { ConversationMessage, MessageResolution } from "@/lib/types/conversation";

import { EmptyState } from "@/components/shared/EmptyState";
import { Button } from "@/components/ui/button";
import { MessageBubble } from "@/components/conversations/MessageBubble";

function getSourceNames(sources: ConversationMessage["answer_sources_json"]): string[] {
  if (!Array.isArray(sources) || sources.length === 0) return [];
  const names: string[] = [];
  for (const source of sources) {
    const raw = typeof source?.document_name === "string" ? source.document_name.trim() : "";
    if (raw && !names.includes(raw)) {
      names.push(raw);
    }
  }
  return names;
}

export function ConversationThread({
  messages,
  pendingMessageId,
  onResolve,
}: {
  messages: ConversationMessage[];
  pendingMessageId?: number;
  onResolve?: (messageId: number, action: MessageResolution) => void;
}) {
  if (messages.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-8">
        <EmptyState title="No messages" description="This conversation does not have messages yet." />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-y-auto p-6 space-y-4 custom-scrollbar">
      {messages.map((message) => {
        const sourceNames = message.sender_type === "bot" ? getSourceNames(message.answer_sources_json) : [];
        return (
        <div key={message.id} className="flex flex-col gap-2">
          <MessageBubble message={message} />
          {sourceNames.length > 0 ? (
            <div className="flex flex-wrap justify-end gap-1.5 px-1">
              <span className="self-center text-[11px] text-slate-500">Sources:</span>
              {sourceNames.map((name) => (
                <span
                  key={name}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600"
                >
                  {name}
                </span>
              ))}
            </div>
          ) : null}
          {message.delivery_status === "review" ? (
            <div className="flex flex-wrap justify-end gap-2">
              <span className="self-center text-xs text-amber-800">Awaiting human review</span>
              {onResolve ? (
                <>
                  <Button size="sm" variant="outline" disabled={pendingMessageId === message.id} onClick={() => onResolve(message.id, "reject")}>Reject</Button>
                  <Button size="sm" disabled={pendingMessageId === message.id} onClick={() => onResolve(message.id, "approve")}>Approve and queue</Button>
                </>
              ) : null}
            </div>
          ) : message.delivery_status === "uncertain" ? (
            <div className="flex flex-wrap justify-end gap-2">
              <span className="self-center text-xs text-amber-800">Delivery unconfirmed</span>
              {onResolve ? (
                <>
                  <Button size="sm" variant="outline" disabled={pendingMessageId === message.id} onClick={() => onResolve(message.id, "dismiss")}>Dismiss</Button>
                  <Button size="sm" variant="outline" disabled={pendingMessageId === message.id} onClick={() => onResolve(message.id, "confirm_sent")}>Confirm delivered</Button>
                </>
              ) : null}
            </div>
          ) : message.delivery_status === "failed" ? (
            <p className="text-right text-xs text-slate-600">Closed without confirmed delivery</p>
          ) : null}
        </div>
        );
      })}
    </div>
  );
}
