"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, Cpu, Sparkles, Zap, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export interface ModelMetadata {
  id: string;
  name: string;
  provider: string;
  badge: string;
  badgeColor: string;
  description: string;
}

export const KNOWN_MODELS: Record<string, ModelMetadata> = {
  // Google Gemini Models
  "gemini-3.8-flash": {
    id: "gemini-3.8-flash",
    name: "Gemini 3.8 Flash",
    provider: "Google Gemini",
    badge: "Fast & Balanced",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
    description: "Latest Gemini Flash model optimized for low-latency grounded RAG.",
  },
  "gemini-3.7-flash": {
    id: "gemini-3.7-flash",
    name: "Gemini 3.7 Flash",
    provider: "Google Gemini",
    badge: "Balanced",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
    description: "Reliable multimodal Gemini Flash model for accurate document synthesis.",
  },
  "gemini-3.6-flash": {
    id: "gemini-3.6-flash",
    name: "Gemini 3.6 Flash",
    provider: "Google Gemini",
    badge: "Balanced",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
    description: "Fast Gemini Flash model for multilingual customer support.",
  },
  "gemini-3.5-flash": {
    id: "gemini-3.5-flash",
    name: "Gemini 3.5 Flash",
    provider: "Google Gemini",
    badge: "Fast",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
    description: "Efficient Gemini Flash model for high-volume queries.",
  },
  "gemini-2.5-flash": {
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    provider: "Google Gemini",
    badge: "Production",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
    description: "Production Gemini 2.5 Flash model with strong Arabic and English comprehension.",
  },
  "gemini-2.5-lite-flash": {
    id: "gemini-2.5-lite-flash",
    name: "Gemini 2.5 Flash-Lite",
    provider: "Google Gemini",
    badge: "Lightweight",
    badgeColor: "bg-sky-50 text-sky-700 border-sky-200",
    description: "Ultra-lightweight Gemini model tuned for cost-effective responses.",
  },

  // Groq Models
  "groq-gpt-oss-120b": {
    id: "groq-gpt-oss-120b",
    name: "GPT-OSS 120B",
    provider: "Groq",
    badge: "Ultra Fast",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    description: "Flagship 120B parameter model with ultra-fast inference and strong reasoning.",
  },
  "groq-qwen-3.8-27b": {
    id: "groq-qwen-3.8-27b",
    name: "Qwen 3.8 27B",
    provider: "Groq",
    badge: "High Reasoning",
    badgeColor: "bg-teal-50 text-teal-700 border-teal-200",
    description: "Multilingual reasoning model with strong structured synthesis.",
  },
  "groq-allam-2-7b": {
    id: "groq-allam-2-7b",
    name: "ALLaM 2 7B",
    provider: "Groq",
    badge: "Arabic Specialist",
    badgeColor: "bg-green-50 text-green-700 border-green-200",
    description: "Arabic-focused foundation model with strong native dialect comprehension.",
  },
  "groq-gpt-oss-20b": {
    id: "groq-gpt-oss-20b",
    name: "GPT-OSS 20B",
    provider: "Groq",
    badge: "Lightweight",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    description: "Fast compact model optimized for real-time chat responses.",
  },

  // Cohere Models
  "cohere-command-r": {
    id: "cohere-command-r",
    name: "Command R",
    provider: "Cohere",
    badge: "Enterprise RAG",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-200",
    description: "Enterprise RAG model designed for grounded citations and hallucination resistance.",
  },
  "cohere-aya-expanse": {
    id: "cohere-aya-expanse",
    name: "C4AI Aya Expanse 32B",
    provider: "Cohere",
    badge: "Multilingual",
    badgeColor: "bg-orange-50 text-orange-700 border-orange-200",
    description: "Multilingual model excelling in Arabic, English, and 20+ additional languages.",
  },
  "cohere-command-r7b": {
    id: "cohere-command-r7b",
    name: "Command R 7B",
    provider: "Cohere",
    badge: "Fast & Accurate",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-200",
    description: "Compact reasoning model with low latency and precise retrieval grounding.",
  },

  // OpenRouter Models
  "openrouter-free": {
    id: "openrouter-free",
    name: "OpenRouter Free Router",
    provider: "OpenRouter",
    badge: "Auto-Router",
    badgeColor: "bg-slate-100 text-slate-700 border-slate-200",
    description: "Dynamic OpenRouter endpoint selecting an available free-tier model.",
  },
  "openrouter-gemma-4-26b-a4b": {
    id: "openrouter-gemma-4-26b-a4b",
    name: "Gemma 4 26B",
    provider: "OpenRouter",
    badge: "262K Context",
    badgeColor: "bg-cyan-50 text-cyan-700 border-cyan-200",
    description: "Long-context Gemma model hosted via OpenRouter.",
  },
  "openrouter-minimax-m3-1": {
    id: "openrouter-minimax-m3-1",
    name: "MiniMax M3.1 Flash",
    provider: "OpenRouter",
    badge: "1M Context",
    badgeColor: "bg-cyan-50 text-cyan-700 border-cyan-200",
    description: "Long-context model suited for dense document retrieval.",
  },
  "openrouter-nemotron-3-5": {
    id: "openrouter-nemotron-3-5",
    name: "Nemotron 3.5 Lightning",
    provider: "OpenRouter",
    badge: "1M Context",
    badgeColor: "bg-lime-50 text-lime-700 border-lime-200",
    description: "High-throughput long-context model via OpenRouter.",
  },
  "openrouter-gemini-2.0-flash": {
    id: "openrouter-gemini-2.0-flash",
    name: "Gemini 2.0 Flash (OpenRouter)",
    provider: "OpenRouter",
    badge: "Fast",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200",
    description: "Gemini 2.0 Flash served through OpenRouter.",
  },

  // Cerebras Models
  "cerebras-gpt-oss-120b": {
    id: "cerebras-gpt-oss-120b",
    name: "GPT-OSS 120B",
    provider: "Cerebras",
    badge: "Wafer-Scale Fast",
    badgeColor: "bg-violet-50 text-violet-700 border-violet-200",
    description: "120B model accelerated on Cerebras high-throughput inference hardware.",
  },
  "cerebras-qwen-3.8-27b": {
    id: "cerebras-qwen-3.8-27b",
    name: "Qwen 3.8 27B",
    provider: "Cerebras",
    badge: "Fast Reasoning",
    badgeColor: "bg-violet-50 text-violet-700 border-violet-200",
    description: "Multilingual Qwen model running on Cerebras inference.",
  },
  "cerebras-llama-3.1-8b": {
    id: "cerebras-llama-3.1-8b",
    name: "Llama 3.1 8B",
    provider: "Cerebras",
    badge: "Ultra Low Latency",
    badgeColor: "bg-purple-50 text-purple-700 border-purple-200",
    description: "Lightweight Llama 3.1 8B model with instant token generation.",
  },
};

