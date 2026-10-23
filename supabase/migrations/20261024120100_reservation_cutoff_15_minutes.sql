-- D21 and D28 move from one hour to fifteen minutes: reservations, and the
-- waitlist push that offers a freed spot, now close 15 minutes before start.
-- Both functions are otherwise unchanged from 0025 and 0035.

CREATE OR REPLACE FUNCTION assert_can_book(p_session_id uuid)
RETURNS session_instances
LANGUAGE plpgsql
SET search_path = public, pg_temp AS $$
DECLARE
  v_session session_instances;
  v_player  profiles;
  v_taken   integer;
BEGIN
  -- 9.1 rule 1
  SELECT * INTO v_session FROM session_instances
    WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'session_not_found'; END IF;

  -- 9.1 rule 2
  IF v_session.status <> 'scheduled' THEN RAISE EXCEPTION 'session_not_open'; END IF;

  -- 9.1 rule 3. D20: a rolling 5 days from today, inclusive of today. A31:
  -- amman_today() rather than current_date, which is UTC's today.
  IF v_session.session_date > amman_today() + 4 THEN
    RAISE EXCEPTION 'outside_booking_window';
  END IF;

  -- 9.1 rule 4. D21, and 5.1's rule that the server is the authority on time.
  IF now() > v_session.starts_at - interval '15 minutes' THEN
    RAISE EXCEPTION 'booking_window_closed';
  END IF;

  -- 9.1 rule 5. D12 and A10.
  IF NOT EXISTS (SELECT 1 FROM auth.users
                 WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'email_not_confirmed';
  END IF;

  -- 9.1 rule 6. A1: a deleted account is anonymised, so the row survives and
  -- deleted_at is what says what it is.
  SELECT * INTO v_player FROM profiles WHERE id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'account_deleted'; END IF;
  IF v_player.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'account_deleted'; END IF;

  -- 9.1 rule 7, before rule 8 deliberately: rebooking a full session he is
  -- already in should tell him he is already in it. A38.
  IF EXISTS (SELECT 1 FROM bookings
             WHERE session_id = p_session_id
               AND player_id = auth.uid() AND status = 'confirmed') THEN
    RAISE EXCEPTION 'already_booked';
  END IF;

  -- 9.1 rule 8. D30, and 5.4: cancelled bookings do not count; guest, coach
  -- and assistant coach bookings do.
  SELECT COUNT(*) INTO v_taken FROM bookings
    WHERE session_id = p_session_id AND status = 'confirmed';
  IF v_taken >= v_session.capacity THEN RAISE EXCEPTION 'session_full'; END IF;

  RETURN v_session;
END;
$$;

CREATE OR REPLACE FUNCTION notify_waitlist(p_session_id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  v_session    session_instances;
  v_venue      venues;
  v_taken      integer;
  v_recipients uuid[];
BEGIN
  SELECT * INTO v_session FROM session_instances WHERE id = p_session_id;
  IF NOT FOUND THEN RETURN 0; END IF;

  -- Step 1. D28. Before anything else is read.
  IF now() > v_session.starts_at - interval '15 minutes' THEN RETURN 0; END IF;

  -- A cancelled session has no spot to offer either.
  IF v_session.status <> 'scheduled' THEN RETURN 0; END IF;

  -- Step 2
  SELECT COUNT(*) INTO v_taken FROM bookings
    WHERE session_id = p_session_id AND status = 'confirmed';
  IF v_taken >= v_session.capacity THEN RETURN 0; END IF;

  -- Steps 3 and 5. No ordering: D27 says everyone is notified at once and the
  -- first to press reserve wins.
  WITH stamped AS (
    UPDATE waitlist_entries
    SET notified_at = now()
    WHERE session_id = p_session_id
      AND left_at IS NULL
    RETURNING player_id
  )
  SELECT array_agg(player_id) INTO v_recipients FROM stamped;

  IF v_recipients IS NULL OR cardinality(v_recipients) = 0 THEN RETURN 0; END IF;

  -- Step 4
  SELECT * INTO v_venue FROM venues WHERE id = v_session.venue_id;

  PERFORM enqueue_push_job(
    'waitlist_spot', p_session_id, NULL, v_recipients,
    jsonb_build_object(
      'venueEn',  COALESCE(v_venue.name_en, ''),
      'venueAr',  COALESCE(v_venue.name_ar, ''),
      'startsAt', to_char(v_session.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
    )
  );

  RETURN cardinality(v_recipients);
END;
$$;
