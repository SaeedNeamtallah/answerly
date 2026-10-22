"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { BrainCircuit, Database, Network, Rows3, MessageSquare } from "lucide-react";

import { getApiErrorMessage } from "@/lib/api/client";
import { getProviders, updateProviders } from "@/lib/api/config";
import { queryKeys } from "@/lib/api/queryKeys";
import { canAccessAdmin } from "@/lib/auth/permissions";
import { useAuthStore } from "@/store/auth-store";

import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { FormSection } from "@/components/shared/FormSection";
import { LoadingState } from "@/components/shared/LoadingState";
import { MetricCard } from "@/components/shared/MetricCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DEFAULT_ENTERPRISE_SYSTEM_PROMPT, DEFAULT_MAX_AGENT_MESSAGE_CHARS } from "@/lib/constants/prompts";

const schema = z.object({
  llm_provider: z.string().min(1),
  embedding_provider: z.string().min(1),
  vector_db_provider: z.string().optional(),
  retrieval_top_k: z.coerce.number().min(1).max(100),
  agent_max_message_chars: z.coerce.number().min(100).max(4096).optional(),
  default_system_prompt: z.string().optional(),
  gemini_api_key: z.string().optional(),
  cohere_api_key: z.string().optional(),
  openrouter_api_key: z.string().optional(),
  groq_api_key: z.string().optional(),
  cerebras_api_key: z.string().optional(),
});

type FormInput = z.input<typeof schema>;
type FormValues = z.output<typeof schema>;

