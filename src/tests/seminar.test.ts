import { describe, it, expect } from "vitest";
import { config } from "../helpers/config.js";
import { apiRequest } from "../helpers/http.js";
import { authHeader, createTestUser, grantMinutesResolved, grantRating } from "../helpers/auth.js";

describe("seminars", () => {
  it("blocks creation until 300+ minutes resolved and 3.5+ avg rating", async () => {
    const host = await createTestUser();
    const eligibility = await apiRequest(config.gatewayBaseUrl, "/seminars/eligibility", { headers: authHeader(host) });
    expect(eligibility.body).toMatchObject({ canHostSeminar: false });

    const blocked = await apiRequest(config.gatewayBaseUrl, "/seminars", {
      method: "POST",
      headers: authHeader(host),
      json: {
        title: "api-tests: blocked seminar",
        scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
        durationMins: 30,
        entryFeeCents: 0,
      },
    });
    expect(blocked.status).toBe(403);
  });

  it("full flow: eligible host creates, an attendee registers and pays, join-url returns a real room, then it completes", async () => {
    const host = await createTestUser();
    await grantMinutesResolved(host.userId, 300);
    await grantRating(host.userId, 4);

    const attendee = await createTestUser();

    const create = await apiRequest(config.gatewayBaseUrl, "/seminars", {
      method: "POST",
      headers: authHeader(host),
      json: {
        title: "api-tests: full seminar flow",
        scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
        durationMins: 20,
        entryFeeCents: 500,
      },
    });
    expect(create.status).toBe(201);
    const seminarId = (create.body as { id: string }).id;

    const register = await apiRequest(config.gatewayBaseUrl, `/seminars/${seminarId}/register`, {
      method: "POST",
      headers: authHeader(attendee),
    });
    expect(register.status).toBe(201);
    expect((register.body as { paymentId: string }).paymentId).toBeTruthy();

    const joinUrl = await apiRequest(config.gatewayBaseUrl, `/seminars/${seminarId}/join-url`, { headers: authHeader(host) });
    expect(joinUrl.status).toBe(200);
    // a real room on whichever provider meeting-service runs (Daily, or LiveKit with a token)
    expect((joinUrl.body as { joinUrl: string }).joinUrl).toMatch(/daily\.co|provider=livekit&.*token=/);

    const strangerJoinUrl = await apiRequest(config.gatewayBaseUrl, `/seminars/${seminarId}/join-url`, {
      headers: authHeader(await createTestUser()),
    });
    expect(strangerJoinUrl.status).toBe(403);

    const complete = await apiRequest(config.seminarServiceUrl, `/internal/seminars/${seminarId}/complete`, {
      method: "POST",
      headers: { "x-internal-service-token": config.internalServiceToken },
    });
    expect(complete.status).toBe(200);
    expect(complete.body).toMatchObject({ status: "completed" });
  });
});
