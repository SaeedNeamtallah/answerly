"use client";

import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  Bot,
  BrainCircuit,
  Database,
  KeyRound,
  Loader2,
  MessageSquare,
  Network,
  RotateCcw,
  Rows3,
  Save,
  Settings2,
} from "lucide-react";

import { getApiErrorMessage } from "@/lib/api/client";
import { getProviders, updateProviders } from "@/lib/api/config";
import { queryKeys } from "@/lib/api/queryKeys";
import { DEFAULT_ENTERPRISE_SYSTEM_PROMPT, DEFAULT_MAX_AGENT_MESSAGE_CHARS } from "@/lib/constants/prompts";
import type { ProviderConfigUpdatePayload } from "@/lib/types/config";

import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/shared/ErrorState";
import { FormSection } from "@/components/shared/FormSection";
import { LoadingState } from "@/components/shared/LoadingState";
import { MetricCard } from "@/components/shared/MetricCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const settingsSchema = z.object({
  llm_provider: z.string().min(1, "Select an LLM provider"),
  embedding_provider: z.string().min(1, "Select an embedding provider"),
  vector_db_provider: z.string().optional(),
  retrieval_top_k: z.coerce.number().int().min(1, "Must be at least 1").max(100, "Maximum is 100"),
  chunk_size: z.coerce.number().int().min(100, "Must be at least 100"),
  chunk_overlap: z.coerce.number().int().min(0, "Cannot be negative"),
  retrieval_hybrid_enabled: z.boolean(),
  query_rewrite_enabled: z.boolean(),
  agent_max_message_chars: z.coerce
    .number()
    .int()
    .min(100, "Must be at least 100 characters")
    .max(4096, "Maximum is 4096 characters"),
  default_system_prompt: z.string().optional(),
  gemini_api_key: z.string().optional(),
  cohere_api_key: z.string().optional(),
  openrouter_api_key: z.string().optional(),
  groq_api_key: z.string().optional(),
  cerebras_api_key: z.string().optional(),
});

type SettingsFormInput = z.input<typeof settingsSchema>;
type SettingsFormValues = z.output<typeof settingsSchema>;

