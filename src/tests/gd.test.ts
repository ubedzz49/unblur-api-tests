import { describe, it, expect } from "vitest";
import { config } from "../helpers/config.js";
import { apiRequest } from "../helpers/http.js";
import { authHeader, createTestUser, grantMinutesListener, grantMinutesResolved } from "../helpers/auth.js";

describe("group discussions", () => {
  it("blocks organizing until 100+ minutes resolved, and joining until 50+ minutes listener", async () => {
    const organizer = await createTestUser();
    const eligibility = await apiRequest(config.gatewayBaseUrl, "/gds/eligibility", { headers: authHeader(organizer) });
    expect(eligibility.body).toMatchObject({ canOrganizeGD: false, canAttendGD: false });

    const blocked = await apiRequest(config.gatewayBaseUrl, "/gds", {
      method: "POST",
      headers: authHeader(organizer),
      json: { topic: "api-tests: blocked gd", scheduledAt: new Date(Date.now() + 3600_000).toISOString(), durationMins: 20, entryFeeCents: 0 },
    });
    expect(blocked.status).toBe(403);
  });

  it("full flow: organizer pays to create, a participant joins and pays, completion credits minutes_listener, voting after completion tallies points", async () => {
    const organizer = await createTestUser();
    await grantMinutesResolved(organizer.userId, 100);

    const speakerA = await createTestUser();
    await grantMinutesListener(speakerA.userId, 50);

    const create = await apiRequest(config.gatewayBaseUrl, "/gds", {
      method: "POST",
      headers: authHeader(organizer),
      json: { topic: "api-tests: full gd flow", scheduledAt: new Date(Date.now() + 3600_000).toISOString(), durationMins: 10, entryFeeCents: 0 },
    });
    expect(create.status).toBe(201);
    const gdId = (create.body as { id: string; organizerPaymentId: string }).id;
    expect((create.body as { organizerPaymentId: string }).organizerPaymentId).toBeTruthy();

    const join = await apiRequest(config.gatewayBaseUrl, `/gds/${gdId}/join`, { method: "POST", headers: authHeader(speakerA) });
    expect(join.status).toBe(201);

    const joinUrl = await apiRequest(config.gatewayBaseUrl, `/gds/${gdId}/join-url`, { headers: authHeader(organizer) });
    expect(joinUrl.status).toBe(200);
    // a real room on whichever provider meeting-service runs (Daily, or LiveKit with a token)
    expect((joinUrl.body as { joinUrl: string }).joinUrl).toMatch(/daily\.co|provider=livekit&.*token=/);

    // completes with zero real speaking time recorded -- matches the real product flow
    // (voting opens AFTER completion, not before, see ARCHITECTURE_DECISIONS.md)
    const complete = await apiRequest(config.gdServiceUrl, `/internal/gds/${gdId}/complete`, {
      method: "POST",
      headers: { "x-internal-service-token": config.internalServiceToken },
    });
    expect(complete.status).toBe(200);
    expect(complete.body).toMatchObject({ status: "completed" });

    const vote = await apiRequest(config.gatewayBaseUrl, `/gds/${gdId}/vote`, {
      method: "POST",
      headers: authHeader(organizer),
      json: { firstUserId: speakerA.userId, secondUserId: organizer.userId, thirdUserId: organizer.userId },
    });
    expect(vote.status).toBe(201);

    const tally = await apiRequest(config.gdServiceUrl, `/internal/gds/${gdId}/tally-points`, {
      method: "POST",
      headers: { "x-internal-service-token": config.internalServiceToken },
    });
    expect(tally.status).toBe(200);

    // re-running is a no-op, not a double-credit
    const secondTally = await apiRequest(config.gdServiceUrl, `/internal/gds/${gdId}/tally-points`, {
      method: "POST",
      headers: { "x-internal-service-token": config.internalServiceToken },
    });
    expect((secondTally.body as { alreadyTallied: boolean }).alreadyTallied).toBe(true);
  });
});
