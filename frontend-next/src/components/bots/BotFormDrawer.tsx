"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import type { Project } from "@/lib/types/project";
import type { BotIntegration } from "@/lib/types/bot";
import { DEFAULT_AGENT_SYSTEM_PROMPT } from "@/lib/constants/prompts";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const createBotSchema = (isEditing: boolean) =>
  z
    .object({
      name: z.string().trim().min(1, "Bot name is required"),
      project_id: z.number().min(1, "Please select a knowledge base"),
      bot_token: z.string().optional(),
      fallback_message: z
        .string()
        .optional()
        .transform((value) => {
          const trimmed = String(value || "").trim();
          return trimmed ? trimmed : null;
        }),
      system_prompt: z
        .string()
        .optional()
        .transform((value) => {
          const trimmed = String(value || "").trim();
          return trimmed ? trimmed : null;
        }),
      show_sources_to_customer: z.boolean().default(false),
      human_handoff_enabled: z.boolean().default(true),
    })
    .superRefine((data, ctx) => {
      if (!isEditing) {
        const token = data.bot_token?.trim() || "";
        if (!token) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "BotFather token is required",
            path: ["bot_token"],
          });
        } else if (token.length < 10) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "BotFather token must be at least 10 characters",
            path: ["bot_token"],
          });
        } else if (token.length > 256) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "BotFather token cannot exceed 256 characters",
            path: ["bot_token"],
          });
        }
      }
    });

type BotSchema = ReturnType<typeof createBotSchema>;
type BotFormInput = z.input<BotSchema>;
export type BotFormValues = z.output<BotSchema>;

export function BotFormDrawer({
  projects,
  isPending,
  onSubmit,
  initialValues,
  triggerLabel = "Connect Telegram Bot",
  trigger,
}: {
  projects: Project[];
  isPending: boolean;
  onSubmit: (values: BotFormValues) => Promise<unknown> | void;
  initialValues?: BotIntegration | null;
  triggerLabel?: string;
  trigger?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const isEditing = Boolean(initialValues);
  const schema = useMemo(() => createBotSchema(isEditing), [isEditing]);

  const form = useForm<BotFormInput, unknown, BotFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: initialValues?.name || "",
      project_id: initialValues?.project_id || 0,
      bot_token: "",
      fallback_message: initialValues?.fallback_message || "",
      system_prompt: initialValues?.system_prompt || DEFAULT_AGENT_SYSTEM_PROMPT,
      show_sources_to_customer: initialValues?.show_sources_to_customer || false,
      human_handoff_enabled: initialValues?.human_handoff_enabled ?? true,
    },
  });

  useEffect(() => {
    if (!initialValues) {
      return;
    }

    form.reset({
      name: initialValues.name,
      project_id: initialValues.project_id,
      bot_token: "",
      fallback_message: initialValues.fallback_message || "",
      system_prompt: initialValues.system_prompt || DEFAULT_AGENT_SYSTEM_PROMPT,
      show_sources_to_customer: initialValues.show_sources_to_customer || false,
      human_handoff_enabled: initialValues.human_handoff_enabled ?? true,
    });
  }, [form, initialValues]);

  const projectId = useWatch({ control: form.control, name: "project_id" });
  const showSourcesToCustomer = useWatch({ control: form.control, name: "show_sources_to_customer" });
  const humanHandoffEnabled = useWatch({ control: form.control, name: "human_handoff_enabled" });

  const handleFormSubmit = form.handleSubmit(async (values) => {
    try {
      await onSubmit(values);
      setOpen(false);
      if (!isEditing) {
        form.reset({
          name: "",
          project_id: 0,
          bot_token: "",
          fallback_message: "",
          system_prompt: DEFAULT_AGENT_SYSTEM_PROMPT,
          show_sources_to_customer: false,
          human_handoff_enabled: true,
        });
      }
    } catch {
      // Keep drawer open so user can inspect the error toast and retry.
    }
  });

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {trigger || (
          <Button>
            <Plus data-icon="inline-start" />
            {triggerLabel}
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{isEditing ? "Edit Telegram Bot" : "Connect Telegram Bot"}</SheetTitle>
          <SheetDescription>
            Configure your Telegram integration. Bot tokens are encrypted at rest and never displayed after saving.
          </SheetDescription>
        </SheetHeader>
        <form className="mt-6 flex flex-col gap-4 pb-6" onSubmit={handleFormSubmit}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="bot-name">Bot Name</Label>
            <Input id="bot-name" placeholder="e.g. Support Telegram Bot" {...form.register("name")} />
            {form.formState.errors.name ? (
              <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
            ) : null}
          </div>

          {!isEditing ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="bot-token">BotFather Token</Label>
              <Input id="bot-token" type="password" placeholder="Paste token from @BotFather" {...form.register("bot_token")} />
              {form.formState.errors.bot_token ? (
                <p className="text-xs text-destructive">{form.formState.errors.bot_token.message}</p>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label>Linked Knowledge Base</Label>
            <Select
              value={projectId ? String(projectId) : ""}
              onValueChange={(value) => form.setValue("project_id", Number(value), { shouldValidate: true })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a knowledge base" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={String(project.id)}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {form.formState.errors.project_id ? (
              <p className="text-xs text-destructive">{form.formState.errors.project_id.message}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="bot-system-prompt">System Prompt &amp; Persona</Label>
              <button
                type="button"
                onClick={() => form.setValue("system_prompt", DEFAULT_AGENT_SYSTEM_PROMPT, { shouldDirty: true })}
                className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
              >
                Restore default prompt
              </button>
            </div>
            <Textarea
              id="bot-system-prompt"
              rows={6}
              placeholder="Define how your bot responds to customers..."
              {...form.register("system_prompt")}
              className="font-mono text-xs leading-relaxed"
            />
            <p className="text-xs text-slate-500">
              Pre-filled with a grounded customer-support prompt. Customize the tone and instructions for your team.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="bot-fallback-message">Fallback Message</Label>
            <Textarea
              id="bot-fallback-message"
              rows={3}
              placeholder="Message sent when the bot cannot find an answer in your documents..."
              {...form.register("fallback_message")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex min-h-24 items-start justify-between gap-3 rounded-lg border bg-background p-3">
              <span className="flex flex-col gap-1">
                <span className="text-sm font-medium">Customer sources</span>
                <span className="text-sm text-muted-foreground">Include document citations in Telegram replies.</span>
              </span>
              <Switch
                checked={Boolean(showSourcesToCustomer)}
                onCheckedChange={(checked) => form.setValue("show_sources_to_customer", checked, { shouldDirty: true })}
              />
            </label>
            <label className="flex min-h-24 items-start justify-between gap-3 rounded-lg border bg-background p-3">
              <span className="flex flex-col gap-1">
                <span className="text-sm font-medium">Human handoff</span>
                <span className="text-sm text-muted-foreground">Allow conversations to escalate to agents.</span>
              </span>
              <Switch
                checked={Boolean(humanHandoffEnabled)}
                onCheckedChange={(checked) => form.setValue("human_handoff_enabled", checked, { shouldDirty: true })}
              />
            </label>
          </div>

          <Button type="submit" disabled={isPending}>
            {isPending ? <Loader2 data-icon="inline-start" className="animate-spin" /> : null}
            {isEditing ? "Save changes" : "Connect Telegram Bot"}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
