"use client";

import { Pie, PieChart, Cell } from "recharts";
import { Activity, ArrowRight } from "lucide-react";
import Link from "next/link";

import type { WhatsAppIntegration } from "@/lib/api/whatsappIntegrations";
import type { BotIntegration } from "@/lib/types/bot";
import { EmptyState } from "@/components/shared/EmptyState";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

interface UnifiedBotSummary {
  key: string;
  id: number;
  name: string;
  channel: "telegram" | "whatsapp";
  handle: string | null;
  status: string;
  last_error: string | null;
  href: string;
}

function isBotOnline(status?: string | null) {
  return ["active", "online", "ready", "connected"].includes(String(status || "").toLowerCase());
}

function hasBotIssue(bot: { status?: string | null; last_error?: string | null }) {
  const status = String(bot.status || "").toLowerCase();
  return Boolean(bot.last_error) || status === "error" || status === "degraded" || status === "expired";
}

function formatTelegramHandle(username?: string | null) {
  if (!username) return null;
  return username.startsWith("@") ? username : `@${username}`;
}

export function BotHealthPanelContent({
  bots,
  whatsappBots = [],
}: {
  bots: BotIntegration[];
  whatsappBots?: WhatsAppIntegration[];
}) {
  const unifiedBots: UnifiedBotSummary[] = [
    ...bots.map((bot) => ({
      key: `tg-${bot.id}`,
      id: bot.id,
      name: bot.name,
      channel: "telegram" as const,
      handle: formatTelegramHandle(bot.telegram_username),
      status: bot.status,
      last_error: bot.last_error || null,
      href: `/telegram-bots/${bot.id}`,
    })),
    ...whatsappBots.map((bot) => ({
      key: `wa-${bot.id}`,
      id: bot.id,
      name: bot.name,
      channel: "whatsapp" as const,
      handle: bot.phone_number || null,
      status: bot.status,
      last_error: bot.last_error || null,
      href: `/whatsapp-bots/${bot.id}`,
    })),
  ];

  if (unifiedBots.length === 0) {
    return (
      <EmptyState
        title="No bots connected"
        description="Connect a Telegram or WhatsApp bot once your knowledge base is ready."
        actionLabel="Connect bot"
        actionHref="/bots"
      />
    );
  }

  const totalBots = unifiedBots.length;
  const issueBots = unifiedBots.filter((bot) => hasBotIssue(bot));
  const healthyBots = unifiedBots.filter((bot) => !hasBotIssue(bot) && isBotOnline(bot.status));
  const otherCount = Math.max(totalBots - healthyBots.length - issueBots.length, 0);

  const chartData = [
    {
      name: "Healthy",
      value: healthyBots.length,
      fill: "#10b981",
      percent: `${Math.round((healthyBots.length / totalBots) * 100)}%`,
    },
    {
      name: "Issues",
      value: issueBots.length,
      fill: "#f59e0b",
      percent: `${Math.round((issueBots.length / totalBots) * 100)}%`,
    },
    {
      name: "Offline / Setup",
      value: otherCount,
      fill: "#6366f1",
      percent: `${Math.round((otherCount / totalBots) * 100)}%`,
    },
  ];

  const featuredBots = [...unifiedBots].slice(0, 4);

  return (
    <div className="flex flex-col rounded-2xl border border-slate-100 bg-white shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
      <div className="flex items-center justify-between p-6 pb-2">
        <div className="flex flex-col gap-1">
          <h3 className="text-lg font-semibold text-slate-900">Bot health</h3>
          <p className="text-sm text-slate-500">Live status across Telegram and WhatsApp bots</p>
        </div>
        <Link
          href="/bots"
          className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          All Bots
          <ArrowRight className="size-3.5 text-slate-400" />
        </Link>
      </div>

      <div className="grid gap-6 p-6 md:grid-cols-[170px_1fr] items-center">
        <div className="relative">
          <ChartContainer config={{}} className="mx-auto aspect-square max-h-44">
            <PieChart>
              <ChartTooltip content={<ChartTooltipContent />} />
              <Pie
                data={chartData}
                dataKey="value"
                nameKey="name"
                innerRadius={52}
                outerRadius={72}
                strokeWidth={0}
                paddingAngle={2}
              >
                {chartData.map((entry) => (
                  <Cell key={entry.name} fill={entry.fill} />
                ))}
              </Pie>
            </PieChart>
          </ChartContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold text-slate-900">{totalBots}</span>
            <span className="text-xs font-medium text-slate-500">Total Bots</span>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2.5">
            {chartData.map((item) => (
              <div key={item.name} className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="size-2 rounded-full" style={{ backgroundColor: item.fill }} />
                  <span className="text-sm font-medium text-slate-700">{item.name}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <span className="font-semibold text-slate-900">{item.value}</span>
                  <span className="w-10 text-right text-slate-500">{item.percent}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col rounded-xl bg-slate-50/70 p-4 relative">
            <Activity className="absolute top-3.5 right-3.5 size-4 text-emerald-500 opacity-60" />
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Connected Bots
            </h4>
            <div className="flex flex-col gap-2.5">
              {featuredBots.map((bot) => {
                const isErr = hasBotIssue(bot);
                return (
                  <div key={bot.key} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={bot.href}
                        className="block text-sm font-medium text-slate-800 hover:text-indigo-600 truncate"
                        title={bot.name}
                      >
                        {bot.name}
                      </Link>
                      <span className="text-xs text-slate-500 truncate block">
                        {bot.handle || (bot.channel === "whatsapp" ? "WhatsApp" : "Telegram")}
                      </span>
                    </div>
                    {isErr ? (
                      <span
                        className="shrink-0 rounded-md px-2 py-0.5 text-xs font-medium bg-rose-100 text-rose-700 truncate max-w-[140px]"
                        title={bot.last_error || bot.status}
                      >
                        {bot.last_error || bot.status}
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-md px-2 py-0.5 text-xs font-medium bg-emerald-50 text-emerald-700 capitalize">
                        {isBotOnline(bot.status) ? "Online" : bot.status}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            {issueBots.length > 0 && (
              <Link
                href="/bots?filter=errors"
                className="mt-3.5 inline-flex items-center text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                View all errors ({issueBots.length}) <ArrowRight className="ml-1 size-3.5" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
