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
  isPopular?: boolean;
}

export const KNOWN_MODELS: Record<string, ModelMetadata> = {
  // Groq Models
  "groq-gpt-oss-120b": {
    id: "groq-gpt-oss-120b",
    name: "GPT-OSS 120B",
    provider: "Groq",
    badge: "Ultra Fast & Top Quality",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    description: "Flagship 120B parameter model with ultra-fast inference and deep reasoning.",
    isPopular: true,
  },
  "groq-qwen-3.8-27b": {
    id: "groq-qwen-3.8-27b",
    name: "Qwen 3.8 27B",
    provider: "Groq",
    badge: "High Reasoning",
    badgeColor: "bg-teal-50 text-teal-700 border-teal-200",
    description: "Multilingual reasoning champion with state-of-the-art coding and math capability.",
  },
  "groq-allam-2-7b": {
    id: "groq-allam-2-7b",
    name: "ALLaM 2 7B",
    provider: "Groq",
    badge: "Arabic Specialist",
    badgeColor: "bg-green-50 text-green-700 border-green-200",
    description: "Saudi SDAIA state-of-the-art Arabic foundation model with native dialect understanding.",
    isPopular: true,
  },
  "groq-gpt-oss-20b": {
    id: "groq-gpt-oss-20b",
    name: "GPT-OSS 20B",
    provider: "Groq",
    badge: "Lightweight",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    description: "Instant token streaming optimized for real-time document search and chat.",
  },

  // Cohere Models
  "cohere-command-r": {
    id: "cohere-command-r",
    name: "Command R",
    provider: "Cohere",
    badge: "Enterprise RAG",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-200",
    description: "Enterprise-grade RAG model with superior hallucination resistance and citation quality.",
    isPopular: true,
  },
  "cohere-aya-expanse": {
    id: "cohere-aya-expanse",
    name: "C4AI Aya Expanse 32B",
    provider: "Cohere",
    badge: "Multilingual Champion",
    badgeColor: "bg-orange-50 text-orange-700 border-orange-200",
    description: "Pioneering multilingual model excelling in Arabic, French, and 23 languages.",
  },
  "cohere-command-r7b": {
    id: "cohere-command-r7b",
    name: "Command R 7B",
    provider: "Cohere",
    badge: "Fast & Accurate",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-200",
    description: "Compact enterprise reasoning model with low latency and precise document retrieval.",
  },


  // OpenRouter Free Models
  "openrouter-free": {
    id: "openrouter-free",
    name: "OpenRouter Free Router",
    provider: "OpenRouter",
    badge: "Free Auto-Router",
    badgeColor: "bg-slate-100 text-slate-700 border-slate-200",
    description: "Dynamic router automatically selecting the best available free model with zero cost.",
    isPopular: true,
  },
  "openrouter-minimax-m3-1": {
    id: "openrouter-minimax-m3-1",
    name: "MiniMax M3.1 Flash",
    provider: "OpenRouter",
    badge: "Free 1M Context",
    badgeColor: "bg-cyan-50 text-cyan-700 border-cyan-200",
    description: "Massive 1,000,000 token context window free tier model for long-document RAG.",
    isPopular: true,
  },
  "openrouter-nemotron-3-5": {
    id: "openrouter-nemotron-3-5",
    name: "Nemotron 3.5 Lightning",
    provider: "OpenRouter",
    badge: "Free 1M Context",
    badgeColor: "bg-lime-50 text-lime-700 border-lime-200",
    description: "NVIDIA Nemotron 3.5 Lightning high-throughput 1M context model on OpenRouter.",
  },
};

export function getModelInfo(modelId: string): ModelMetadata {
  const normalized = (modelId || "").toLowerCase();
  if (KNOWN_MODELS[normalized]) {
    return KNOWN_MODELS[normalized];
  }
  // Fallback for unknown / custom models
  return {
    id: modelId,
    name: modelId
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" "),
    provider: "Custom LLM",
    badge: "Model",
    badgeColor: "bg-slate-100 text-slate-700 border-slate-200",
    description: `Dynamic provider: ${modelId}`,
  };
}

interface ModelSelectorProps {
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  availableModels?: string[];
  className?: string;
  variant?: "header" | "inline";
}

export function ModelSelector({
  selectedModel,
  onSelectModel,
  availableModels,
  className,
  variant = "header",
}: ModelSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);

  // Filter available models or default to known list
  const modelsList = useMemo(() => {
    if (availableModels && availableModels.length > 0) {
      return availableModels.map((id) => getModelInfo(id));
    }
    return Object.values(KNOWN_MODELS);
  }, [availableModels]);

  const activeModel = useMemo(
    () => getModelInfo(selectedModel || modelsList[0]?.id || "groq-gpt-oss-120b"),
    [selectedModel, modelsList]
  );

  return (
    <div className={cn("relative inline-block text-left", className)}>
      {/* Trigger Button (ChatGPT / Gemini style) */}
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

      {/* Floating Dropdown Menu */}
      {isOpen && (
        <>
          {/* Backdrop click handler */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />

          <div
            className={cn(
              "absolute left-0 mt-2 z-50 w-84 sm:w-96 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ring-1 ring-slate-900/5 animate-in fade-in-0 zoom-in-95 duration-150"
            )}
          >
            {/* Dropdown Header */}
            <div className="px-3 py-2 border-b border-slate-100 mb-1 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Model Selection</p>
                <p className="text-xs text-slate-500 mt-0.5">Choose the model that generates answers</p>
              </div>
              <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                <Zap className="size-3" />
                Live Swappable
              </div>
            </div>

            {/* Models List */}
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
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {model.name}
                        </span>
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

            {/* Dropdown Footer Tip */}
            <div className="mt-2 border-t border-slate-100 pt-2 px-3 pb-1 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <ShieldCheck className="size-3 text-slate-400" />
                Context scoped to Knowledge Base
              </span>
              <span>{modelsList.length} Models Available</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
