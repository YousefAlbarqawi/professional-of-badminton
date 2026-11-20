-- The head coach joins a session himself, in one tap.
--
-- He used to add himself as a guest, typing his name and tier every time.
-- This adds him as a coach attendee: a court slot, nothing to pay, his own
-- tier (A+ if his profile has none).
--
-- Unlike admin_add_coach there is no session_coaches row. That table carries
-- the per-session coaching fee (D76), and the head coach playing is not an
-- expense. admin_remove_booking already copes with a coach booking that has
-- no fee row: its DELETE simply matches nothing.

CREATE OR REPLACE FUNCTION coach_join_session(p_session_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  v_me         profiles;
  v_booking_id uuid;
BEGIN
  IF NOT is_coach() THEN RAISE EXCEPTION 'not_authorized'; END IF;

  PERFORM assert_session_addable(p_session_id);

  SELECT * INTO v_me FROM profiles WHERE id = auth.uid();

  IF EXISTS (SELECT 1 FROM bookings
             WHERE session_id = p_session_id
               AND player_id = auth.uid() AND status = 'confirmed') THEN
    RAISE EXCEPTION 'already_booked';
  END IF;

  INSERT INTO bookings (session_id, attendee_kind, player_id, tier_snapshot,
                        payment_method, payment_status, expected_fils, paid_fils,
                        is_coach_slot, source, created_by)
  VALUES (p_session_id, 'coach', auth.uid(), COALESCE(v_me.tier, 'A+'),
          'free', 'waived', 0, 0,
          true, 'admin_added', auth.uid())
  RETURNING id INTO v_booking_id;

  PERFORM mark_lineup_stale(p_session_id);
  RETURN v_booking_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION coach_join_session(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION coach_join_session(uuid) TO authenticated;
