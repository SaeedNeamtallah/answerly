"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  CircleDashed,
  ShieldCheck,
  Users,
} from "lucide-react";

import type { WhatsAppIntegration } from "@/lib/api/whatsappIntegrations";
import type { BotIntegration } from "@/lib/types/bot";
import type { Conversation } from "@/lib/types/conversation";
import type { Project } from "@/lib/types/project";

import { Button } from "@/components/ui/button";

function isBotOnline(status?: string | null) {
  return ["active", "online", "ready", "connected"].includes(String(status || "").toLowerCase());
}

export function SetupChecklist({
  projects = [],
  bots = [],
  whatsappBots = [],
  conversations = [],
}: {
  projects?: Project[];
  bots?: BotIntegration[];
  whatsappBots?: WhatsAppIntegration[];
  conversations?: Conversation[];
}) {
  const allBots = [...bots, ...whatsappBots];
  const hasProject = projects.length > 0;
  const hasBot = allBots.length > 0;
  const hasHealthyBot = allBots.some((bot) => isBotOnline(bot.status) && !bot.last_error);
  const hasConversations = conversations.length > 0;

  const getStatus = (isCompleted: boolean, isCurrent: boolean) => {
    if (isCompleted) return "completed";
    if (isCurrent) return "current";
    return "pending";
  };

  const steps = [
    {
      label: "Create your first knowledge base",
      description: "Upload documents and prepare your knowledge assets.",
      href: "/knowledge-bases",
      icon: <BookOpen className="size-4 text-blue-500" />,
      bg: "bg-blue-50",
      status: getStatus(hasProject, !hasProject),
    },
    {
      label: "Connect a messaging channel",
      description: "Link a Telegram or WhatsApp bot to your knowledge base.",
      href: "/bots",
      icon: <Bot className="size-4 text-blue-500" />,
      bg: "bg-blue-50",
      status: getStatus(hasBot, hasProject && !hasBot),
    },
    {
      label: "Verify an active bot",
      description: "Confirm at least one bot is connected and healthy.",
      href: "/bots",
      icon: <ShieldCheck className="size-4 text-emerald-600" />,
      bg: "bg-emerald-50",
      status: getStatus(hasHealthyBot, hasBot && !hasHealthyBot),
    },
    {
      label: "Review customer conversations",
      description: "Monitor replies and step in when human help is needed.",
      href: "/conversations",
      icon: <Users className="size-4 text-indigo-500" />,
      bg: "bg-indigo-50",
      status: getStatus(hasConversations, hasHealthyBot && !hasConversations),
    },
  ];

  const completed = steps.filter((step) => step.status === "completed").length;
  const allComplete = completed === steps.length;
  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(null);
  const isExpanded = expandedOverride ?? !allComplete;

  return (
    <div className="flex flex-col rounded-2xl border border-slate-100 bg-white shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-6">
        <div className="flex flex-col gap-1">
          <h3 className="text-lg font-semibold text-slate-900">Setup checklist</h3>
          <p className="text-sm text-slate-500">Follow these steps to launch your Answerly workspace.</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600">
            {completed} / {steps.length} complete
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setExpandedOverride(!isExpanded)}
            aria-label={isExpanded ? "Collapse checklist" : "Expand checklist"}
            className="h-7 px-2 text-xs text-slate-500 hover:text-slate-900"
          >
            {isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </Button>
        </div>
      </div>

      {isExpanded ? (
        <div className="flex flex-col p-2">
          {steps.map((step) => (
            <div
              key={step.label}
              className="flex items-center justify-between p-4 hover:bg-slate-50 rounded-xl transition-colors"
            >
              <div className="flex items-start gap-4">
                <div className="mt-1">
                  {step.status === "completed" ? (
                    <CheckCircle2 className="size-5 text-blue-600" />
                  ) : step.status === "current" ? (
                    <CircleDashed className="size-5 text-blue-600" />
                  ) : (
                    <Circle className="size-5 text-slate-300" />
                  )}
                </div>

                <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${step.bg}`}>
                  {step.icon}
                </div>

                <div className="flex flex-col">
                  <span
                    className={`text-sm font-semibold ${
                      step.status === "completed"
                        ? "text-slate-900 line-through decoration-slate-300 decoration-1"
                        : "text-slate-900"
                    }`}
                  >
                    {step.label}
                  </span>
                  <span className="text-sm text-slate-500">{step.description}</span>
                </div>
              </div>

              <div className="ml-4 shrink-0">
                {step.status === "completed" ? (
                  <span className="text-sm font-medium text-emerald-600">Done</span>
                ) : step.status === "current" ? (
                  <Button
                    className="rounded-full bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                    size="sm"
                    asChild
                  >
                    <Link href={step.href}>Continue</Link>
                  </Button>
                ) : (
                  <Button variant="outline" className="rounded-full border-slate-200 text-slate-600" size="sm" asChild>
                    <Link href={step.href}>Open</Link>
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex items-center justify-between px-6 py-4 text-sm text-slate-600">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="size-4 text-emerald-600" />
            <span>Your workspace setup is complete.</span>
          </div>
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={() => setExpandedOverride(true)}
            className="h-auto p-0 text-indigo-600"
          >
            Show steps
          </Button>
        </div>
      )}
    </div>
  );
}
