-- ─────────────────────────────────────────────────────────
-- Two field fixes from October 2026.
--
-- 1. The attendee list showed `tier_snapshot`, which is copied at booking time.
--    A player whose tier the coach set after he booked showed no tier at all to
--    level 1 and level 2 viewers, and a re-tiered player showed the old one.
--    The list now reads the profile's current tier, falling back to the
--    snapshot and then to a guest's tier.
--
-- 2. A third push kind: the coach is told when a player cancels. This revisits
--    D70 at the academy's request. The enum value is added here, alone,
--    because Postgres will not let a transaction use an enum value it added;
--    the function that enqueues it is in the next migration.
-- ─────────────────────────────────────────────────────────

ALTER TYPE push_job_kind ADD VALUE IF NOT EXISTS 'booking_cancelled';

CREATE OR REPLACE FUNCTION get_session_attendees(p_session_id uuid)
RETURNS TABLE (
  booking_id uuid,
  display_name text,
  tier tier,
  is_self boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  v_level visibility_level;
  v_staff boolean;
BEGIN
  SELECT auth_visibility(), is_staff() INTO v_level, v_staff;

  IF v_staff OR v_level = 'level_2' THEN
    RETURN QUERY
      SELECT b.id,
             COALESCE(p.first_name||' '||p.last_name, b.guest_name),
             COALESCE(p.tier, b.tier_snapshot, b.guest_tier),
             (b.player_id = auth.uid())
      FROM bookings b
      LEFT JOIN profiles p ON p.id = b.player_id
      WHERE b.session_id = p_session_id AND b.status = 'confirmed'
      ORDER BY b.booked_at;

  ELSIF v_level = 'level_1' THEN
    RETURN QUERY
      SELECT b.id,
             NULL::text,
             COALESCE(p.tier, b.tier_snapshot, b.guest_tier),
             (b.player_id = auth.uid())
      FROM bookings b
      LEFT JOIN profiles p ON p.id = b.player_id
      WHERE b.session_id = p_session_id AND b.status = 'confirmed'
      ORDER BY b.booked_at;

  ELSE
    -- level_0, and any caller with no profile at all: nothing but his own row
    RETURN QUERY
      SELECT b.id, NULL::text, NULL::tier, true
      FROM bookings b
      WHERE b.session_id = p_session_id
        AND b.status = 'confirmed'
        AND b.player_id = auth.uid();
  END IF;
END;
$$;