function inferProviderFromId(modelId: string): { provider: string; badgeColor: string } {
  const lower = modelId.toLowerCase();
  if (lower.startsWith("gemini")) return { provider: "Google Gemini", badgeColor: "bg-blue-50 text-blue-700 border-blue-200" };
  if (lower.startsWith("groq")) return { provider: "Groq", badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  if (lower.startsWith("cohere")) return { provider: "Cohere", badgeColor: "bg-amber-50 text-amber-700 border-amber-200" };
  if (lower.startsWith("openrouter")) return { provider: "OpenRouter", badgeColor: "bg-cyan-50 text-cyan-700 border-cyan-200" };
  if (lower.startsWith("cerebras")) return { provider: "Cerebras", badgeColor: "bg-violet-50 text-violet-700 border-violet-200" };
  return { provider: "Configured LLM", badgeColor: "bg-slate-100 text-slate-700 border-slate-200" };
}

export function getModelInfo(modelId: string): ModelMetadata {
  const normalized = (modelId || "").trim().toLowerCase();
  if (!normalized) {
    return {
      id: "",
      name: "Default Model",
      provider: "Server Default",
      badge: "Default",
      badgeColor: "bg-slate-100 text-slate-700 border-slate-200",
      description: "Uses the platform's currently configured default LLM provider.",
    };
  }
  if (KNOWN_MODELS[normalized]) {
    return KNOWN_MODELS[normalized];
  }
  const inferred = inferProviderFromId(normalized);
  return {
    id: modelId,
    name: modelId
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" "),
    provider: inferred.provider,
    badge: "Available",
    badgeColor: inferred.badgeColor,
    description: `Configured backend provider: ${modelId}`,
  };
}

