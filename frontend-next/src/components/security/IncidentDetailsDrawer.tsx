"use client";

import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  Activity,
  Ban,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldAlert,
  UserX,
  X,
} from "lucide-react";

import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerClose,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { incidentsApi } from "@/lib/api/incidents";
import { getApiErrorMessage } from "@/lib/api/client";
import { Skeleton } from "@/components/ui/skeleton";

type IncidentAction =
  | { type: "assign" }
  | { type: "updateNotes"; meta: string }
  | { type: "status"; meta: "INVESTIGATING" | "RESOLVED" | "CLOSED" }
  | { type: "falsePositive"; meta: boolean }
  | { type: "suspend"; reason: string; suspensionMinutes: number }
  | { type: "block"; reason: string }
  | { type: "reactivate"; reason: string };

export function IncidentDetailsDrawer({
  incidentId,
  onClose,
  onUpdated,
}: {
  incidentId: number;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [notes, setNotes] = useState("");
  const [actionReason, setActionReason] = useState("");
  const [suspensionMinutes, setSuspensionMinutes] = useState("60");

  const { data: details, isLoading, isError, refetch } = useQuery({
    queryKey: ["incident-details", incidentId],
    queryFn: () => incidentsApi.getIncidentDetails(incidentId),
  });

  const actionMutation = useMutation({
    mutationFn: (action: IncidentAction) => {
      switch (action.type) {
        case "assign":
          return incidentsApi.assignIncident(incidentId);
        case "updateNotes":
          return incidentsApi.updateNotes(incidentId, action.meta);
        case "status":
          return incidentsApi.updateStatus(incidentId, action.meta);
        case "falsePositive":
          return incidentsApi.markFalsePositive(incidentId, action.meta);
        case "suspend":
          return incidentsApi.takeAction(incidentId, "suspend_user", {
            reason: action.reason,
            suspension_minutes: action.suspensionMinutes,
          });
        case "block":
          return incidentsApi.takeAction(incidentId, "block_user", {
            reason: action.reason,
          });
        case "reactivate":
          return incidentsApi.takeAction(incidentId, "reactivate_user", {
            reason: action.reason,
          });
      }
    },
    onSuccess: () => {
      toast.success("Action applied successfully.");
      refetch();
      onUpdated();
      setNotes("");
      setActionReason("");
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "Failed to apply action.")),
  });

  const parsedSuspensionMinutes = Number.parseInt(suspensionMinutes.trim(), 10);
  const isSuspensionMinutesValid =
    Number.isFinite(parsedSuspensionMinutes) && parsedSuspensionMinutes > 0 && parsedSuspensionMinutes <= 10080;
  const trimmedReason = actionReason.trim();
  const isReasonInvalid = trimmedReason.length < 3;

  return (
    <Drawer open={!!incidentId} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent className="max-w-4xl mx-auto h-[85vh] mt-24">
        <DrawerHeader className="border-b">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <DrawerTitle className="text-xl">Incident #{incidentId}</DrawerTitle>
              {details && (
                <Badge
                  variant={
                    details.status === "CLOSED" || details.status === "RESOLVED"
                      ? "secondary"
                      : "default"
                  }
                >
                  {details.status}
                </Badge>
              )}
              {details?.is_false_positive ? (
                <Badge variant="outline" className="text-xs">
                  False Positive
                </Badge>
              ) : null}
            </div>
            <DrawerClose asChild>
              <Button variant="ghost" size="icon" aria-label="Close drawer">
                <X className="size-4" />
              </Button>
            </DrawerClose>
          </div>
          <DrawerDescription>
            {details ? `${details.type} · Severity: ${details.severity}` : "Loading incident metadata..."}
          </DrawerDescription>
        </DrawerHeader>

        <div className="p-4 md:p-6 overflow-y-auto flex-1">
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : isError || !details ? (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
              Failed to load incident details.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2 space-y-6">
                {details.description ? (
                  <div>
                    <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-2">
                      Description
                    </h3>
                    <div className="rounded-md border bg-slate-50/70 p-4 text-sm text-slate-700 whitespace-pre-wrap">
                      {details.description}
                    </div>
                  </div>
                ) : null}

                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
                    Investigation Notes
                  </h3>
                  {details.notes ? (
                    <div className="bg-slate-50 dark:bg-slate-900 rounded-md p-4 text-sm text-slate-700 dark:text-slate-300 border whitespace-pre-wrap">
                      {details.notes}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400 italic">No notes added yet.</p>
                  )}

                  <div className="mt-4 flex gap-2">
                    <Textarea
                      placeholder="Add new investigation notes..."
                      className="min-h-[80px]"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>
                  <div className="mt-2 flex justify-end">
                    <Button
                      size="sm"
                      onClick={() =>
                        actionMutation.mutate({
                          type: "updateNotes",
                          meta: (details.notes ? `${details.notes}\n\n` : "") + notes.trim(),
                        })
                      }
                      disabled={!notes.trim() || actionMutation.isPending}
                    >
                      Append Note
                    </Button>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">
                    Incident Audit Logs
                  </h3>
                  <div className="border rounded-md divide-y">
                    {(!details.logs || details.logs.length === 0) && (
                      <div className="p-4 text-sm text-center text-slate-500">
                        No logs recorded for this incident.
                      </div>
                    )}
                    {(details.logs || []).map((log) => (
                      <div key={log.id} className="p-3 text-sm flex justify-between items-start gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{log.event_type}</span>
                            <Badge
                              variant="outline"
                              className={
                                log.result === "failed"
                                  ? "border-rose-200 bg-rose-50 text-rose-700 text-[10px]"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px]"
                              }
                            >
                              {log.result}
                            </Badge>
                          </div>
                          <div className="text-slate-600 mt-1">{log.message}</div>
                          {log.actor_username ? (
                            <div className="text-xs text-slate-400 mt-1">Actor: {log.actor_username}</div>
                          ) : null}
                        </div>
                        <span className="text-xs text-slate-400 shrink-0 whitespace-nowrap">
                          {format(new Date(log.created_at), "MMM d, HH:mm:ss")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                <div className="rounded-md border p-4 bg-slate-50/50 dark:bg-slate-900/50 space-y-3">
                  <h3 className="font-semibold">Details</h3>
                  <div className="text-sm flex justify-between gap-2">
                    <span className="text-slate-500">Created</span>
                    <span className="font-medium">
                      {format(new Date(details.created_at), "MMM d, HH:mm")}
                    </span>
                  </div>
                  <div className="text-sm flex justify-between gap-2">
                    <span className="text-slate-500">Actor</span>
                    <span className="font-medium truncate">
                      {details.actor_username ||
                        (details.actor_id != null ? `User #${details.actor_id}` : "None")}
                    </span>
                  </div>
                  <div className="text-sm flex justify-between gap-2">
                    <span className="text-slate-500">Actor ID</span>
                    <span className="font-medium">{details.actor_id ?? "None"}</span>
                  </div>
                  <div className="text-sm flex justify-between gap-2">
                    <span className="text-slate-500">Created By</span>
                    <span className="font-medium">{details.created_by || "System"}</span>
                  </div>
                  <div className="text-sm flex justify-between gap-2">
                    <span className="text-slate-500">Assigned To</span>
                    <span className="font-medium">{details.assigned_to_username || "Unassigned"}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-2">
                    Lifecycle
                  </h3>

                  {details.assigned_to == null && details.status === "OPEN" && (
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      disabled={actionMutation.isPending}
                      onClick={() => actionMutation.mutate({ type: "assign" })}
                    >
                      Assign to me
                    </Button>
                  )}

                  {details.status === "OPEN" && (
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      disabled={actionMutation.isPending}
                      onClick={() => actionMutation.mutate({ type: "status", meta: "INVESTIGATING" })}
                    >
                      <Activity className="size-4 mr-2 text-blue-500" />
                      Start Investigation
                    </Button>
                  )}

                  {details.status === "INVESTIGATING" && (
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      disabled={actionMutation.isPending}
                      onClick={() => actionMutation.mutate({ type: "status", meta: "RESOLVED" })}
                    >
                      <CheckCircle2 className="size-4 mr-2 text-emerald-500" />
                      Resolve Incident
                    </Button>
                  )}

                  {details.status === "RESOLVED" && (
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      disabled={actionMutation.isPending}
                      onClick={() => actionMutation.mutate({ type: "status", meta: "CLOSED" })}
                    >
                      <Ban className="size-4 mr-2 text-slate-500" />
                      Close Incident
                    </Button>
                  )}

                  {details.status !== "CLOSED" && (
                    <Button
                      variant="outline"
                      className="w-full justify-start"
                      disabled={actionMutation.isPending}
                      onClick={() =>
                        actionMutation.mutate({
                          type: "falsePositive",
                          meta: !details.is_false_positive,
                        })
                      }
                    >
                      <ShieldAlert className="size-4 mr-2 text-amber-500" />
                      {details.is_false_positive ? "Clear False Positive" : "Mark False Positive"}
                    </Button>
                  )}
                </div>

                {details.actor_id != null && details.status !== "CLOSED" && (
                  <div className="space-y-3 pt-4 border-t">
                    <h3 className="text-sm font-semibold text-rose-600 uppercase tracking-wider">
                      Threat Actions
                    </h3>

                    <div className="space-y-2">
                      <Label htmlFor="incident-action-reason" className="text-xs">
                        Action Reason (Required, min 3 chars)
                      </Label>
                      <Input
                        id="incident-action-reason"
                        placeholder="Describe why this action is being taken"
                        value={actionReason}
                        onChange={(e) => setActionReason(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="incident-suspension-minutes" className="text-xs">
                        Suspension Duration (Minutes)
                      </Label>
                      <Input
                        id="incident-suspension-minutes"
                        type="number"
                        min={1}
                        max={10080}
                        value={suspensionMinutes}
                        onChange={(e) => setSuspensionMinutes(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Button
                        variant="destructive"
                        className="w-full justify-start"
                        disabled={
                          actionMutation.isPending || isReasonInvalid || !isSuspensionMinutesValid
                        }
                        onClick={() =>
                          actionMutation.mutate({
                            type: "suspend",
                            reason: trimmedReason,
                            suspensionMinutes: parsedSuspensionMinutes,
                          })
                        }
                      >
                        <Clock className="size-4 mr-2" />
                        Suspend Actor ({isSuspensionMinutesValid ? `${parsedSuspensionMinutes}m` : "..."})
                      </Button>

                      <Button
                        variant="destructive"
                        className="w-full justify-start"
                        disabled={actionMutation.isPending || isReasonInvalid}
                        onClick={() =>
                          actionMutation.mutate({
                            type: "block",
                            reason: trimmedReason,
                          })
                        }
                      >
                        <UserX className="size-4 mr-2" />
                        Block Actor Permanently
                      </Button>

                      <Button
                        variant="outline"
                        className="w-full justify-start"
                        disabled={actionMutation.isPending || isReasonInvalid}
                        onClick={() =>
                          actionMutation.mutate({
                            type: "reactivate",
                            reason: trimmedReason,
                          })
                        }
                      >
                        <RotateCcw className="size-4 mr-2" />
                        Restore Actor
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
