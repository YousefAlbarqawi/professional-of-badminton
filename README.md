# Professional of Badminton

Booking and matchmaking app for the Professional of Badminton academy in Amman. Players book group sessions, pay by cash or CliQ, and join a waitlist when a session is full. Coaches build the court lineup for each session from inside the app.

It runs on Android (shipped as an APK from the site in `docs/`, not the Play Store) and iOS, in English and Arabic.

## Stack

- Expo 57, React Native 0.86, TypeScript in strict mode
- Supabase for Postgres, auth, storage, edge functions and `pg_cron`
- TanStack Query for every server read, react-hook-form with zod for forms
- i18next with full English and Arabic string files and right to left layout
- Jest for unit and integration tests, GitHub Actions for CI

## How it is put together

```
src/
  app/          navigators (auth, player, admin) and the root switch between them
  features/     one folder per domain: bookings, sessions, payments, subscriptions,
                matchmaking, reports, announcements, notifications, players, auth
  screens/      screens, which only talk to feature hooks
  components/   shared UI and domain cards
  lib/          money, time and the Supabase client
supabase/
  migrations/   41 ordered SQL migrations: schema, RLS, RPCs, cron jobs
  functions/    edge functions: send-push, delete-account, purge-payment-proofs
  tests/        integration tests that run against a local Supabase
```

Screens never call Supabase directly. Each feature has a `queries.ts` and `mutations.ts`, and the screen uses those hooks. That keeps caching and invalidation in one place per domain.

## Decisions worth explaining

**The database is the security boundary.** Every table has Row Level Security, and anything that touches more than one table goes through a `SECURITY DEFINER` RPC. The client can hide a button but it is never what stops a player from doing something.

**Booking cannot oversell.** `create_booking` (migration 0021) locks the session row with `SELECT ... FOR UPDATE` before it counts the taken spots, so two players tapping the last spot at the same time are serialized and one of them gets `session_full`. The CliQ path is split in two: `prepare_cliq_booking` checks every rule up front, the player uploads a payment proof, then `create_cliq_booking` runs the same rules again under the lock, because the last spot can go while the photo is uploading.

**Money is integer fils.** 1 JD is 1000 fils and no amount is ever a float. All the math goes through `src/lib/money.ts`.

**Time is always Asia/Amman.** Business logic never calls `new Date()` directly. It uses helpers in `src/lib/time.ts`, and the database has its own `amman_today()` so the server and the phone agree on what "today" means.

**Push notifications go through an outbox.** Events write rows to `push_jobs` with the audience fixed at enqueue time, and the `send-push` edge function only drains those rows. A signed-in client can trigger a send but it cannot decide who gets what. `push_deliveries` maps each Expo ticket back to its token, so dead tokens can be removed when the receipt comes back minutes later.

**Scheduled work runs in Postgres.** `pg_cron` advances session states every 5 minutes and generates upcoming sessions from templates every night.

## The matchmaking engine

`src/features/matchmaking/engine.ts` is plain TypeScript with no React and no Supabase in it. For each rotation it picks who plays and who sits out, deals players onto courts using the rotation's rule (odd rotations group similar levels, even ones mix them), then hill climbs by swapping players until the score in `scoring.ts` stops improving or a time budget runs out.

The score is a sum of penalties: level gaps, repeated partners, repeated opponents, broken pairing rules set by the coach. A partnership nobody has played yet this session gets a small reward. The random source is a seeded mulberry32 generator, so the same input and seed always produce the same board. The coach sees a stable lineup between visits, and the test fixtures are deterministic.

The court board is the one screen that does not mirror in Arabic. Court 1 stays on the left because the coach reads it against the real hall.

## Running it locally

```bash
npm ci
cp .env.example .env          # fill in your Supabase URL and anon key
npx supabase start            # local Postgres, auth and storage
npx supabase db reset         # runs every migration plus seed.sql
npx expo start
```

## Checks

```bash
npm run typecheck
npm run lint
npm test                                          # unit tests
npx jest -c jest.integration.config.js           # needs local Supabase running
```

CI runs typecheck, lint, format check, the test suite and a parity check that every key in `en.json` also exists in `ar.json`.

## Build and release

See `RELEASING.md` for OTA updates through EAS and building the APK.
