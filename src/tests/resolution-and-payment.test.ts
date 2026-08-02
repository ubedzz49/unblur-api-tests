import { describe, it, expect } from "vitest";
import { config } from "../helpers/config.js";
import { apiRequest } from "../helpers/http.js";
import { anyExpertiseLevelId, authHeader, createTestUser } from "../helpers/auth.js";

describe("resolution requests, bookings, and sandbox payment", () => {
  it("a poster and a resolver can complete the full request -> accept -> pay -> complete flow", async () => {
    const poster = await createTestUser();
    const resolver = await createTestUser();

    const levelId = await anyExpertiseLevelId();
    const doubt = await apiRequest(config.gatewayBaseUrl, "/doubts", {
      method: "POST",
      headers: authHeader(poster),
      json: {
        authorUserId: poster.userId,
        title: "api-tests: resolution flow doubt",
        expertiseLevelIds: [levelId],
      },
    });
    expect(doubt.status).toBe(201);
    const doubtId = (doubt.body as { id: string }).id;

    const futureSlot = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const request = await apiRequest(config.gatewayBaseUrl, "/resolution-requests", {
      method: "POST",
      headers: authHeader(resolver),
      json: { doubtId, durationMins: 15, amountCents: 1000, proposedSlots: [futureSlot] },
    });
    expect(request.status).toBe(201);
    const requestId = (request.body as { id: string }).id;

    const accept = await apiRequest(config.gatewayBaseUrl, `/resolution-requests/${requestId}/accept`, {
      method: "POST",
      headers: authHeader(poster),
      json: { chosenSlot: futureSlot },
    });
    expect(accept.status).toBe(200);
    const booking = accept.body as { id: string; paymentId: string };
    expect(booking.paymentId).toBeTruthy();

    const confirm = await apiRequest(config.gatewayBaseUrl, `/payments/${booking.paymentId}/confirm`, {
      method: "POST",
      headers: authHeader(poster),
    });
    expect(confirm.status).toBe(200);
    expect(confirm.body).toMatchObject({ status: "completed" });

    // 10% platform / 90% resolver split on a 1000-cent (₹10) charge
    expect(confirm.body).toMatchObject({ platformFeeCents: 100, recipientAmountCents: 900 });
  });

  it("a stranger cannot send a resolution request for their own doubt", async () => {
    const poster = await createTestUser();
    const levelId = await anyExpertiseLevelId();
    const doubt = await apiRequest(config.gatewayBaseUrl, "/doubts", {
      method: "POST",
      headers: authHeader(poster),
      json: { authorUserId: poster.userId, title: "api-tests: self-request guard", expertiseLevelIds: [levelId] },
    });
    const doubtId = (doubt.body as { id: string }).id;

    const res = await apiRequest(config.gatewayBaseUrl, "/resolution-requests", {
      method: "POST",
      headers: authHeader(poster),
      json: { doubtId, durationMins: 15, amountCents: 1000, proposedSlots: [new Date(Date.now() + 3600_000).toISOString()] },
    });
    expect(res.status).toBe(400);
  });
});