export default function PlatformSettingsPage() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.providers,
    queryFn: getProviders,
  });

  const form = useForm<SettingsFormInput, unknown, SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      llm_provider: "",
      embedding_provider: "",
      vector_db_provider: "",
      retrieval_top_k: 5,
      chunk_size: 1000,
      chunk_overlap: 200,
      retrieval_hybrid_enabled: false,
      query_rewrite_enabled: false,
      agent_max_message_chars: DEFAULT_MAX_AGENT_MESSAGE_CHARS,
      default_system_prompt: DEFAULT_ENTERPRISE_SYSTEM_PROMPT,
      gemini_api_key: "",
      cohere_api_key: "",
      openrouter_api_key: "",
      groq_api_key: "",
      cerebras_api_key: "",
    },
  });

  useEffect(() => {
    if (!query.data) return;
    form.reset({
      llm_provider: query.data.llm_provider ?? "",
      embedding_provider: query.data.embedding_provider ?? "",
      vector_db_provider: query.data.vector_db_provider ?? "",
      retrieval_top_k: query.data.retrieval_top_k ?? 5,
      chunk_size: query.data.chunk_size ?? 1000,
      chunk_overlap: query.data.chunk_overlap ?? 200,
      retrieval_hybrid_enabled: Boolean(query.data.retrieval_hybrid_enabled),
      query_rewrite_enabled: Boolean(query.data.query_rewrite_enabled),
      agent_max_message_chars: query.data.agent_max_message_chars ?? DEFAULT_MAX_AGENT_MESSAGE_CHARS,
      default_system_prompt: query.data.default_system_prompt ?? DEFAULT_ENTERPRISE_SYSTEM_PROMPT,
      gemini_api_key: query.data.gemini_api_key ?? "",
      cohere_api_key: query.data.cohere_api_key ?? "",
      openrouter_api_key: query.data.openrouter_api_key ?? "",
      groq_api_key: query.data.groq_api_key ?? "",
      cerebras_api_key: query.data.cerebras_api_key ?? "",
    });
  }, [form, query.data]);

  const mutation = useMutation({
    mutationFn: (values: SettingsFormValues) => {
      const payload: ProviderConfigUpdatePayload = {
        llm_provider: values.llm_provider,
        embedding_provider: values.embedding_provider,
        vector_db_provider: values.vector_db_provider || undefined,
        retrieval_top_k: values.retrieval_top_k,
        chunk_size: values.chunk_size,
        chunk_overlap: values.chunk_overlap,
        retrieval_hybrid_enabled: values.retrieval_hybrid_enabled,
        query_rewrite_enabled: values.query_rewrite_enabled,
        agent_max_message_chars: values.agent_max_message_chars,
        default_system_prompt: values.default_system_prompt,
      };

      const apiKeyFields = [
        "gemini_api_key",
        "cohere_api_key",
        "openrouter_api_key",
        "groq_api_key",
        "cerebras_api_key",
      ] as const;

      for (const field of apiKeyFields) {
        const raw = values[field]?.trim();
        if (raw && raw !== "••••••••") {
          payload[field] = raw;
        }
      }

      return updateProviders(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.providers });
      toast.success("Platform settings updated successfully");
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to update platform settings"));
    },
  });

  const llmProvider = useWatch({ control: form.control, name: "llm_provider" });
  const embeddingProvider = useWatch({ control: form.control, name: "embedding_provider" });
  const vectorDbProvider = useWatch({ control: form.control, name: "vector_db_provider" });
  const hybridEnabled = useWatch({ control: form.control, name: "retrieval_hybrid_enabled" });
  const queryRewriteEnabled = useWatch({ control: form.control, name: "query_rewrite_enabled" });
  const watchedMaxChars = useWatch({ control: form.control, name: "agent_max_message_chars" });

  if (query.isLoading) {
    return <LoadingState label="Loading platform settings..." />;
  }

  if (query.isError) {
    return <ErrorState description={getApiErrorMessage(query.error, "Failed to load platform settings.")} />;
  }

  const available = query.data?.available || {};
  const displayedMaxChars = Number.isFinite(Number(watchedMaxChars))
    ? Number(watchedMaxChars)
    : query.data?.agent_max_message_chars ?? DEFAULT_MAX_AGENT_MESSAGE_CHARS;

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Platform administration"
        title="Platform Settings"
        description="Manage global AI providers, credentials, retrieval and chunking parameters, and default agent instructions."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <MetricCard
          title="LLM Provider"
          value={query.data?.llm_provider || "Unset"}
          icon={<BrainCircuit className="size-4" />}
          tone="info"
        />
        <MetricCard
          title="Embedding"
          value={query.data?.embedding_provider || "Unset"}
          icon={<Network className="size-4" />}
          tone="default"
        />
        <MetricCard
          title="Vector DB"
          value={query.data?.vector_db_provider || "Unset"}
          icon={<Database className="size-4" />}
          tone="success"
        />
        <MetricCard
          title="Retrieval Top K"
          value={query.data?.retrieval_top_k ?? 0}
          icon={<Rows3 className="size-4" />}
          tone="warning"
        />
        <MetricCard
          title="Max Agent Chars"
          value={`${query.data?.agent_max_message_chars ?? DEFAULT_MAX_AGENT_MESSAGE_CHARS} chars`}
          icon={<MessageSquare className="size-4" />}
          tone="purple"
        />
      </div>

      <form
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        className="space-y-6 max-w-5xl"
      >
        <FormSection
          title="AI Providers"
          description="Select the core language model, embedding engine, and vector database used across the platform."
        >
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="llm_provider" className="flex items-center gap-1.5">
                <Settings2 className="size-3.5 text-indigo-500" />
                LLM Provider
              </Label>
              <Select
                value={llmProvider || ""}
                onValueChange={(value) => form.setValue("llm_provider", value, { shouldValidate: true })}
              >
                <SelectTrigger id="llm_provider">
                  <SelectValue placeholder="Choose provider" />
                </SelectTrigger>
                <SelectContent>
                  {(available.llm || []).map((provider) => (
                    <SelectItem key={provider} value={provider}>
                      {provider}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.llm_provider ? (
                <p className="text-xs text-destructive">{form.formState.errors.llm_provider.message}</p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="embedding_provider">Embedding Provider</Label>
              <Select
                value={embeddingProvider || ""}
                onValueChange={(value) =>
                  form.setValue("embedding_provider", value, { shouldValidate: true })
                }
              >
                <SelectTrigger id="embedding_provider">
                  <SelectValue placeholder="Choose provider" />
                </SelectTrigger>
                <SelectContent>
                  {(available.embedding || []).map((provider) => (
                    <SelectItem key={provider} value={provider}>
                      {provider}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.embedding_provider ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.embedding_provider.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="vector_db_provider">Vector DB Provider</Label>
              <Select
                value={vectorDbProvider || ""}
                onValueChange={(value) =>
                  form.setValue("vector_db_provider", value, { shouldValidate: true })
                }
              >
                <SelectTrigger id="vector_db_provider">
                  <SelectValue placeholder="Choose provider" />
                </SelectTrigger>
                <SelectContent>
                  {(available.vector_db || []).map((provider) => (
                    <SelectItem key={provider} value={provider}>
                      {provider}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </FormSection>

        <FormSection
          title="Provider API Credentials"
          description="Configured keys are shown masked as ••••••••. Enter a new key to rotate it, or leave existing masked/empty values untouched to keep current credentials."
        >
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                ["gemini_api_key", "Gemini API Key"],
                ["cohere_api_key", "Cohere API Key"],
                ["openrouter_api_key", "OpenRouter API Key"],
                ["groq_api_key", "Groq API Key"],
                ["cerebras_api_key", "Cerebras API Key"],
              ] as const
            ).map(([field, label]) => (
              <div key={field} className="space-y-2">
                <Label htmlFor={field} className="flex items-center gap-1.5">
                  <KeyRound className="size-3.5 text-slate-400" />
                  {label}
                </Label>
                <Input
                  id={field}
                  type="password"
                  autoComplete="new-password"
                  placeholder={`Enter ${label}`}
                  {...form.register(field)}
                />
              </div>
            ))}
          </div>
        </FormSection>

        <FormSection
          title="Retrieval & Chunking"
          description="Configure document chunking boundaries and RAG retrieval behavior."
        >
          <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="chunk_size">Chunk Size</Label>
                <Input id="chunk_size" type="number" min={100} {...form.register("chunk_size")} />
                {form.formState.errors.chunk_size ? (
                  <p className="text-xs text-destructive">{form.formState.errors.chunk_size.message}</p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="chunk_overlap">Chunk Overlap</Label>
                <Input id="chunk_overlap" type="number" min={0} {...form.register("chunk_overlap")} />
                {form.formState.errors.chunk_overlap ? (
                  <p className="text-xs text-destructive">{form.formState.errors.chunk_overlap.message}</p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="retrieval_top_k">Retrieval Top K</Label>
                <Input
                  id="retrieval_top_k"
                  type="number"
                  min={1}
                  max={100}
                  {...form.register("retrieval_top_k")}
                />
                {form.formState.errors.retrieval_top_k ? (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.retrieval_top_k.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="retrieval_hybrid_enabled">Hybrid Retrieval</Label>
                  <p className="text-xs text-slate-500">
                    Combine keyword search with dense vector similarity ranking.
                  </p>
                </div>
                <Switch
                  id="retrieval_hybrid_enabled"
                  checked={Boolean(hybridEnabled)}
                  onCheckedChange={(checked) => form.setValue("retrieval_hybrid_enabled", checked)}
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="query_rewrite_enabled">Query Rewrite</Label>
                  <p className="text-xs text-slate-500">
                    Use the LLM to rewrite customer queries before vector search.
                  </p>
                </div>
                <Switch
                  id="query_rewrite_enabled"
                  checked={Boolean(queryRewriteEnabled)}
                  onCheckedChange={(checked) => form.setValue("query_rewrite_enabled", checked)}
                />
              </div>
            </div>
          </div>
        </FormSection>

        <FormSection
          title="Agent Behavior & Limits"
          description="Default system prompt template and maximum outgoing response length applied across bots."
        >
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="default_system_prompt" className="flex items-center gap-1.5">
                  <Bot className="size-4 text-indigo-500" />
                  Default Strict System Prompt
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    form.setValue("default_system_prompt", DEFAULT_ENTERPRISE_SYSTEM_PROMPT, {
                      shouldDirty: true,
                    })
                  }
                  className="h-7 text-xs text-indigo-600 hover:text-indigo-800"
                >
                  <RotateCcw className="mr-1.5 size-3" />
                  Restore Default Prompt
                </Button>
              </div>
              <Textarea
                id="default_system_prompt"
                rows={8}
                dir="auto"
                className="font-mono text-xs leading-relaxed"
                {...form.register("default_system_prompt")}
              />
              <p className="text-xs text-slate-500">
                Pre-filled when creating new Telegram or WhatsApp bots to enforce grounded, context-only replies.
              </p>
            </div>

            <div className="space-y-2 max-w-sm">
              <div className="flex items-center justify-between">
                <Label htmlFor="agent_max_message_chars">Maximum Agent Message Length</Label>
                <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                  {displayedMaxChars} chars
                </span>
              </div>
              <Input
                id="agent_max_message_chars"
                type="number"
                min={100}
                max={4096}
                {...form.register("agent_max_message_chars")}
              />
              {form.formState.errors.agent_max_message_chars ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.agent_max_message_chars.message}
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  Allowed range: 100 to 4096 characters per outbound customer reply.
                </p>
              )}
            </div>
          </div>
        </FormSection>

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={mutation.isPending}
            className="bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            {mutation.isPending ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Save className="mr-2 size-4" />
            )}
            Save Settings
          </Button>
        </div>
      </form>
    </div>
  );
}
