"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, Search, Shield } from "lucide-react";

import { adminRolesApi, type AdminRoleUser } from "@/lib/api/admin-roles";
import { revokeUserSessions } from "@/lib/api/admin";
import { getApiErrorMessage } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/queryKeys";
import { useAuthStore } from "@/store/auth-store";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ErrorState } from "@/components/shared/ErrorState";
import { LoadingState } from "@/components/shared/LoadingState";

export const VALID_PLATFORM_ROLES = [
  { value: "platform_owner", label: "Platform Owner" },
  { value: "company_admin", label: "Company Admin" },
] as const;

export function RoleManagement() {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.currentUser);
  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState<AdminRoleUser | null>(null);
  const [newRole, setNewRole] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const [revokeTarget, setRevokeTarget] = useState<AdminRoleUser | null>(null);
  const [revokeReason, setRevokeReason] = useState<string>("");

  const { data: users, isLoading, error } = useQuery({
    queryKey: ["admin-roles-users"],
    queryFn: adminRolesApi.listUsers,
  });

  const updateRoleMutation = useMutation({
    mutationFn: (data: { userId: number; role: string; reason: string }) =>
      adminRolesApi.updateUserRole(data.userId, data.role, data.reason),
    onSuccess: (data) => {
      toast.success(data.message || "Role updated successfully");
      queryClient.invalidateQueries({ queryKey: ["admin-roles-users"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.companies });
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.overview });
      setIsDialogOpen(false);
      setSelectedUser(null);
      setNewRole("");
      setReason("");
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Failed to update role"));
    },
  });

  const revokeSessionsMutation = useMutation({
    mutationFn: ({ userId, revokeNote }: { userId: number; revokeNote: string }) =>
      revokeUserSessions(userId, revokeNote),
    onSuccess: () => {
      toast.success("Active sessions revoked for user");
      setRevokeTarget(null);
      setRevokeReason("");
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Failed to revoke sessions"));
    },
  });

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users || [];
    return (users || []).filter((user) =>
      [user.username, user.email || "", user.role, String(user.id)].join(" ").toLowerCase().includes(q),
    );
  }, [users, search]);

  const handleRoleChange = (user: AdminRoleUser, role: string) => {
    if (user.role === role) return;
    setSelectedUser(user);
    setNewRole(role);
    setReason("");
    setIsDialogOpen(true);
  };

  const handleConfirmRole = () => {
    const trimmed = reason.trim();
    if (!selectedUser || !newRole || trimmed.length < 3) return;
    updateRoleMutation.mutate({
      userId: selectedUser.id,
      role: newRole,
      reason: trimmed,
    });
  };

  const handleConfirmRevoke = () => {
    if (!revokeTarget) return;
    const trimmed = revokeReason.trim();
    if (trimmed.length > 0 && trimmed.length < 3) return;
    revokeSessionsMutation.mutate({
      userId: revokeTarget.id,
      revokeNote: trimmed || "platform_owner_session_revocation",
    });
  };

  if (isLoading) {
    return <LoadingState label="Loading users and roles..." />;
  }

  if (error) {
    return <ErrorState description={getApiErrorMessage(error, "Failed to load platform users.")} />;
  }

  if (!users || users.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Shield />
          </EmptyMedia>
          <EmptyTitle>No Users Found</EmptyTitle>
          <EmptyDescription>There are no users available to manage roles.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50/50 px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <h3 className="font-semibold text-slate-900 flex items-center gap-2">
              <Shield className="size-4 text-indigo-500" />
              Platform Users &amp; Roles
            </h3>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-600">
              {filteredUsers.length} Users
            </span>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search users by name or email..."
              className="h-9 bg-white pl-9 text-sm"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/80">
                <TableHead>ID</TableHead>
                <TableHead>Username</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Current Role</TableHead>
                <TableHead>Assign Role</TableHead>
                <TableHead className="text-right">Sessions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.map((user) => {
                const isSelf = user.id === currentUser?.id;
                const roleIsValidOption = VALID_PLATFORM_ROLES.some((r) => r.value === user.role);
                return (
                  <TableRow key={user.id}>
                    <TableCell className="text-slate-500">#{user.id}</TableCell>
                    <TableCell className="font-medium text-slate-900">
                      {user.username}
                      {isSelf ? (
                        <span className="ml-2 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                          You
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-slate-600">{user.email || "—"}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center rounded-md bg-secondary px-2 py-1 text-xs font-medium capitalize">
                        {user.role.replace(/_/g, " ")}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Select
                        disabled={isSelf}
                        value={roleIsValidOption ? user.role : undefined}
                        onValueChange={(value) => handleRoleChange(user, value)}
                      >
                        <SelectTrigger className="w-[180px]" aria-label={`Role for ${user.username}`}>
                          <SelectValue placeholder={user.role.replace(/_/g, " ")} />
                        </SelectTrigger>
                        <SelectContent>
                          {VALID_PLATFORM_ROLES.map((role) => (
                            <SelectItem key={role.value} value={role.value}>
                              {role.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isSelf}
                        onClick={() => {
                          setRevokeTarget(user);
                          setRevokeReason("");
                        }}
                      >
                        <KeyRound className="mr-1.5 size-3.5" />
                        Revoke Sessions
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
              {filteredUsers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-sm text-slate-500">
                    No users match your search.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Role Change</DialogTitle>
            <DialogDescription>
              Change the role for <strong>{selectedUser?.username}</strong> from{" "}
              <strong>{selectedUser?.role.replace(/_/g, " ")}</strong> to{" "}
              <strong>{newRole.replace(/_/g, " ")}</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="role-change-reason">Reason for Change (Required)</Label>
              <Input
                id="role-change-reason"
                placeholder="e.g., Granting platform administration access"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                minLength={3}
              />
              {reason.trim().length > 0 && reason.trim().length < 3 && (
                <p className="text-xs text-destructive">Reason must be at least 3 characters.</p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmRole}
              disabled={reason.trim().length < 3 || updateRoleMutation.isPending}
            >
              {updateRoleMutation.isPending ? "Updating..." : "Confirm Change"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!revokeTarget} onOpenChange={(open) => !open && setRevokeTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke Active Sessions</DialogTitle>
            <DialogDescription>
              Invalidate all active JWT sessions for <strong>{revokeTarget?.username}</strong>. They will need to sign in again.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4">
            <Label htmlFor="revoke-sessions-reason">Audit Reason (Optional)</Label>
            <Input
              id="revoke-sessions-reason"
              placeholder="e.g., Suspected token exposure or account rotation"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
            />
            {revokeReason.trim().length > 0 && revokeReason.trim().length < 3 ? (
              <p className="text-xs text-destructive">Reason must be at least 3 characters if provided.</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmRevoke}
              disabled={
                revokeSessionsMutation.isPending ||
                (revokeReason.trim().length > 0 && revokeReason.trim().length < 3)
              }
            >
              {revokeSessionsMutation.isPending ? "Revoking..." : "Revoke Sessions"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
