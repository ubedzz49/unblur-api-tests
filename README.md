# unblur-api-tests

A real, live integration test suite covering the whole Unblur system -- every request in this
repo hits the actual deployed gateway and backend services (the same ones the real app talks
to), never a mock. This is deliberately separate from each service's own unit tests (which use
fakes/in-memory repositories); this repo exists to catch the class of bug that only shows up
when services actually talk to each other over the network -- exactly the kind of bug several
live-verification passes across this project's version history have caught (a DB `CHECK`
constraint the app-layer validation didn't know about, a payment `referenceId` that had to be a
real UUID, a room-type allow-list one service didn't know the other needed).

## What's covered

- `auth.test.ts` -- phone-OTP login, wrong-OTP rejection, unauthenticated-request rejection.
- `profile-and-feed.test.ts` -- profile/stats read and update, doubt creation and listing.
- `resolution-and-payment.test.ts` -- the full 1-on-1 flow: request → accept → sandbox payment
  confirm, including the real 90/10 fee split.
- `seminar.test.ts` -- eligibility gating, the full register → pay → join-url → complete flow,
  a real Daily.co room.
- `gd.test.ts` -- eligibility gating, organizer-pay-first creation, join+pay, completion, the
  vote-after-completion → tally-points flow (this project's own real design bug, see
  `ARCHITECTURE_DECISIONS.md` -- this suite is what should catch a regression of it).
- `notifications.test.ts` -- unread count, mark-as-read.
- `admin-and-ops.test.ts` -- every admin-gated route rejects a non-admin user; every backend
  service's `/internal/log-level` GET/POST; the gateway's `/internal/metrics` and
  `/internal/routes`.

Not covered yet (see `KNOWN_GAPS.md` in the docs folder, not this repo): real admin/superadmin
login (blocked on not having the plaintext admin password, only its bcrypt hash, in this
environment), GD's live Socket.IO speaking mechanics (this suite only exercises the REST
surface, completing a GD with zero recorded speaking time), recording/complaint flows (would
need a real Daily recording to exist, which needs a real multi-participant call).

## Running it

This suite runs against **real, live infrastructure** and creates **real (though sandboxed)
data** every run -- every test user is a genuinely new account created via the real OTP flow,
never a shared fixture. It's expensive/slow-ish (network calls to a real gateway) and, unlike
most test suites, its side effects are real Postgres rows.

```bash
npm install
cp .env.example .env   # fill in INTERNAL_SERVICE_TOKEN (see below)
npm run test:integration
```

`INTERNAL_SERVICE_TOKEN` is the same shared secret every backend service already uses for
service-to-service calls (Secrets Manager: `unblur/internal-service-token`) -- needed here to
seed eligibility (there's no public "gain 300 minutes resolved" endpoint, same limitation every
manual live-verification pass in this project has had) and to call a few `/internal/*` routes
directly. Never commit a real value for it.

## CI

`ci.yml` runs on every push/PR but only does `npm run build` (typecheck) -- it deliberately
does **not** run the live integration suite automatically. Hammering real production
infrastructure with a fresh set of test users on every single push (including unrelated ones)
is not something to do by default; see the coding-standards skill's guidance on shared-infra
caution. `integration.yml` is `workflow_dispatch`-only (manually triggered) and needs
`INTERNAL_SERVICE_TOKEN` added as a repository secret first -- this was deliberately left for a
human to add rather than set by this repo's own scaffolding, since it's a live production
credential.
