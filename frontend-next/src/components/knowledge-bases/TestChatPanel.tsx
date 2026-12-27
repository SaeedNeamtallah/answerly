"use client";

import { FormEvent, useState } from "react";
import { Loader2, Send, Bot, User, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";

import type { QueryResponse } from "@/lib/types/query";

export function TestChatPanel({
  onSubmit,
  isPending,
  result,
  displayedQuestion,
  activeModelName,
}: {
  onSubmit: (question: string) => void;
  isPending: boolean;
  result?: QueryResponse | null;
  displayedQuestion?: string | null;
  activeModelName?: string;
}) {
  const [question, setQuestion] = useState("");
  const [lastSubmittedQuestion, setLastSubmittedQuestion] = useState("");

  const submitCurrentQuestion = () => {
    const trimmed = question.trim();
    if (!trimmed || isPending) {
      return;
    }
    setLastSubmittedQuestion(trimmed);
    setQuestion("");
    onSubmit(trimmed);
  };

  const bubbleQuestion = displayedQuestion ?? lastSubmittedQuestion;

  return (
    <div className="flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden h-[600px]">
      <div className="border-b border-slate-200 bg-slate-50/50 px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h3 className="font-semibold text-slate-900 flex items-center gap-2">
            <Bot className="size-4 text-indigo-500" />
            Test Query
          </h3>
          {activeModelName && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-100">
              <Sparkles className="size-3 text-indigo-500" />
              {activeModelName}
            </span>
          )}
        </div>
        {isPending && (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium ring-1 ring-inset bg-indigo-50 text-indigo-700 ring-indigo-200">
            <Loader2 className="size-3 animate-spin" /> Thinking...
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/30 custom-scrollbar">
        {result ? (
          <>
            {bubbleQuestion ? (
              <div className="flex gap-4 max-w-[85%] ml-auto flex-row-reverse">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-500 shadow-sm">
                  <User className="size-4" />
                </div>
                <div className="rounded-2xl rounded-tr-none bg-slate-200 px-5 py-3.5 text-sm text-slate-800 shadow-sm">
                  <p className="whitespace-pre-wrap" dir="auto">{bubbleQuestion}</p>
                </div>
              </div>
            ) : null}

            <div className="flex gap-4 max-w-[85%]">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm">
                <Bot className="size-4" />
              </div>
              <div className="space-y-3 min-w-0">
                <div className="rounded-2xl rounded-tl-none border border-slate-200 bg-white px-5 py-3.5 text-sm text-slate-700 shadow-sm leading-relaxed" dir="auto">
                  <div className="prose prose-sm max-w-none prose-slate prose-headings:font-semibold prose-headings:text-slate-900 prose-p:leading-relaxed prose-pre:bg-slate-900 prose-pre:text-white prose-code:bg-slate-100 prose-code:text-slate-800 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none">
                    <ReactMarkdown>{result.answer}</ReactMarkdown>
                  </div>
                </div>

                {result.sources && result.sources.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <span className="flex items-center gap-1 text-xs font-medium text-slate-500 mr-1">
                      <Sparkles className="size-3" /> Sources:
                    </span>
                    {result.sources.map((source, index) => (
                      <span
                        key={`${source.document_name}-${index}`}
                        className="inline-flex items-center px-2 py-1 rounded-md text-[10px] font-medium bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/50 max-w-[200px] truncate"
                      >
                        {source.document_name}
                      </span>
                    ))}
                  </div>
                )}

                {result.model_used && (
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono text-[10px]">
                      Model: {result.model_used}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-3">
            <div className="flex size-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-500">
              <Sparkles className="size-6" />
            </div>
            <div>
              <p className="font-medium text-slate-900">Start testing your knowledge base</p>
              <p className="text-sm text-slate-500 mt-1 max-w-xs mx-auto">
                Ask a question in English or Arabic to inspect grounded answers and sources.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-slate-200 bg-white">
        <form
          className="relative"
          onSubmit={(event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            submitCurrentQuestion();
          }}
        >
          <textarea
            rows={3}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Ask a question..."
            dir="auto"
            className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all custom-scrollbar pr-28"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submitCurrentQuestion();
              }
            }}
          />
          <button
            type="submit"
            disabled={isPending || !question.trim()}
            className="absolute bottom-3 right-3 flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
