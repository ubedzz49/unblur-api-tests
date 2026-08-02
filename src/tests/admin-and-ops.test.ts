import { describe, it, expect } from "vitest";
import { config } from "../helpers/config.js";
import { apiRequest } from "../helpers/http.js";
import { authHeader, createTestUser } from "../helpers/auth.js";

describe("admin route boundaries (real gateway, no admin credentials available in CI)", () => {
  it("rejects an unauthenticated admin request at the gateway", async () => {
    const res = await apiRequest(config.gatewayBaseUrl, "/admin/users");
    expect(res.status).toBe(401);
  });

  it("rejects a plain (non-admin) user on every admin-gated surface", async () => {
    const user = await createTestUser();
    const targets = ["/admin/users", "/admin/audit-log", "/admin/seminars", "/admin/gds", "/admin/admin-users", "/admin/gateway-routes"];
    for (const path of targets) {
      const res = await apiRequest(config.gatewayBaseUrl, path, { headers: authHeader(user) });
      expect(res.status, `expected ${path} to reject a non-admin user`).toBe(403);
    }
  });
});

describe("log level management (every backend service)", () => {
  const services: { name: string; baseUrl: string }[] = [
    { name: "user-service", baseUrl: config.userServiceUrl },
    { name: "payment-service", baseUrl: config.paymentServiceUrl },
    { name: "meeting-service", baseUrl: config.meetingServiceUrl },
    { name: "notification-service", baseUrl: config.notificationServiceUrl },
    { name: "recording-service", baseUrl: config.recordingServiceUrl },
    { name: "seminar-service", baseUrl: config.seminarServiceUrl },
    { name: "gd-service", baseUrl: config.gdServiceUrl },
  ];

  it.each(services)("$name: rejects /internal/log-level without a valid token", async ({ baseUrl }) => {
    const res = await apiRequest(baseUrl, "/internal/log-level");
    expect(res.status).toBe(401);
  });

  it.each(services)("$name: reads the current log level, then resets it after changing it", async ({ baseUrl }) => {
    const get = await apiRequest(baseUrl, "/internal/log-level", {
      headers: { "x-internal-service-token": config.internalServiceToken },
    });
    expect(get.status).toBe(200);
    const originalLevel = (get.body as { level: string }).level;

    const set = await apiRequest(baseUrl, "/internal/log-level", {
      method: "POST",
      headers: { "x-internal-service-token": config.internalServiceToken },
      json: { level: "debug" },
    });
    expect(set.status).toBe(200);
    expect((set.body as { level: string }).level).toBe("debug");

    // restore whatever the service was actually running at before this test touched it --
    // this suite runs against real shared infra, never leave it in a different state
    await apiRequest(baseUrl, "/internal/log-level", {
      method: "POST",
      headers: { "x-internal-service-token": config.internalServiceToken },
      json: { level: originalLevel },
    });
  });
});

describe("gateway operational endpoints", () => {
  it("rejects /internal/metrics without a valid token", async () => {
    const res = await apiRequest(config.gatewayCoreDirectUrl, "/internal/metrics");
    expect(res.status).toBe(401);
  });

  it("returns Prometheus-format metrics with a valid token", async () => {
    const res = await apiRequest<string>(config.gatewayCoreDirectUrl, "/internal/metrics", {
      headers: { "X-Internal-Service-Token": config.internalServiceToken },
    });
    expect(res.status).toBe(200);
    expect(String(res.body)).toContain("gateway_requests_total");
  });

  it("rejects /internal/routes without a valid token", async () => {
    const res = await apiRequest(config.gatewayCoreDirectUrl, "/internal/routes");
    expect(res.status).toBe(401);
  });

  it("returns the live routing table with a valid token, and it includes every known service", async () => {
    const res = await apiRequest<{ prefix: string; upstream: string }[]>(config.gatewayCoreDirectUrl, "/internal/routes", {
      headers: { "X-Internal-Service-Token": config.internalServiceToken },
    });
    expect(res.status).toBe(200);
    const prefixes = res.body.map((r) => r.prefix);
    for (const expected of ["/seminars", "/gds", "/admin/seminars", "/admin/gds", "/users", "/doubts"]) {
      expect(prefixes, `expected the routing table to include ${expected}`).toContain(expected);
    }
  });
});
