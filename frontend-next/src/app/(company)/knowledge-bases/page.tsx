"use client";

import { useQuery } from "@tanstack/react-query";
import { BookOpen, Bot, Info, MessageSquareText, Plus, RefreshCw, TrendingUp } from "lucide-react";

import { listBotIntegrations } from "@/lib/api/botIntegrations";
import { listProjects, normalizeProjectListResponse } from "@/lib/api/projects";
import { queryKeys } from "@/lib/api/queryKeys";
import { listWhatsAppIntegrations } from "@/lib/api/whatsappIntegrations";

import { KnowledgeBaseFormDialog } from "@/components/knowledge-bases/KnowledgeBaseFormDialog";
import { KnowledgeBaseTable } from "@/components/knowledge-bases/KnowledgeBaseTable";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { Button } from "@/components/ui/button";

export default function KnowledgeBasesPage() {
  const query = useQuery({
    queryKey: queryKeys.projects.all,
    queryFn: listProjects,
    select: normalizeProjectListResponse,
  });

  const botsQuery = useQuery({
    queryKey: queryKeys.bots.all,
    queryFn: listBotIntegrations,
  });

  const whatsappBotsQuery = useQuery({
    queryKey: queryKeys.whatsappBots.all,
    queryFn: async () => {
      try {
        return await listWhatsAppIntegrations();
      } catch {
        return [];
      }
    },
  });

  if (query.isLoading || botsQuery.isLoading) {
    return <LoadingState label="Loading knowledge bases..." />;
  }

  if (query.isError || botsQuery.isError) {
    return (
      <ErrorState
        description="Failed to load knowledge bases."
        onRetry={() => {
          void query.refetch();
          void botsQuery.refetch();
          void whatsappBotsQuery.refetch();
        }}
      />
    );
  }

  const projects = query.data || [];
  const bots = botsQuery.data || [];
  const whatsappBots = whatsappBotsQuery.data || [];

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Knowledge Bases</h1>
          <p className="text-sm text-slate-500 mt-1">
            Organize and manage company knowledge repositories for your bots.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <KnowledgeBaseFormDialog
            trigger={
              <Button className="h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm px-4">
                <Plus className="mr-2 size-4" />
                New Knowledge Base
              </Button>
            }
          />
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm p-8 sm:p-10">
          <div className="absolute top-0 right-0 w-1/2 h-full bg-gradient-to-l from-indigo-50/50 to-transparent pointer-events-none" />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-8">
            <div className="relative size-32 shrink-0">
              <div className="absolute inset-0 rounded-full bg-indigo-100/50 blur-xl" />
              <div className="relative size-full rounded-full border-4 border-white bg-indigo-50 flex items-center justify-center shadow-inner">
                <BookOpen className="size-10 text-indigo-500" />
              </div>
              <div className="absolute -top-2 -right-2 size-10 rounded-full bg-white shadow-md flex items-center justify-center border border-slate-100">
                <MessageSquareText className="size-5 text-emerald-500" />
              </div>
              <div className="absolute -bottom-2 -left-2 size-10 rounded-full bg-white shadow-md flex items-center justify-center border border-slate-100">
                <Bot className="size-5 text-blue-500" />
              </div>
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Build your company knowledge hub</h2>
              <p className="mt-2 text-slate-600 max-w-xl leading-relaxed">
                Knowledge Bases store your documents and policies so your Telegram and WhatsApp bots can answer customer questions accurately.
              </p>
              <div className="mt-5 flex items-center gap-3">
                <KnowledgeBaseFormDialog
                  trigger={
                    <Button className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm">
                      <Plus className="mr-2 size-4" />
                      Create your first Knowledge Base
                    </Button>
                  }
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-end">
            <div className="flex items-center gap-3 text-sm text-slate-500">
              <span>
                {projects.length} {projects.length === 1 ? "knowledge base" : "knowledge bases"}
              </span>
            </div>
          </div>

          <KnowledgeBaseTable projects={projects} bots={bots} whatsappBots={whatsappBots} />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-8">
        <div className="rounded-2xl border border-slate-200 bg-indigo-50/50 p-5 flex items-start gap-3">
          <Info className="size-5 text-indigo-500 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold text-slate-900 text-sm">Tips</h4>
            <p className="text-xs text-slate-500 mt-1">Best practices for knowledge bases.</p>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 flex items-start gap-4 shadow-sm">
          <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600 ring-1 ring-emerald-100 shrink-0">
            <RefreshCw className="size-4" />
          </div>
          <div>
            <h4 className="font-semibold text-slate-900 text-sm">Keep your content fresh</h4>
            <p className="text-xs text-slate-500 mt-1">Regularly update documents for better accuracy.</p>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 flex items-start gap-4 shadow-sm">
          <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600 ring-1 ring-blue-100 shrink-0">
            <TrendingUp className="size-4" />
          </div>
          <div>
            <h4 className="font-semibold text-slate-900 text-sm">Test in Smart Chat</h4>
            <p className="text-xs text-slate-500 mt-1">Verify answers and sources before connecting channels.</p>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 flex items-start gap-4 shadow-sm">
          <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600 ring-1 ring-indigo-100 shrink-0">
            <Bot className="size-4" />
          </div>
          <div>
            <h4 className="font-semibold text-slate-900 text-sm">Connect to bots</h4>
            <p className="text-xs text-slate-500 mt-1">Link knowledge bases to Telegram or WhatsApp bots.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
