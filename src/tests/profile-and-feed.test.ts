import { describe, it, expect } from "vitest";
import { config } from "../helpers/config.js";
import { apiRequest } from "../helpers/http.js";
import { anyExpertiseLevelId, authHeader, createTestUser } from "../helpers/auth.js";

describe("profile and stats", () => {
  it("a fresh user starts with zeroed stats and no eligibility unlocked", async () => {
    const user = await createTestUser();
    const res = await apiRequest(config.gatewayBaseUrl, "/users/me/stats", { headers: authHeader(user) });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      minutesResolved: 0,
      minutesListener: 0,
      gdPoints: 0,
      eligibility: { canHostSeminar: false, canOrganizeGD: false, canAttendGD: false },
    });
  });

  it("updates the profile name and bio", async () => {
    const user = await createTestUser();
    const res = await apiRequest(config.gatewayBaseUrl, "/users/me", {
      method: "PATCH",
      headers: authHeader(user),
      json: { name: "Test User", bio: "hello from the api-tests suite" },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: "Test User", bio: "hello from the api-tests suite" });
  });
});

describe("doubts and feed", () => {
  it("creates a doubt and it appears in the author's own doubt list", async () => {
    const user = await createTestUser();
    const levelId = await anyExpertiseLevelId();
    const create = await apiRequest(config.gatewayBaseUrl, "/doubts", {
      method: "POST",
      headers: authHeader(user),
      json: {
        authorUserId: user.userId,
        title: "api-tests: does this doubt round-trip?",
        description: "created by the automated integration suite",
        expertiseLevelIds: [levelId],
      },
    });
    expect(create.status).toBe(201);

    const list = await apiRequest(
      config.gatewayBaseUrl,
      `/doubts?authorUserId=${user.userId}`,
      { headers: authHeader(user) },
    );
    expect(list.status).toBe(200);
    expect((list.body as { id: string }[]).some((d) => d.id === (create.body as { id: string }).id)).toBe(true);
  });
});
