"use client";

import { UserRoundCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils/cn";

const statuses = ["all", "open", "escalated", "resolved", "blocked"] as const;
const channels = [
  { value: "all", label: "All Channels" },
  { value: "telegram", label: "Telegram" },
  { value: "whatsapp", label: "WhatsApp" },
] as const;

export function ConversationFilters({
  status,
  onStatusChange,
  channel = "all",
  onChannelChange,
  needsHumanOnly = false,
  onNeedsHumanOnlyChange,
}: {
  status: string;
  onStatusChange: (value: string) => void;
  channel?: "all" | "telegram" | "whatsapp";
  onChannelChange?: (value: "all" | "telegram" | "whatsapp") => void;
  needsHumanOnly?: boolean;
  onNeedsHumanOnlyChange?: (value: boolean) => void;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="hidden sm:flex items-center rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
        {statuses.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => onStatusChange(item)}
            className={cn(
              "px-3 py-1.5 text-sm font-medium rounded-md transition-all capitalize",
              status === item
                ? "bg-slate-100 text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-900"
            )}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="sm:hidden">
        <Select value={status} onValueChange={onStatusChange}>
          <SelectTrigger className="w-full h-10 rounded-xl bg-white border-slate-200">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            {statuses.map((item) => (
              <SelectItem key={item} value={item} className="capitalize">
                {item}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onChannelChange ? (
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            {channels.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => onChannelChange(item.value)}
                className={cn(
                  "px-2.5 py-1 text-xs font-medium rounded-md transition-all",
                  channel === item.value
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-500 hover:text-slate-900"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}

        {onNeedsHumanOnlyChange ? (
          <Button
            type="button"
            variant={needsHumanOnly ? "destructive" : "outline"}
            size="sm"
            onClick={() => onNeedsHumanOnlyChange(!needsHumanOnly)}
            className="h-9 rounded-lg"
          >
            <UserRoundCheck className="size-4 mr-1.5" />
            Needs Human
          </Button>
        ) : null}
      </div>
    </div>
  );
}
