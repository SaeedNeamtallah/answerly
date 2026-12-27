import { apiRequest } from "@/lib/api/client";
import type {
  AdminBotIntegration,
  AdminCompany,
  AdminConversation,
  AdminConversationMessage,
  AdminObservabilityDashboard,
  AdminObservabilitySummary,
  AdminOverview,
  AdminProject,
  AdminRevokeSessionsResponse,
  AdminStatusReasonPayload,
} from "@/lib/types/admin";

function buildQuerySuffix(params?: Record<string, string | number | boolean | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      search.set(key, String(value));
    }
  });
  return search.toString() ? `?${search.toString()}` : "";
}

export function getAdminOverview() {
  return apiRequest<AdminOverview>("/admin/overview");
}

export function getAdminStats() {
  return apiRequest<AdminOverview>("/admin/stats");
}

export function listAdminCompanies() {
  return apiRequest<AdminCompany[]>("/admin/companies");
}

export function getAdminCompany(companyId: string | number) {
  return apiRequest<AdminCompany>(`/admin/companies/${companyId}`);
}

export function listAdminCompanyProjects(companyId: string | number) {
  return apiRequest<AdminProject[]>(`/admin/companies/${companyId}/projects`);
}

export function listAdminCompanyBotIntegrations(companyId: string | number) {
  return apiRequest<AdminBotIntegration[]>(`/admin/companies/${companyId}/bot-integrations`);
}

export function listAdminCompanyConversations(
  companyId: string | number,
  params?: Record<string, string | number | boolean | undefined>,
) {
  const suffix = buildQuerySuffix(params);
  return apiRequest<AdminConversation[]>(`/admin/companies/${companyId}/conversations${suffix}`);
}

export function listAdminBotIntegrations() {
  return apiRequest<AdminBotIntegration[]>("/admin/bot-integrations");
}

export function listAdminConversations(params?: Record<string, string | number | boolean | undefined>) {
  const suffix = buildQuerySuffix(params);
  return apiRequest<AdminConversation[]>(`/admin/conversations${suffix}`);
}

export function getAdminConversation(id: string | number) {
  return apiRequest<AdminConversation>(`/admin/conversations/${id}`);
}

export function getAdminConversationMessages(id: string | number) {
  return apiRequest<AdminConversationMessage[]>(`/admin/conversations/${id}/messages`);
}

export function activateCompany(companyId: string | number) {
  return apiRequest<AdminCompany>(`/admin/companies/${companyId}/activate`, {
    method: "POST",
  });
}

export function suspendCompany(companyId: string | number, payload?: AdminStatusReasonPayload) {
  const body: AdminStatusReasonPayload = {};
  if (payload?.reason?.trim()) {
    body.reason = payload.reason.trim();
  }
  if (payload?.duration_minutes !== undefined) {
    body.duration_minutes = payload.duration_minutes;
  }
  return apiRequest<AdminCompany>(`/admin/companies/${companyId}/suspend`, {
    method: "POST",
    ...(Object.keys(body).length > 0 ? { body: JSON.stringify(body) } : {}),
  });
}

export function blockCompany(companyId: string | number, payload?: AdminStatusReasonPayload) {
  const body: AdminStatusReasonPayload = {};
  if (payload?.reason?.trim()) {
    body.reason = payload.reason.trim();
  }
  return apiRequest<AdminCompany>(`/admin/companies/${companyId}/block`, {
    method: "POST",
    ...(Object.keys(body).length > 0 ? { body: JSON.stringify(body) } : {}),
  });
}

export function revokeUserSessions(
  userId: string | number,
  reason = "platform_owner_session_revocation",
) {
  return apiRequest<AdminRevokeSessionsResponse>(`/admin/users/${userId}/revoke-sessions`, {
    method: "POST",
    body: JSON.stringify({ reason: reason.trim() || "platform_owner_session_revocation" }),
  });
}

export function getAdminObservabilityDashboards(range = "1h") {
  const search = new URLSearchParams({ range });
  return apiRequest<AdminObservabilityDashboard[]>(`/admin/observability/dashboards?${search.toString()}`);
}

export function getAdminObservabilitySummary(range = "1h") {
  const search = new URLSearchParams({ range });
  return apiRequest<AdminObservabilitySummary>(`/admin/observability/summary?${search.toString()}`);
}