export default function AiSettingsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.currentUser);
  const query = useQuery({
    queryKey: queryKeys.providers,
    queryFn: getProviders,
  });
  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      llm_provider: "",
      embedding_provider: "",
      vector_db_provider: "",
      retrieval_top_k: 5,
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
    if (!query.data) {
      return;
    }
    form.reset({
      llm_provider: query.data.llm_provider || "",
      embedding_provider: query.data.embedding_provider || "",
      vector_db_provider: query.data.vector_db_provider || "",
      retrieval_top_k: query.data.retrieval_top_k || 5,
      agent_max_message_chars: query.data.agent_max_message_chars || DEFAULT_MAX_AGENT_MESSAGE_CHARS,
      default_system_prompt: query.data.default_system_prompt || DEFAULT_ENTERPRISE_SYSTEM_PROMPT,
      gemini_api_key: query.data.gemini_api_key || "",
      cohere_api_key: query.data.cohere_api_key || "",
      openrouter_api_key: query.data.openrouter_api_key || "",
      groq_api_key: query.data.groq_api_key || "",
      cerebras_api_key: query.data.cerebras_api_key || "",
    });
  }, [form, query.data]);

  const mutation = useMutation({
    mutationFn: updateProviders,
    onSuccess: () => {
      toast.success("Provider settings saved");
      queryClient.invalidateQueries({ queryKey: queryKeys.providers });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const llmProvider = useWatch({ control: form.control, name: "llm_provider" });
  const embeddingProvider = useWatch({ control: form.control, name: "embedding_provider" });
  const vectorDbProvider = useWatch({ control: form.control, name: "vector_db_provider" });

  if (!canAccessAdmin(user)) {
    return (
      <EmptyState
        title="Admin-only settings"
        description="Global provider settings are protected for platform owners until the backend becomes tenant-scoped."
      />
    );
  }

  if (query.isLoading) {
    return <LoadingState label="Loading AI settings..." />;
  }

  if (query.isError) {
    return <ErrorState description="Failed to load provider configuration." />;
  }

  const available = query.data?.available || {};

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Admin-only" title="AI Settings" description="Uses the authenticated `/config/providers` runtime config endpoints." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <MetricCard title="LLM Provider" value={query.data?.llm_provider || "Unset"} icon={<BrainCircuit className="size-4" />} tone="info" />
        <MetricCard title="Embedding" value={query.data?.embedding_provider || "Unset"} icon={<Network className="size-4" />} tone="default" />
        <MetricCard title="Vector DB" value={query.data?.vector_db_provider || "Unset"} icon={<Database className="size-4" />} tone="success" />
        <MetricCard title="Retrieval Top K" value={query.data?.retrieval_top_k || 0} icon={<Rows3 className="size-4" />} tone="warning" />
        <MetricCard title="Max Agent Chars" value={`${query.data?.agent_max_message_chars || 700} chars`} icon={<MessageSquare className="size-4" />} tone="default" />
      </div>

      <form
        className="space-y-6"
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
      >
        <FormSection title="Provider selections">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">LLM provider</label>
              <Select value={llmProvider} onValueChange={(value) => form.setValue("llm_provider", value)}>
                <SelectTrigger><SelectValue placeholder="Choose provider" /></SelectTrigger>
                <SelectContent>
                  {(available.llm || []).map((item) => (
                    <SelectItem key={item} value={item}>{item}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Embedding provider</label>
              <Select value={embeddingProvider} onValueChange={(value) => form.setValue("embedding_provider", value)}>
                <SelectTrigger><SelectValue placeholder="Choose provider" /></SelectTrigger>
                <SelectContent>
                  {(available.embedding || []).map((item) => (
                    <SelectItem key={item} value={item}>{item}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Vector DB provider</label>
              <Select value={vectorDbProvider || ""} onValueChange={(value) => form.setValue("vector_db_provider", value)}>
                <SelectTrigger><SelectValue placeholder="Choose provider" /></SelectTrigger>
                <SelectContent>
                  {(available.vector_db || []).map((item) => (
                    <SelectItem key={item} value={item}>{item}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Retrieval top K</label>
              <Input type="number" {...form.register("retrieval_top_k")} />
              <p className="text-xs text-muted-foreground">This value is submitted to `/config/providers` with the selected providers.</p>
            </div>
          </div>
        </FormSection>


        <FormSection
          title="Enterprise Agent Instructions & Message Limits"
          description="البرومبت المؤسسي الصارم المطبق افتراضياً على كافة البوتات والحد الأقصى المسموح به لطول رسائل الأجنت للعملاء."
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">البرومبت المؤسسي الصارم الافتراضي (Strict Enterprise System Prompt)</label>
                <button
                  type="button"
                  onClick={() => form.setValue("default_system_prompt", DEFAULT_ENTERPRISE_SYSTEM_PROMPT, { shouldDirty: true })}
                  className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                >
                  استعادة البرومبت الافتراضي
                </button>
              </div>
              <Textarea
                rows={7}
                {...form.register("default_system_prompt")}
                className="font-mono text-xs leading-relaxed"
              />
              <p className="text-xs text-muted-foreground">
                هذا البرومبت يُحقن افتراضياً في جميع بوتات الواتساب والتيليجرام لمنع الهلوسة وإلزام الأجنت بالسياق المتاح فقط.
              </p>
            </div>

            <div className="space-y-2 max-w-sm">
              <label className="text-sm font-medium">الحد الأقصى لطول الرسالة (أقصى عدد حروف للأجنت)</label>
              <div className="flex items-center gap-2">
                <Input type="number" min={100} max={4096} {...form.register("agent_max_message_chars")} />
                <span className="text-sm text-slate-500 whitespace-nowrap">حرف</span>
              </div>
              <p className="text-xs text-muted-foreground">مضبوط افتراضياً على 700 حرف كحد أقصى لضمان ردود سريعة وموجزة لخدمة العملاء.</p>
            </div>
          </div>
        </FormSection>

        <FormSection title="API Credentials" description="Enter the API keys for the providers. Masked keys are shown as ••••••••. Enter new keys to update, or leave them as is to keep existing keys.">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Gemini API Key</label>
              <Input type="password" {...form.register("gemini_api_key")} placeholder="Enter Gemini API key" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Cohere API Key</label>
              <Input type="password" {...form.register("cohere_api_key")} placeholder="Enter Cohere API key" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">OpenRouter API Key</label>
              <Input type="password" {...form.register("openrouter_api_key")} placeholder="Enter OpenRouter API key" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Groq API Key</label>
              <Input type="password" {...form.register("groq_api_key")} placeholder="Enter Groq API key" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Cerebras API Key</label>
              <Input type="password" {...form.register("cerebras_api_key")} placeholder="Enter Cerebras API key" />
            </div>
          </div>
        </FormSection>


        <div className="flex justify-end">
          <Button type="submit" disabled={mutation.isPending}>Save settings</Button>
        </div>
      </form>
    </div>
  );
}
