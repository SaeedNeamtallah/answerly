import Link from "next/link";
import { Bot, ExternalLink, MessageSquare } from "lucide-react";

import type { WhatsAppIntegration } from "@/lib/api/whatsappIntegrations";
import type { BotIntegration } from "@/lib/types/bot";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";

export function LinkedBotsPanel({
  bots,
  whatsappBots = [],
}: {
  bots: BotIntegration[];
  whatsappBots?: WhatsAppIntegration[];
}) {
  const items = [
    ...bots.map((bot) => ({
      key: `tg-${bot.id}`,
      name: bot.name,
      channel: "Telegram" as const,
      subtitle: bot.telegram_username
        ? bot.telegram_username.startsWith("@")
          ? bot.telegram_username
          : `@${bot.telegram_username}`
        : "Telegram username pending",
      status: bot.status,
      href: `/telegram-bots/${bot.id}`,
    })),
    ...whatsappBots.map((bot) => ({
      key: `wa-${bot.id}`,
      name: bot.name,
      channel: "WhatsApp" as const,
      subtitle: bot.phone_number || "WhatsApp session",
      status: bot.status,
      href: `/whatsapp-bots/${bot.id}`,
    })),
  ];

  if (items.length === 0) {
    return (
      <EmptyState
        title="No linked bots"
        description="Connect a Telegram or WhatsApp bot when this knowledge base is ready."
        actionLabel="Manage bots"
        actionHref="/bots"
      />
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {items.map((bot) => (
        <Card key={bot.key} className="border-border/80 bg-card shadow-sm">
          <CardContent className="flex items-center justify-between gap-4 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                  bot.channel === "WhatsApp"
                    ? "bg-emerald-50 text-emerald-600"
                    : "bg-primary/10 text-primary"
                }`}
              >
                {bot.channel === "WhatsApp" ? <MessageSquare className="size-4" /> : <Bot className="size-4" />}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate font-medium text-foreground">{bot.name}</p>
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                    {bot.channel}
                  </Badge>
                </div>
                <p className="truncate text-sm text-muted-foreground">{bot.subtitle}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <StatusBadge status={bot.status} />
              <Link href={bot.href} className="text-muted-foreground hover:text-foreground" aria-label={`Open ${bot.name}`}>
                <ExternalLink className="size-4" />
              </Link>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
