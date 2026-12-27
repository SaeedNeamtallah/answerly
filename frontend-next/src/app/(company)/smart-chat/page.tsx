"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";
import {
  BotMessageSquare,
  Database,
  MessagesSquare,
  Settings2,
  RotateCcw,
  Sparkles,
  Zap,
} from "lucide-react";

import { getApiErrorMessage } from "@/lib/api/client";
import { getProviders } from "@/lib/api/config";
import { listProjects, normalizeProjectListResponse } from "@/lib/api/projects";
import { askProject } from "@/lib/api/query";
import { queryKeys } from "@/lib/api/queryKeys";
import { canAccessAdmin } from "@/lib/auth/permissions";
import type { QueryResponse } from "@/lib/types/query";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/lib/utils/cn";

import { TestChatPanel } from "@/components/knowledge-bases/TestChatPanel";
import { ModelSelector, getModelInfo } from "@/components/chat/ModelSelector";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { Button } from "@/components/ui/button";

interface ChatHistoryEntry {
  id: string;
  question: string;
  response: QueryResponse;
}

function detectLanguage(text: string): "ar" | "en" {
  return /[\u0600-\u06FF]/.test(text) ? "ar" : "en";
}

function SmartChatContent() {
  const searchParams = useSearchParams();
  const projectIdFromQuery = searchParams.get("projectId") || "";
  const currentUser = useAuthStore((state) => state.currentUser);
  const isOwner = canAccessAdmin(currentUser);

  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [selectedModel, setSelectedModel] = useState<string>("");
  const [history, setHistory] = useState<ChatHistoryEntry[]>([]);
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);

  const projectsQuery = useQuery({
    queryKey: queryKeys.projects.all,
    queryFn: listProjects,
    select: normalizeProjectListResponse,
  });

  const providersQuery = useQuery({
    queryKey: queryKeys.providers,
    queryFn: getProviders,
  });

  const projects = projectsQuery.data || [];
  const queryParamMatchesProject =
    projectIdFromQuery && projects.some((project) => String(project.id) === projectIdFromQuery);

  const effectiveProjectId =
    selectedProjectId ||
    (queryParamMatchesProject ? projectIdFromQuery : "") ||
    (projects[0] ? String(projects[0].id) : "");

  const availableModels = providersQuery.data?.available?.llm || [];
  const currentModelId =
    selectedModel || providersQuery.data?.llm_provider || availableModels[0] || "";
  const activeModelMeta = getModelInfo(currentModelId);

  const queryMutation = useMutation({
    mutationFn: (question: string) =>
      askProject(effectiveProjectId, {
        query: question,
        language: detectLanguage(question),
        llm_provider: currentModelId || undefined,
      }),
    onSuccess: (response, question) => {
      const entry: ChatHistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        question,
        response,
      };
      setHistory((current) => [entry, ...current]);
      setActiveEntryId(entry.id);
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to generate answer"));
    },
  });

  if (projectsQuery.isLoading || providersQuery.isLoading) {
    return <LoadingState label="Loading Smart Chat..." />;
  }

  if (projectsQuery.isError) {
    return <ErrorState description="Failed to load knowledge bases." onRetry={() => void projectsQuery.refetch()} />;
  }

  const activeEntry =
    (activeEntryId ? history.find((entry) => entry.id === activeEntryId) : null) || history[0] || null;

  return (
    <div className="space-y-8 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Smart Chat</h1>
          <p className="text-sm text-slate-500 mt-1">
            Test your knowledge base queries and verify grounded answers before publishing to customers.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            className="h-10 rounded-xl px-4 border-slate-200 text-slate-600 bg-white hover:bg-slate-50"
            disabled={history.length === 0}
            onClick={() => {
              setHistory([]);
              setActiveEntryId(null);
            }}
          >
            <RotateCcw className="size-4 mr-2" />
            Clear History
          </Button>
          {isOwner ? (
            <Button asChild className="h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs px-4">
              <Link href="/admin/settings">
                <Settings2 className="mr-2 size-4" />
                AI Settings
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          title="No knowledge bases"
          description="Create a knowledge base and upload documents before starting Smart Chat."
          actionLabel="Go to Knowledge Bases"
          actionHref="/knowledge-bases"
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px] items-start">
          <div className="flex flex-col gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2 flex items-center gap-2">
                    <Database className="size-4 text-indigo-500" />
                    Knowledge Base Selector
                  </h3>
                  <Select value={effectiveProjectId} onValueChange={setSelectedProjectId}>
                    <SelectTrigger className="w-full h-11 rounded-xl bg-slate-50/50 border-slate-200">
                      <SelectValue placeholder="Select knowledge base..." />
                    </SelectTrigger>
                    <SelectContent>
                      {projects.map((project) => (
                        <SelectItem key={project.id} value={String(project.id)}>
                          {project.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="border-t md:border-t-0 md:border-l md:pl-6 border-slate-100 pt-4 md:pt-0">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                      <Sparkles className="size-4 text-indigo-500" />
                      Active AI Model
                    </h3>
                    {availableModels.length > 0 ? (
                      <span className="text-[11px] font-medium text-slate-400">Select to switch</span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <ModelSelector
                      selectedModel={currentModelId}
                      onSelectModel={setSelectedModel}
                      availableModels={availableModels}
                    />
                  </div>
                  {providersQuery.isError ? (
                    <p className="mt-2 text-xs text-amber-600">
                      Could not load model catalog; queries will use the default backend model.
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            {effectiveProjectId ? (
              <TestChatPanel
                onSubmit={(question) => queryMutation.mutate(question)}
                isPending={queryMutation.isPending}
                result={activeEntry?.response || null}
                displayedQuestion={activeEntry?.question ?? null}
                activeModelName={activeModelMeta.name}
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-12 text-center border-dashed">
                <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-white shadow-xs border border-slate-100 mb-4">
                  <BotMessageSquare className="size-5 text-slate-400" />
                </div>
                <h3 className="text-sm font-medium text-slate-900">No knowledge base selected</h3>
                <p className="mt-1 text-sm text-slate-500">Select a knowledge base above to start testing queries.</p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-6 sticky top-6">
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center gap-3 text-slate-500 mb-2">
                  <div className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600">
                    <Database className="size-4" />
                  </div>
                  <h3 className="text-xs font-medium">Knowledge Bases</h3>
                </div>
                <div className="text-2xl font-bold text-slate-900">{projects.length}</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center gap-3 text-slate-500 mb-2">
                  <div className="rounded-lg bg-emerald-50 p-1.5 text-emerald-600">
                    <MessagesSquare className="size-4" />
                  </div>
                  <h3 className="text-xs font-medium">Session Queries</h3>
                </div>
                <div className="text-2xl font-bold text-slate-900">{history.length}</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center gap-3 text-slate-500 mb-2">
                  <div className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600">
                    <Zap className="size-4" />
                  </div>
                  <h3 className="text-xs font-medium">Selected Engine</h3>
                </div>
                <div className="text-base font-semibold text-slate-900 truncate">
                  {activeModelMeta.name}
                </div>
                <span className="text-xs text-slate-400 mt-0.5 block truncate">
                  {activeModelMeta.provider}
                </span>
              </div>
            </div>

            {history.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="border-b border-slate-200 bg-slate-50/50 px-5 py-4 flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                    <RotateCcw className="size-4 text-indigo-500" />
                    Session History
                  </h3>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-600">
                    {history.length}
                  </span>
                </div>
                <div className="p-2 max-h-[400px] overflow-y-auto custom-scrollbar space-y-1">
                  {history.map((item) => {
                    const isActive = activeEntry?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveEntryId(item.id)}
                        className={cn(
                          "w-full text-left p-3 rounded-xl transition-colors border",
                          isActive
                            ? "bg-indigo-50/70 border-indigo-200"
                            : "border-transparent hover:bg-slate-50 hover:border-slate-100"
                        )}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-medium text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                            {item.response.model_used
                              ? getModelInfo(item.response.model_used).name
                              : activeModelMeta.name}
                          </span>
                          {item.response.sources ? (
                            <span className="text-[10px] text-slate-400">
                              {item.response.sources.length} sources
                            </span>
                          ) : null}
                        </div>
                        <p className="line-clamp-1 text-xs font-semibold text-slate-900 mb-0.5" dir="auto">
                          {item.question}
                        </p>
                        <p className="line-clamp-2 text-xs text-slate-600 leading-relaxed" dir="auto">
                          {item.response.answer}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SmartChatPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading Smart Chat..." />}>
      <SmartChatContent />
    </Suspense>
  );
}
