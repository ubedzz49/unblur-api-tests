import { config } from "./config.js";
import { apiRequest } from "./http.js";

// no Date.now()/Math.random() reliance issues here (this isn't a Workflow script), but avoids
// collisions across parallel test runs by mixing in the process's high-resolution clock
function uniqueSuffix(): string {
  return process.hrtime.bigint().toString().slice(-9);
}

export interface TestUser {
  userId: string;
  token: string;
  phone: string;
}

// creates a genuinely new user every call via the real phone-OTP flow (phone OTP echoes the
// code in the response outside production, same mechanism every manual live-verification pass
// in this project has used) -- never reuses a fixture account, so tests can't clobber each
// other's state
export async function createTestUser(): Promise<TestUser> {
  const phone = `+1555${uniqueSuffix()}`;

  const send = await apiRequest<{ sent: boolean; otp?: string }>(config.gatewayBaseUrl, "/auth/otp/send", {
    method: "POST",
    json: { identifier: phone },
  });
  if (send.status !== 200 || !send.body.otp) {
    throw new Error(`failed to send OTP for a fresh test user (status ${send.status}) -- is NODE_ENV=production set on user-service?`);
  }

  const verify = await apiRequest<{ token: string }>(config.gatewayBaseUrl, "/auth/otp/verify", {
    method: "POST",
    json: { identifier: phone, otp: send.body.otp },
  });
  if (verify.status !== 200) {
    throw new Error(`failed to verify OTP for a fresh test user (status ${verify.status})`);
  }

  const userId = decodeJwtSub(verify.body.token);
  return { userId, token: verify.body.token, phone };
}

function decodeJwtSub(token: string): string {
  const payload = token.split(".")[1];
  const json = Buffer.from(payload, "base64url").toString("utf-8");
  return (JSON.parse(json) as { sub: string }).sub;
}

// grants eligibility directly via the internal-token endpoints -- there's no public path to
// "gain 300 minutes resolved", same as every manual live-verification pass in this project has
// had to do
export async function grantMinutesResolved(userId: string, minutes: number): Promise<void> {
  const res = await apiRequest(config.userServiceUrl, `/internal/users/${userId}/stats/increment-minutes-resolved`, {
    method: "POST",
    headers: { "x-internal-service-token": config.internalServiceToken },
    json: { minutes },
  });
  if (res.status !== 200) throw new Error(`failed to grant minutes resolved (status ${res.status})`);
}

export async function grantMinutesListener(userId: string, minutes: number): Promise<void> {
  const res = await apiRequest(config.userServiceUrl, `/internal/users/${userId}/stats/increment-minutes-listener`, {
    method: "POST",
    headers: { "x-internal-service-token": config.internalServiceToken },
    json: { minutes },
  });
  if (res.status !== 200) throw new Error(`failed to grant minutes listener (status ${res.status})`);
}

export async function grantRating(userId: string, rating: number): Promise<void> {
  const res = await apiRequest(config.userServiceUrl, `/internal/users/${userId}/stats/record-rating`, {
    method: "POST",
    headers: { "x-internal-service-token": config.internalServiceToken },
    json: { rating },
  });
  if (res.status !== 200) throw new Error(`failed to grant a rating (status ${res.status})`);
}

export function authHeader(user: TestUser): Record<string, string> {
  return { Authorization: `Bearer ${user.token}` };
}

interface ExpertiseTypeOption {
  levels: { id: string }[];
}

let cachedExpertiseLevelId: string | undefined;

// doubt creation requires at least one real expertiseLevelId -- there's no "any level" sentinel,
// so every doubt-creating test needs a genuine one from the live taxonomy
export async function anyExpertiseLevelId(): Promise<string> {
  if (cachedExpertiseLevelId) return cachedExpertiseLevelId;
  const res = await apiRequest<ExpertiseTypeOption[]>(config.gatewayBaseUrl, "/expertise-options");
  const level = res.body.flatMap((t) => t.levels)[0];
  if (!level) throw new Error("no expertise levels found in the live taxonomy -- can't create a test doubt");
  cachedExpertiseLevelId = level.id;
  return level.id;
}
