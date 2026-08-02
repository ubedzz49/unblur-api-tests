import { describe, it, expect } from "vitest";
import { config } from "../helpers/config.js";
import { apiRequest } from "../helpers/http.js";
import { createTestUser } from "../helpers/auth.js";

describe("auth: phone OTP login", () => {
  it("issues a working token for a brand-new user", async () => {
    const user = await createTestUser();
    expect(user.token.length).toBeGreaterThan(20);

    const me = await apiRequest(config.gatewayBaseUrl, "/users/me", {
      headers: { Authorization: `Bearer ${user.token}` },
    });
    expect(me.status).toBe(200);
  });

  it("rejects a wrong OTP", async () => {
    const phone = `+1777${process.hrtime.bigint().toString().slice(-9)}`;
    await apiRequest(config.gatewayBaseUrl, "/auth/otp/send", { method: "POST", json: { identifier: phone } });
    const verify = await apiRequest(config.gatewayBaseUrl, "/auth/otp/verify", {
      method: "POST",
      json: { identifier: phone, otp: "000000" },
    });
    expect(verify.status).toBe(401);
  });

  it("rejects an unauthenticated request to a protected route", async () => {
    const res = await apiRequest(config.gatewayBaseUrl, "/users/me");
    expect(res.status).toBe(401);
  });
});
