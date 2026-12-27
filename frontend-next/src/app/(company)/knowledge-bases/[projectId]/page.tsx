"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  ArrowLeft,
  Boxes,
  Database,
  FileText,
  Loader2,
  MessageCircle,
  RefreshCw,
  UploadCloud,
} from "lucide-react";

import { listBotIntegrations } from "@/lib/api/botIntegrations";
import { getApiErrorMessage } from "@/lib/api/client";
import {
  deleteDocument,
  getTask,
  listDocuments,
  processAndIndexDocument,
  processDocument,
  uploadDocument,
} from "@/lib/api/documents";
import {
  deleteProject,
  getProject,
  getProjectStats,
  reindexProject,
  updateProject,
} from "@/lib/api/projects";
import { queryKeys } from "@/lib/api/queryKeys";
import { listWhatsAppIntegrations } from "@/lib/api/whatsappIntegrations";
import type { DocumentAsset, TaskStatusResponse } from "@/lib/types/document";

import { PageHeader } from "@/components/layout/PageHeader";
import { DocumentsTable } from "@/components/knowledge-bases/DocumentsTable";
import { LinkedBotsPanel } from "@/components/knowledge-bases/LinkedBotsPanel";
import { UploadDocumentCard } from "@/components/knowledge-bases/UploadDocumentCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DangerZone } from "@/components/shared/DangerZone";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { MetricCard } from "@/components/shared/MetricCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { formatBytes, formatNumber } from "@/lib/utils/formatters";

const editProjectSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(255),
  description: z.string().max(4000).optional(),
});

type EditProjectValues = z.infer<typeof editProjectSchema>;

export default function KnowledgeBaseDetailPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const router = useRouter();
  const queryClient = useQueryClient();

  const projectQuery = useQuery({
    queryKey: queryKeys.projects.detail(projectId),
    queryFn: () => getProject(projectId),
  });
  const statsQuery = useQuery({
    queryKey: queryKeys.projects.stats(projectId),
    queryFn: () => getProjectStats(projectId),
  });
  const documentsQuery = useQuery({
    queryKey: queryKeys.projects.documents(projectId),
    queryFn: () => listDocuments(projectId),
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

  const editForm = useForm<EditProjectValues>({
    resolver: zodResolver(editProjectSchema),
    defaultValues: {
      name: "",
      description: "",
    },
  });

  useEffect(() => {
    if (!projectQuery.data) return;
    editForm.reset({
      name: projectQuery.data.name || "",
      description: projectQuery.data.description || "",
    });
  }, [editForm, projectQuery.data]);

  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadDocument(projectId, file),
    onSuccess: () => {
      toast.success("Document uploaded and queued for processing");
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.documents(projectId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.stats(projectId) });
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to upload document"));
    },
  });

  const [taskState, setTaskState] = useState<TaskStatusResponse | null>(null);

  const actionMutation = useMutation({
    mutationFn: async ({
      type,
      document,
    }: {
      type: "process" | "processAndIndex" | "delete";
      document: DocumentAsset;
    }) => {
      if (type === "process") {
        return processDocument(document.id);
      }
      if (type === "processAndIndex") {
        return processAndIndexDocument(document.id);
      }
      await deleteDocument(document.id);
      return null;
    },
    onSuccess: async (result, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.documents(projectId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.stats(projectId) });
      if (variables.type === "delete") {
        toast.success("Document deleted");
        return;
      }
      const taskId = result?.workflow_task_id ?? result?.task_id;
      if (taskId) {
        try {
          const task = await getTask(taskId);
          setTaskState(task);
        } catch {
          setTaskState({ task_id: taskId, status: result?.status || "queued" });
        }
        toast.success(
          variables.type === "processAndIndex"
            ? "Document processing & indexing queued"
            : "Document processing queued"
        );
      } else {
        toast.success("Document action queued");
      }
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Document action failed"));
    },
  });

  const reindexMutation = useMutation({
    mutationFn: () => reindexProject(projectId),
    onSuccess: async (result) => {
      try {
        const task = await getTask(result.task_id);
        setTaskState(task);
      } catch {
        setTaskState({ task_id: result.task_id, status: result.status || "queued" });
      }
      toast.success("Knowledge base reindex queued");
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to reindex knowledge base"));
    },
  });

  const updateProjectMutation = useMutation({
    mutationFn: (values: EditProjectValues) =>
      updateProject(projectId, {
        name: values.name,
        description: values.description?.trim() ? values.description.trim() : "",
      }),
    onSuccess: () => {
      toast.success("Knowledge base updated");
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to update knowledge base"));
    },
  });

  const deleteProjectMutation = useMutation({
    mutationFn: () => deleteProject(projectId),
    onSuccess: () => {
      toast.success("Knowledge base deleted");
      queryClient.invalidateQueries({ queryKey: queryKeys.projects.all });
      router.push("/knowledge-bases");
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to delete knowledge base"));
    },
  });

  if (projectQuery.isLoading || statsQuery.isLoading || documentsQuery.isLoading || botsQuery.isLoading) {
    return <LoadingState label="Loading knowledge base..." />;
  }

  if (projectQuery.isError || statsQuery.isError || documentsQuery.isError || botsQuery.isError) {
    return <ErrorState description="Failed to load knowledge base details." />;
  }

  const project = projectQuery.data!;
  const linkedBots = (botsQuery.data || []).filter((bot) => bot.project_id === Number(projectId));
  const linkedWhatsAppBots = (whatsappBotsQuery.data || []).filter((bot) => bot.project_id === Number(projectId));
  const stats = statsQuery.data?.stats || {};
  const numberStat = (key: string) => Number(stats[key] || 0);

  return (
    <div className="space-y-6 pb-10">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" asChild>
          <Link href="/knowledge-bases">
            <ArrowLeft className="size-4 mr-1.5" />
            All Knowledge Bases
          </Link>
        </Button>
      </div>

      <PageHeader
        eyebrow="Knowledge base"
        title={project.name}
        description={project.description || "No description provided."}
        actions={
          <div className="flex items-center gap-3">
            {taskState?.status ? <StatusBadge status={taskState.status} /> : null}
            <Button asChild>
              <Link href={`/smart-chat?projectId=${projectId}`}>
                <MessageCircle className="size-4 mr-2" />
                Test in Smart Chat
              </Link>
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="linked-bots">Linked Bots</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard title="Documents" value={formatNumber(numberStat("asset_count"))} icon={<FileText className="size-4" />} tone="info" />
            <MetricCard title="Chunks" value={formatNumber(numberStat("chunk_count"))} icon={<Boxes className="size-4" />} tone="default" />
            <MetricCard title="Total Size" value={formatBytes(numberStat("total_size"))} icon={<Database className="size-4" />} tone="success" />
            <MetricCard title="Failed Assets" value={formatNumber(numberStat("failed_assets"))} icon={<UploadCloud className="size-4" />} tone={numberStat("failed_assets") > 0 ? "danger" : "success"} />
          </div>
          <Card className="border-border/80 bg-card shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Processing State</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-3">
              {[
                ["completed_assets", "Completed"],
                ["processing_assets", "Processing"],
                ["failed_assets", "Failed"],
              ].map(([key, label]) => (
                <div key={key} className="rounded-lg border bg-background p-3">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-1 text-2xl font-semibold">{formatNumber(numberStat(key))}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents" className="space-y-4">
          <UploadDocumentCard isUploading={uploadMutation.isPending} onSelect={(file) => uploadMutation.mutate(file)} />
          <DocumentsTable
            documents={documentsQuery.data || []}
            renderActions={(document) => (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={actionMutation.isPending}
                  onClick={() => actionMutation.mutate({ type: "process", document })}
                >
                  Process
                </Button>
                <Button
                  size="sm"
                  disabled={actionMutation.isPending}
                  onClick={() => actionMutation.mutate({ type: "processAndIndex", document })}
                >
                  Process + Index
                </Button>
                <ConfirmDialog
                  trigger={
                    <Button size="sm" variant="destructive" disabled={actionMutation.isPending}>
                      Delete
                    </Button>
                  }
                  title="Delete document"
                  description="This permanently removes the uploaded document and its indexed chunks."
                  variant="destructive"
                  onConfirm={() => actionMutation.mutate({ type: "delete", document })}
                />
              </div>
            )}
          />
        </TabsContent>

        <TabsContent value="linked-bots">
          <LinkedBotsPanel bots={linkedBots} whatsappBots={linkedWhatsAppBots} />
        </TabsContent>

        <TabsContent value="settings" className="space-y-6">
          <Card className="border-border/80 bg-card shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">General Details</CardTitle>
              <CardDescription>Update the name and description of this knowledge base.</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-4 max-w-xl"
                onSubmit={editForm.handleSubmit((values) => updateProjectMutation.mutate(values))}
              >
                <div className="space-y-2">
                  <Label htmlFor="kb-name">Name</Label>
                  <Input id="kb-name" {...editForm.register("name")} />
                  {editForm.formState.errors.name ? (
                    <p className="text-xs text-destructive">{editForm.formState.errors.name.message}</p>
                  ) : null}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="kb-description">Description</Label>
                  <Textarea id="kb-description" rows={4} {...editForm.register("description")} />
                </div>
                <Button type="submit" disabled={updateProjectMutation.isPending}>
                  {updateProjectMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : null}
                  Save changes
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-border/80 bg-card shadow-sm">
            <CardHeader>
              <CardTitle className="text-base">Search Index</CardTitle>
              <CardDescription>
                Rebuild search embeddings for all processed documents in this knowledge base.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button disabled={reindexMutation.isPending} onClick={() => reindexMutation.mutate()}>
                {reindexMutation.isPending ? (
                  <Loader2 className="size-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="size-4 mr-2" />
                )}
                Reindex knowledge base
              </Button>
            </CardContent>
          </Card>

          <DangerZone
            title="Danger zone"
            description="Deleting this knowledge base permanently removes all uploaded documents, chunks, and search vectors."
          >
            <ConfirmDialog
              trigger={
                <Button variant="destructive" disabled={deleteProjectMutation.isPending}>
                  Delete knowledge base
                </Button>
              }
              title="Delete knowledge base"
              description={`Are you sure you want to permanently delete "${project.name}" and all of its documents?`}
              variant="destructive"
              onConfirm={() => deleteProjectMutation.mutate()}
            />
          </DangerZone>
        </TabsContent>
      </Tabs>
    </div>
  );
}
