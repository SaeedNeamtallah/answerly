import { expect, test } from "@playwright/test";

import { seedAuthSession } from "./helpers/auth";

test("approves a human-review draft and leaves ambiguous delivery for confirmation", async ({ page }) => {
  await seedAuthSession(page);
  await page.route("**/conversations/301", (route) => {
    if (route.request().isNavigationRequest()) return route.fallback();
    return route.fulfill({
      json: {
        id: 301, owner_id: 1, bot_name: "Support Bot", customer_label: "Ada Customer",
        channel: "telegram", project_id: 42, status: "escalated", needs_human: true,
      },
    });
  });
  let deliveryStatus = "review";
  await page.route("**/conversations/301/messages", (route) => route.fulfill({
    json: [
      {
        id: 1, conversation_id: 301, sender_type: "bot", text: "Draft reply",
        delivery_status: deliveryStatus,
        answer_sources_json: [{ document_name: "Refund Policy.pdf", chunk_index: 0 }],
      },
      { id: 2, conversation_id: 301, sender_type: "agent", text: "Earlier reply", delivery_status: "uncertain" },
    ],
  }));
  await page.route("**/conversations/301/messages/1/resolve", (route) => {
    expect(route.request().headers().authorization).toBe("Bearer e2e-token");
    expect(route.request().postDataJSON()).toEqual({ action: "approve" });
    deliveryStatus = "pending";
    return route.fulfill({ json: { id: 1, delivery_status: deliveryStatus } });
  });

  const requestKeys: string[] = [];
  await page.route("**/conversations/301/reply", (route) => {
    requestKeys.push(route.request().headers()["idempotency-key"]);
    if (requestKeys.length === 1) return route.fulfill({ status: 503, json: { detail: "Temporary failure" } });
    return route.fulfill({ json: { id: 3, delivery_status: "pending" } });
  });

  await page.goto("/conversations/301");
  await expect(page.getByRole("heading", { name: "Ada Customer" })).toBeVisible();
  await expect(page.getByText("Delivery unconfirmed")).toBeVisible();
  await expect(page.getByText("Refund Policy.pdf").first()).toBeVisible();
  await page.getByRole("button", { name: "Approve and queue" }).click();
  await expect(page.getByText("Awaiting human review")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Confirm delivered" })).toBeVisible();

  const input = page.getByPlaceholder("Type your reply...");
  await input.fill("Manual reply");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(input).toBeEnabled();
  await expect(input).toHaveValue("Manual reply");
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(input).toHaveValue("");
  expect(requestKeys).toHaveLength(2);
  expect(requestKeys[0]).toBeTruthy();
  expect(requestKeys[1]).toBe(requestKeys[0]);
});
