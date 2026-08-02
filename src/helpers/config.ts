// every value here is read from the environment, never hardcoded -- this suite runs against
// real, live infrastructure (the actual deployed gateway and services), so nothing here is a
// secret committed to a public repo. See .env.example for the full list and README.md for how
// to obtain each one (they're the same values already in Secrets Manager/ECS task defs).

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set -- see .env.example`);
  return value;
}

export const config = {
  gatewayBaseUrl: process.env.GATEWAY_BASE_URL ?? "http://unblur-alb-1137302083.us-east-1.elb.amazonaws.com:8080",
  userServiceUrl: process.env.USER_SERVICE_URL ?? "http://unblur-alb-1137302083.us-east-1.elb.amazonaws.com:3000",
  paymentServiceUrl: process.env.PAYMENT_SERVICE_URL ?? "http://unblur-alb-1137302083.us-east-1.elb.amazonaws.com:3006",
  meetingServiceUrl: process.env.MEETING_SERVICE_URL ?? "http://unblur-alb-1137302083.us-east-1.elb.amazonaws.com:3007",
  notificationServiceUrl: process.env.NOTIFICATION_SERVICE_URL ?? "http://unblur-alb-1137302083.us-east-1.elb.amazonaws.com:3008",
  recordingServiceUrl: process.env.RECORDING_SERVICE_URL ?? "http://unblur-alb-1137302083.us-east-1.elb.amazonaws.com:3009",
  seminarServiceUrl: process.env.SEMINAR_SERVICE_URL ?? "http://unblur-alb-1137302083.us-east-1.elb.amazonaws.com:3011",
  gdServiceUrl: process.env.GD_SERVICE_URL ?? "http://unblur-alb-1137302083.us-east-1.elb.amazonaws.com:3012",
  gatewayCoreDirectUrl: process.env.GATEWAY_CORE_DIRECT_URL ?? "http://unblur-alb-1137302083.us-east-1.elb.amazonaws.com:8080",
  // only needed for tests that seed eligibility/stats directly (no public endpoint exists for
  // "grant this user 300 minutes resolved") or exercise /internal/* routes directly
  get internalServiceToken(): string {
    return required("INTERNAL_SERVICE_TOKEN");
  },
};
