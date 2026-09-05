-- ─────────────────────────────────────────────────────────
-- Public session browsing
-- BUILD-SPEC section 7.3, amended. App Store guideline 5.1.1(v).
--
-- ── Why this exists ───────────────────────────────────────
-- 0012 scoped every policy TO authenticated, so the anonymous role read
-- nothing anywhere. That was the first of the phase 1 security assertions and
-- it was deliberate. App Review rejected version 1.0 under guideline
-- 5.1.1(v) — "the app requires users to register or log in to access features
-- that are not account based" — and the schedule is the feature they mean: what
-- the academy is running, where, when, and for how much is a catalogue, not a
-- member's private data.
--
-- So the assertion is narrowed rather than abandoned. It now reads: the
-- anonymous role can read the same five day window of sessions a signed-in
-- player sees, and nothing else anywhere.
--
-- ── What anon may read after this ─────────────────────────
--   venues                      active rows only
--   session_instances           today .. today + 4, excluding cancelled
--   v_public_session_occupancy  three integers per session in that window
--
-- ── What anon still cannot read ───────────────────────────
-- profiles, bookings, waitlist_entries, payment_proofs, balance_entries,
-- packages, player_subscriptions, credit_transactions, session_coaches,
-- announcements, device_tokens, audit_log, every cost and staff table, every
-- report view, and get_session_attendees. No name, no phone number, no money
-- owed and no attendee list is reachable without a session, which is what 7.3
-- was protecting. `supabase/tests/anonymous.test.ts` proves each one.
--
-- ── Why a timestamped filename ────────────────────────────
-- Its neighbours are numbered `0001..`, and 0044 would be the next number. But
-- `20260827234041_align_migration_versions.sql` is already applied to prod,
-- and version strings sort as text: "0044" orders before "20260827234041", so
-- `db push` would see this file as older than the last applied migration and
-- refuse it. A timestamp after that one is the only version that sorts where
-- this migration actually belongs.
-- ─────────────────────────────────────────────────────────

-- ── venues ───────────────────────────────────────────────
-- The same predicate the authenticated policy uses. A guest reading the
-- schedule needs the venue name and area to make sense of a row, and both are
-- already public: they are printed on the store listing.
CREATE POLICY venues_select_anon ON venues FOR SELECT TO anon
  USING (is_active = true);

-- ── session_instances ────────────────────────────────────
-- The first disjunct of `session_instances_select_window` (0012) and nothing
-- else. The second disjunct there is A20 — a player may always read a session
-- he has a booking on — which cannot apply to somebody with no bookings and no
-- identity.
CREATE POLICY session_instances_select_anon_window ON session_instances FOR SELECT TO anon
  USING (
    status <> 'cancelled'
    AND session_date >= current_date
    AND session_date <= current_date + 4
  );

-- ── occupancy ────────────────────────────────────────────
-- `v_session_occupancy` covers every session ever run and is granted to
-- authenticated, revoked from anon (0010). A guest needs the same three
-- integers, but only for the sessions he can already see, so he gets his own
-- view with the window compiled into it rather than a grant on that one.
--
-- Deliberately a definer view, for the reason 0010 gives: a count has to be
-- computed above row access rather than through it, because nobody but staff
-- can read `bookings`. It exposes a session id and three integers. Section
-- 14.6: "the count is not private, only names and tiers are."
CREATE VIEW v_public_session_occupancy AS
SELECT si.id AS session_id,
       si.capacity,
       COUNT(b.id) FILTER (WHERE b.status = 'confirmed') AS taken,
       si.capacity - COUNT(b.id) FILTER (WHERE b.status = 'confirmed') AS remaining
FROM session_instances si
LEFT JOIN bookings b ON b.session_id = si.id
WHERE si.status <> 'cancelled'
  AND si.session_date >= current_date
  AND si.session_date <= current_date + 4
GROUP BY si.id;

REVOKE ALL ON v_public_session_occupancy FROM PUBLIC;
GRANT SELECT ON v_public_session_occupancy TO anon, authenticated;
