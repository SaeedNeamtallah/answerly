"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import type { Project } from "@/lib/types/project";
import type { WhatsAppIntegration } from "@/lib/api/whatsappIntegrations";
import { DEFAULT_AGENT_SYSTEM_PROMPT } from "@/lib/constants/prompts";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const schema = z.object({
  name: z.string().trim().min(1, "Bot name is required"),
  project_id: z.number().min(1, "Please select a knowledge base"),
  phone_number: z
    .string()
    .optional()
    .transform((v) => {
      const trimmed = String(v || "").trim();
      return trimmed ? trimmed : undefined;
    }),
  fallback_message: z
    .string()
    .optional()
    .transform((value) => {
      const trimmed = String(value || "").trim();
      return trimmed ? trimmed : undefined;
    }),
  system_prompt: z
    .string()
    .optional()
    .transform((value) => {
      const trimmed = String(value || "").trim();
      return trimmed ? trimmed : undefined;
    }),
  show_sources_to_customer: z.boolean().default(false),
  human_handoff_enabled: z.boolean().default(true),
});

type BotFormInput = z.input<typeof schema>;
export type BotFormValues = z.output<typeof schema>;

export function WhatsAppBotFormDrawer({
  projects,
  isPending,
  onSubmit,
  initialValues,
  triggerLabel = "Connect WhatsApp Bot",
  trigger,
}: {
  projects: Project[];
  isPending: boolean;
  onSubmit: (values: BotFormValues) => Promise<unknown> | void;
  initialValues?: WhatsAppIntegration | null;
  triggerLabel?: string;
  trigger?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const isEditing = Boolean(initialValues);

  const form = useForm<BotFormInput, unknown, BotFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: initialValues?.name || "",
      project_id: initialValues?.project_id || 0,
      phone_number: initialValues?.phone_number || "",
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
      phone_number: initialValues.phone_number || "",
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
          phone_number: "",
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
          <SheetTitle>{isEditing ? "Edit WhatsApp Bot" : "Connect WhatsApp Bot"}</SheetTitle>
          <SheetDescription>
            {isEditing
              ? "Update your WhatsApp bot configuration and linked knowledge base."
              : "Configure your WhatsApp integration. After creation, open the bot to scan a QR code and link your WhatsApp account."}
          </SheetDescription>
        </SheetHeader>
        <form className="mt-6 flex flex-col gap-4 pb-6" onSubmit={handleFormSubmit}>
          <div className="flex flex-col gap-2">
            <Label htmlFor="wa-bot-name">Bot Name</Label>
            <Input id="wa-bot-name" placeholder="e.g. Support WhatsApp Bot" {...form.register("name")} />
            {form.formState.errors.name ? (
              <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="wa-phone-number">
              {isEditing ? "Linked Phone Number (Read-only)" : "Phone Number (Optional)"}
            </Label>
            <Input
              id="wa-phone-number"
              placeholder={isEditing ? "Not linked yet" : "e.g. +1234567890"}
              disabled={isEditing}
              {...form.register("phone_number")}
            />
            {isEditing ? (
              <p className="text-xs text-muted-foreground">
                Phone number is managed through the WhatsApp QR session and cannot be edited manually.
              </p>
            ) : null}
          </div>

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
              <Label htmlFor="wa-bot-system-prompt">System Prompt &amp; Persona</Label>
              <button
                type="button"
                onClick={() => form.setValue("system_prompt", DEFAULT_AGENT_SYSTEM_PROMPT, { shouldDirty: true })}
                className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
              >
                Restore default prompt
              </button>
            </div>
            <Textarea
              id="wa-bot-system-prompt"
              rows={6}
              placeholder="Define how your WhatsApp bot responds to customers..."
              {...form.register("system_prompt")}
              className="font-mono text-xs leading-relaxed"
            />
            <p className="text-xs text-slate-500">
              Pre-filled with a grounded customer-support prompt. Customize the tone and instructions for your team.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="wa-bot-fallback-message">Fallback Message</Label>
            <Textarea
              id="wa-bot-fallback-message"
              rows={3}
              placeholder="Message sent when the bot cannot find an answer in your documents..."
              {...form.register("fallback_message")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex min-h-24 items-start justify-between gap-3 rounded-lg border bg-background p-3">
              <span className="flex flex-col gap-1">
                <span className="text-sm font-medium">Customer sources</span>
                <span className="text-sm text-muted-foreground">Include document citations in WhatsApp replies.</span>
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
            {isEditing ? "Save changes" : "Connect WhatsApp Bot"}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
