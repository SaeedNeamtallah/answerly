"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, ShieldCheck } from "lucide-react";

import {
  activateCompany,
  blockCompany,
  listAdminCompanies,
  revokeUserSessions,
  suspendCompany,
} from "@/lib/api/admin";
import { adminRolesApi } from "@/lib/api/admin-roles";
import { getApiErrorMessage } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/queryKeys";
import type { AdminCompany } from "@/lib/types/admin";
import { useAuthStore } from "@/store/auth-store";

import { CompaniesTable } from "@/components/admin/CompaniesTable";
import { RoleManagement, VALID_PLATFORM_ROLES } from "@/components/admin/RoleManagement";
import { PageHeader } from "@/components/layout/PageHeader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type AccountDialogState =
  | { kind: "suspend"; company: AdminCompany }
  | { kind: "block"; company: AdminCompany }
  | { kind: "revoke"; company: AdminCompany }
  | { kind: "role"; company: AdminCompany }
  | null;

export default function AdminCompaniesPage() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.currentUser);
  const query = useQuery({ queryKey: queryKeys.admin.companies, queryFn: listAdminCompanies });

  const [dialogState, setDialogState] = useState<AccountDialogState>(null);
  const [reason, setReason] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [selectedRole, setSelectedRole] = useState("company_admin");

  const invalidateAdminData = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.companies });
    queryClient.invalidateQueries({ queryKey: queryKeys.admin.overview });
    queryClient.invalidateQueries({ queryKey: ["admin-roles-users"] });
  };

  const closeDialog = () => {
    setDialogState(null);
    setReason("");
    setDurationMinutes("");
  };

  const activateMutation = useMutation({
    mutationFn: (id: number) => activateCompany(id),
    onSuccess: () => {
      toast.success("Company account activated");
      invalidateAdminData();
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to activate company account"));
    },
  });

  const suspendMutation = useMutation({
    mutationFn: ({ id, note, duration }: { id: number; note?: string; duration?: number }) =>
      suspendCompany(id, {
        ...(note ? { reason: note } : {}),
        ...(duration !== undefined ? { duration_minutes: duration } : {}),
      }),
    onSuccess: () => {
      toast.success("Company account suspended");
      invalidateAdminData();
      closeDialog();
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to suspend company account"));
    },
  });

  const blockMutation = useMutation({
    mutationFn: ({ id, note }: { id: number; note?: string }) =>
      blockCompany(id, note ? { reason: note } : undefined),
    onSuccess: () => {
      toast.success("Company account blocked");
      invalidateAdminData();
      closeDialog();
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to block company account"));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: ({ id, note }: { id: number; note: string }) => revokeUserSessions(id, note),
    onSuccess: () => {
      toast.success("Active sessions revoked");
      closeDialog();
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to revoke sessions"));
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({ id, role, note }: { id: number; role: string; note: string }) =>
      adminRolesApi.updateUserRole(id, role, note),
    onSuccess: (data) => {
      toast.success(data.message || "User role updated");
      invalidateAdminData();
      closeDialog();
    },
    onError: (error) => {
      toast.error(getApiErrorMessage(error, "Failed to update user role"));
    },
  });

  const openDialog = (next: NonNullable<AccountDialogState>) => {
    setDialogState(next);
    setReason("");
    setDurationMinutes("");
    if (next.kind === "role") {
      setSelectedRole(next.company.role === "platform_owner" ? "company_admin" : "platform_owner");
    }
  };

  const trimmedReason = reason.trim();
  const isReasonTooShort = trimmedReason.length > 0 && trimmedReason.length < 3;
  const parsedDuration =
    durationMinutes.trim() === "" ? undefined : Number.parseInt(durationMinutes.trim(), 10);
  const isDurationInvalid =
    parsedDuration !== undefined &&
    (!Number.isFinite(parsedDuration) || parsedDuration < 1 || parsedDuration > 10080);

  const isDialogPending =
    suspendMutation.isPending ||
    blockMutation.isPending ||
    revokeMutation.isPending ||
    roleMutation.isPending;

  const handleDialogConfirm = () => {
    if (!dialogState) return;

    if (dialogState.kind === "suspend") {
      if (isReasonTooShort || isDurationInvalid) return;
      suspendMutation.mutate({
        id: dialogState.company.id,
        note: trimmedReason || undefined,
        duration: parsedDuration,
      });
      return;
    }

    if (dialogState.kind === "block") {
      if (isReasonTooShort) return;
      blockMutation.mutate({
        id: dialogState.company.id,
        note: trimmedReason || undefined,
      });
      return;
    }

    if (dialogState.kind === "revoke") {
      if (isReasonTooShort) return;
      revokeMutation.mutate({
        id: dialogState.company.id,
        note: trimmedReason || "platform_owner_session_revocation",
      });
      return;
    }

    if (dialogState.kind === "role") {
      if (trimmedReason.length < 3 || selectedRole === dialogState.company.role) return;
      roleMutation.mutate({
        id: dialogState.company.id,
        role: selectedRole,
        note: trimmedReason,
      });
    }
  };

  if (query.isLoading) {
    return <LoadingState label="Loading companies and users..." />;
  }

  if (query.isError) {
    return <ErrorState description={getApiErrorMessage(query.error, "Failed to load companies.")} />;
  }

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow="Admin"
        title="Companies & Users"
        description="Manage company workspaces, account lifecycle controls, role assignments, and active sessions."
      />

      <Tabs defaultValue="companies" className="space-y-5">
        <TabsList>
          <TabsTrigger value="companies">Companies &amp; Accounts</TabsTrigger>
          <TabsTrigger value="roles">All Users &amp; Roles</TabsTrigger>
        </TabsList>

        <TabsContent value="companies">
          <CompaniesTable
            companies={query.data || []}
            searchable
            renderActions={(company) => {
              const isSelf = company.id === currentUser?.id;
              const status = String(company.status || "").toUpperCase();
              return (
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {status !== "ACTIVE" ? (
                    <ConfirmDialog
                      trigger={
                        <Button size="sm" variant="outline" disabled={activateMutation.isPending}>
                          Activate
                        </Button>
                      }
                      title="Activate company"
                      description={`Restore ${company.company_name || company.username} to active status.`}
                      onConfirm={() => activateMutation.mutate(company.id)}
                    />
                  ) : null}

                  {!isSelf ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openDialog({ kind: "role", company })}
                      >
                        <ShieldCheck className="mr-1 size-3.5" />
                        Role
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openDialog({ kind: "revoke", company })}
                      >
                        <KeyRound className="mr-1 size-3.5" />
                        Revoke Sessions
                      </Button>

                      {status !== "SUSPENDED" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openDialog({ kind: "suspend", company })}
                        >
                          Suspend
                        </Button>
                      ) : null}

                      {status !== "BLOCKED" ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => openDialog({ kind: "block", company })}
                        >
                          Block
                        </Button>
                      ) : null}
                    </>
                  ) : (
                    <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-500">
                      Current session
                    </span>
                  )}
                </div>
              );
            }}
          />
        </TabsContent>

        <TabsContent value="roles">
          <RoleManagement />
        </TabsContent>
      </Tabs>

      <Dialog open={!!dialogState} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialogState?.kind === "suspend" && "Suspend Company Account"}
              {dialogState?.kind === "block" && "Block Company Account"}
              {dialogState?.kind === "revoke" && "Revoke Active Sessions"}
              {dialogState?.kind === "role" && "Change User Role"}
            </DialogTitle>
            <DialogDescription>
              {dialogState?.kind === "suspend" &&
                `Temporarily suspend access for ${dialogState.company.company_name || dialogState.company.username}.`}
              {dialogState?.kind === "block" &&
                `Permanently block access for ${dialogState.company.company_name || dialogState.company.username}.`}
              {dialogState?.kind === "revoke" &&
                `Invalidate all active JWT sessions for ${dialogState.company.username}. They will have to sign in again.`}
              {dialogState?.kind === "role" &&
                `Update the platform role for ${dialogState.company.username}.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {dialogState?.kind === "role" ? (
              <div className="space-y-2">
                <Label htmlFor="company-role-select">New Role</Label>
                <Select value={selectedRole} onValueChange={setSelectedRole}>
                  <SelectTrigger id="company-role-select">
                    <SelectValue placeholder="Choose role" />
                  </SelectTrigger>
                  <SelectContent>
                    {VALID_PLATFORM_ROLES.map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {role.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {dialogState?.kind === "suspend" ? (
              <div className="space-y-2">
                <Label htmlFor="suspend-duration">Duration in Minutes (Optional, 1–10080)</Label>
                <Input
                  id="suspend-duration"
                  type="number"
                  min={1}
                  max={10080}
                  placeholder="Leave blank for indefinite suspension"
                  value={durationMinutes}
                  onChange={(event) => setDurationMinutes(event.target.value)}
                />
                {isDurationInvalid ? (
                  <p className="text-xs text-destructive">Duration must be between 1 and 10080 minutes.</p>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="admin-action-reason">
                {dialogState?.kind === "role" ? "Reason (Required)" : "Audit Reason (Optional)"}
              </Label>
              <Input
                id="admin-action-reason"
                placeholder={
                  dialogState?.kind === "role"
                    ? "e.g., Granting platform administration access"
                    : "e.g., Security policy review or billing hold"
                }
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
              {isReasonTooShort ? (
                <p className="text-xs text-destructive">Reason must be at least 3 characters.</p>
              ) : null}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            <Button
              variant={
                dialogState?.kind === "block" || dialogState?.kind === "revoke"
                  ? "destructive"
                  : "default"
              }
              onClick={handleDialogConfirm}
              disabled={
                isDialogPending ||
                isReasonTooShort ||
                (dialogState?.kind === "suspend" && isDurationInvalid) ||
                (dialogState?.kind === "role" &&
                  (trimmedReason.length < 3 || selectedRole === dialogState.company.role))
              }
            >
              {isDialogPending ? "Applying..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
