import { apiRequest } from "./client";
import type { Incident, IncidentDetails } from "@/lib/types/security";

export type { IncidentDetails };

export type IncidentActionType = "block_user" | "suspend_user" | "reactivate_user" | "ignore";

export const incidentsApi = {
  getIncidents: (params?: { status?: string; severity?: string; false_positive?: boolean }) => {
    const searchParams = new URLSearchParams();
    if (params?.status) searchParams.append("status", params.status);
    if (params?.severity) searchParams.append("severity", params.severity);
    if (params?.false_positive !== undefined) searchParams.append("false_positive", params.false_positive.toString());

    const queryStr = searchParams.toString();
    return apiRequest<Incident[]>(`/incidents${queryStr ? `?${queryStr}` : ""}`);
  },

  getIncidentDetails: (id: number) =>
    apiRequest<IncidentDetails>(`/incidents/${id}`),

  assignIncident: (id: number) =>
    apiRequest<{ id: number; assigned_to?: number | null; assigned_to_username?: string | null; status: string }>(
      `/incidents/${id}/assign`,
      { method: "POST" },
    ),

  updateNotes: (id: number, notes: string) =>
    apiRequest<IncidentDetails>(`/incidents/${id}/notes`, {
      method: "PATCH",
      body: JSON.stringify({ notes }),
    }),

  updateStatus: (id: number, status: string) =>
    apiRequest<Incident>(`/incidents/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  markFalsePositive: (id: number, is_false_positive: boolean) =>
    apiRequest<IncidentDetails>(`/incidents/${id}/false-positive`, {
      method: "PATCH",
      body: JSON.stringify({ is_false_positive }),
    }),

  takeAction: (id: number, action_type: IncidentActionType, metadata?: Record<string, unknown>) =>
    apiRequest<IncidentDetails>(`/incidents/${id}/action`, {
      method: "POST",
      body: JSON.stringify({ action_type, metadata: metadata || {} }),
    }),
};
