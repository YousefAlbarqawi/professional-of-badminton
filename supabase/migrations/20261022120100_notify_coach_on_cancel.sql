-- ─────────────────────────────────────────────────────────
-- cancel_own_booking, replacing 0023's version
--
-- Unchanged except for the end: after the waitlist is told, every coach is
-- sent a `booking_cancelled` push naming the player and the new count. Only a
-- player's own cancellation sends it; the coach removing someone does not
-- notify the coach.
-- ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION cancel_own_booking(p_booking_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  v_booking bookings;
  v_session session_instances;
  v_sub_id  uuid;
  v_venue   venues;
  v_name    text;
  v_taken   integer;
  v_coaches uuid[];
BEGIN
  SELECT * INTO v_booking FROM bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'session_not_found'; END IF;

  -- Rule 1. RLS already hides other people's bookings from a player's reads,
  -- but this is a security definer function and reads past RLS, so the check
  -- has to be made here in as many words.
  IF v_booking.player_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'not_your_booking';
  END IF;

  -- Rule 2
  IF v_booking.status <> 'confirmed' THEN RAISE EXCEPTION 'already_cancelled'; END IF;

  SELECT * INTO v_session FROM session_instances
    WHERE id = v_booking.session_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'session_not_found'; END IF;

  -- Rule 3
  IF now() > v_session.starts_at - interval '3 hours' THEN
    RAISE EXCEPTION 'cancellation_window_closed';
  END IF;

  UPDATE bookings
  SET status       = 'cancelled_by_player',
      cancelled_at = now(),
      cancelled_by = auth.uid()
  WHERE id = p_booking_id;

  -- 9.3, credit column, left cell: +1 returned, reason booking_refund.
  IF v_booking.payment_method = 'credit' AND v_booking.credit_txn_id IS NOT NULL THEN
    SELECT subscription_id INTO v_sub_id
    FROM credit_transactions WHERE id = v_booking.credit_txn_id;

    INSERT INTO credit_transactions
      (subscription_id, player_id, delta, reason, booking_id, created_by)
    VALUES (v_sub_id, v_booking.player_id, 1, 'booking_refund', p_booking_id, auth.uid());
  END IF;

  -- A spot just opened. Whether anybody hears about it is D28's decision, not
  -- this function's.
  PERFORM notify_waitlist(v_booking.session_id);
  PERFORM mark_lineup_stale(v_booking.session_id);

  -- The coach hears who left and how many are still in.
  SELECT array_agg(id) INTO v_coaches FROM profiles WHERE role = 'coach';
  IF v_coaches IS NOT NULL THEN
    SELECT first_name||' '||last_name INTO v_name FROM profiles WHERE id = v_booking.player_id;
    SELECT COUNT(*) INTO v_taken FROM bookings
      WHERE session_id = v_booking.session_id AND status = 'confirmed';
    SELECT * INTO v_venue FROM venues WHERE id = v_session.venue_id;

    PERFORM enqueue_push_job(
      'booking_cancelled', v_booking.session_id, NULL, v_coaches,
      jsonb_build_object(
        'name',     COALESCE(v_name, ''),
        'count',    v_taken::text,
        'capacity', v_session.capacity::text,
        'venueEn',  COALESCE(v_venue.name_en, ''),
        'venueAr',  COALESCE(v_venue.name_ar, ''),
        'startsAt', to_char(v_session.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      )
    );
  END IF;
END;
$$;
