import { describe, it, expect } from "vitest";
import { config } from "../helpers/config.js";
import { apiRequest } from "../helpers/http.js";
import { authHeader, createTestUser } from "../helpers/auth.js";

describe("notifications", () => {
  it("starts at zero unread and updates via internal notification creation", async () => {
    const user = await createTestUser();

    const before = await apiRequest(config.gatewayBaseUrl, "/notifications/unread-count", { headers: authHeader(user) });
    expect(before.status).toBe(200);
    expect((before.body as { count: number }).count).toBe(0);

    const created = await apiRequest(config.notificationServiceUrl, "/internal/notifications", {
      method: "POST",
      headers: { "x-internal-service-token": config.internalServiceToken },
      json: {
        userId: user.userId,
        type: "resolution_request_received",
        referenceType: "resolution_request",
        referenceId: "00000000-0000-4000-8000-000000000000",
        title: "api-tests: notification round trip",
      },
    });
    expect(created.status).toBe(201);

    const after = await apiRequest(config.gatewayBaseUrl, "/notifications/unread-count", { headers: authHeader(user) });
    expect((after.body as { count: number }).count).toBe(1);

    const list = await apiRequest<{ id: string }[]>(config.gatewayBaseUrl, "/notifications", { headers: authHeader(user) });
    const notificationId = list.body[0].id;

    const markRead = await apiRequest(config.gatewayBaseUrl, `/notifications/${notificationId}/read`, {
      method: "POST",
      headers: authHeader(user),
    });
    expect(markRead.status).toBe(200);

    const finalCount = await apiRequest(config.gatewayBaseUrl, "/notifications/unread-count", { headers: authHeader(user) });
    expect((finalCount.body as { count: number }).count).toBe(0);
  });
});