interface ModelSelectorProps {
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  availableModels: string[];
  className?: string;
}

export function ModelSelector({
  selectedModel,
  onSelectModel,
  availableModels,
  className,
}: ModelSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);

  const modelsList = useMemo(
    () => availableModels.map((id) => getModelInfo(id)),
    [availableModels]
  );

  const activeModel = useMemo(
    () => getModelInfo(selectedModel || modelsList[0]?.id || ""),
    [selectedModel, modelsList]
  );

  if (modelsList.length === 0) {
    return (
      <div className={cn("inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500", className)}>
        <Sparkles className="size-3.5 text-slate-400" />
        <span>{selectedModel ? activeModel.name : "Server default model"}</span>
      </div>
    );
  }

  return (
    <div className={cn("relative inline-block text-left", className)}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          "group inline-flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-xs transition-all",
          "hover:border-indigo-300 hover:bg-slate-50/80 hover:shadow-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20",
          isOpen && "border-indigo-500 ring-2 ring-indigo-500/20 bg-slate-50/50"
        )}
      >
        <div className="flex size-6 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 transition-colors group-hover:bg-indigo-100">
          <Sparkles className="size-3.5" />
        </div>
        <div className="flex flex-col text-left">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-900 tracking-tight">{activeModel.name}</span>
            <span
              className={cn(
                "inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium rounded-md border",
                activeModel.badgeColor
              )}
            >
              {activeModel.provider}
            </span>
          </div>
        </div>
        <ChevronDown
          className={cn(
            "size-4 text-slate-400 transition-transform duration-200 group-hover:text-slate-600 ml-1",
            isOpen && "rotate-180 text-indigo-600"
          )}
        />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />

          <div className="absolute left-0 mt-2 z-50 w-84 sm:w-96 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ring-1 ring-slate-900/5 animate-in fade-in-0 zoom-in-95 duration-150">
            <div className="px-3 py-2 border-b border-slate-100 mb-1 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Model Selection</p>
                <p className="text-xs text-slate-500 mt-0.5">Choose a backend-enabled model for this test</p>
              </div>
              <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                <Zap className="size-3" />
                Live
              </div>
            </div>

            <div className="max-h-[380px] overflow-y-auto space-y-1 p-1 custom-scrollbar">
              {modelsList.map((model) => {
                const isSelected = model.id === activeModel.id;

                return (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => {
                      onSelectModel(model.id);
                      setIsOpen(false);
                    }}
                    className={cn(
                      "w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3",
                      isSelected
                        ? "bg-indigo-50/60 border-indigo-200 text-slate-900 shadow-2xs"
                        : "border-transparent hover:bg-slate-50 hover:border-slate-100 text-slate-700"
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border",
                        isSelected
                          ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                          : "bg-white text-slate-500 border-slate-200"
                      )}
                    >
                      <Cpu className="size-3.5" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 truncate">{model.name}</span>
                        <span
                          className={cn(
                            "inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium rounded-md border",
                            model.badgeColor
                          )}
                        >
                          {model.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                        {model.description}
                      </p>
                    </div>

                    {isSelected && (
                      <div className="shrink-0 text-indigo-600 mt-1">
                        <Check className="size-4 stroke-[2.5]" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-2 border-t border-slate-100 pt-2 px-3 pb-1 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <ShieldCheck className="size-3 text-slate-400" />
                Context scoped to selected Knowledge Base
              </span>
              <span>{modelsList.length} Models Available</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
