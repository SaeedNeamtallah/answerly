import type { BotReadinessResponse } from "@/lib/types/bot";

import { ReadinessChecklist } from "@/components/shared/ReadinessChecklist";

const IGNORED_META_KEYS = new Set(["ready", "checks", "status", "id", "integration_id", "owner_id", "project_id"]);

function normalizeReadinessChecks(readiness?: BotReadinessResponse | null): Record<string, unknown> | undefined {
  if (!readiness || typeof readiness !== "object") {
    return undefined;
  }

  if (readiness.checks && typeof readiness.checks === "object" && !Array.isArray(readiness.checks)) {
    return readiness.checks;
  }

  const normalized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(readiness)) {
    if (IGNORED_META_KEYS.has(key)) {
      continue;
    }
    if (key === "last_error" && (value === null || value === "")) {
      continue;
    }
    normalized[key] = value;
  }

  return normalized;
}

export function BotReadinessChecklist({ readiness }: { readiness?: BotReadinessResponse | null }) {
  return <ReadinessChecklist title="Bot readiness" checks={normalizeReadinessChecks(readiness)} />;
}
