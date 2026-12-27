"use client";

import { useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";

function createRequestKey(): string {
  try {
    if (typeof globalThis.crypto?.randomUUID === "function") {
      return globalThis.crypto.randomUUID();
    }
    if (typeof globalThis.crypto?.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      globalThis.crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
  } catch {
    // Fall through to non-crypto fallback in restricted HTTP contexts.
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}

export function ReplyComposer({
  isPending,
  onSend,
}: {
  isPending: boolean;
  onSend: (text: string, requestKey: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const requestKey = useRef<string | null>(null);
  const submitting = useRef(false);

  async function send() {
    if (submitting.current || !text.trim()) return;

    try {
      submitting.current = true;
      requestKey.current ??= createRequestKey();
      await onSend(text, requestKey.current);
      setText("");
      requestKey.current = null;
    } catch {
      // Keep the draft and key available for a retry.
    } finally {
      submitting.current = false;
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <textarea
          rows={3}
          value={text}
          disabled={isPending}
          onChange={(event) => {
            requestKey.current = null;
            setText(event.target.value);
          }}
          placeholder="Type your reply..."
          dir="auto"
          className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all custom-scrollbar"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
        />
      </div>
      <div className="flex items-center justify-end gap-3">
        <span className="text-xs text-slate-400 hidden sm:inline-block">Press Enter to send</span>
        <button
          type="button"
          onClick={() => void send()}
          disabled={isPending || !text.trim()}
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          Reply
        </button>
      </div>
    </div>
  );
}
