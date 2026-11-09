-- ─────────────────────────────────────────────────────────
-- Cancelling works again, and the two booking windows move.
--
-- 1. 20261022120100 made cancel_own_booking enqueue a `booking_cancelled` push,
--    but push_jobs' CHECK from 0034 only knew the two original kinds. The insert
--    failed, and it took the whole cancellation down with it.
-- 2. D23: a player may cancel until 1 hour before start, not 3. D26's default
--    for a coach removal follows the same boundary.
-- 3. D21 and D28: reservations, the waiting list and its push close 30 minutes
--    before start, not 15. join_waitlist still said 1 hour, which refused
--    players the screen was offering the list to.
--
-- Every function below is otherwise unchanged from its latest version.
-- ─────────────────────────────────────────────────────────

ALTER TABLE push_jobs DROP CONSTRAINT push_jobs_check;
ALTER TABLE push_jobs ADD CONSTRAINT push_jobs_check CHECK (
  (kind IN ('waitlist_spot', 'booking_cancelled') AND session_id IS NOT NULL AND announcement_id IS NULL)
  OR (kind = 'announcement' AND announcement_id IS NOT NULL AND session_id IS NULL)
);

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
  IF now() > v_session.starts_at - interval '1 hour' THEN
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

CREATE OR REPLACE FUNCTION admin_remove_booking(
  p_booking_id    uuid,
  p_return_credit boolean DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  v_booking bookings;
  v_session session_instances;
  v_return  boolean;
  v_sub_id  uuid;
BEGIN
  IF NOT is_staff() THEN RAISE EXCEPTION 'not_authorized'; END IF;

  SELECT * INTO v_booking FROM bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'session_not_found'; END IF;

  -- 5.6: settled is a reviewed booking, not a finished one, and 10.2 lists
  -- *Remove from session* among the review row actions. Both are removable.
  IF v_booking.status NOT IN ('confirmed', 'settled') THEN
    RAISE EXCEPTION 'already_cancelled';
  END IF;

  -- D39, both halves.
  v_session := assert_session_unlocked(v_booking.session_id);

  v_return := COALESCE(
    p_return_credit,
    now() <= v_session.starts_at - interval '1 hour');

  UPDATE bookings
  SET status       = 'cancelled_by_admin',
      cancelled_at = now(),
      cancelled_by = auth.uid()
  WHERE id = p_booking_id;

  IF v_return AND v_booking.payment_method = 'credit' AND v_booking.credit_txn_id IS NOT NULL THEN
    SELECT subscription_id INTO v_sub_id
    FROM credit_transactions WHERE id = v_booking.credit_txn_id;

    INSERT INTO credit_transactions
      (subscription_id, player_id, delta, reason, booking_id, created_by)
    VALUES (v_sub_id, v_booking.player_id, 1, 'booking_refund', p_booking_id, auth.uid());
  END IF;

  -- 10.3: a balance entry is created only by record_payment, and it is a debt
  -- for a place in this session. Removing the booking removes the place, so it
  -- removes the debt — 9.3 is explicit that "the app never creates a balance
  -- entry from a cancellation", and leaving one behind would do exactly that
  -- by omission. A manual entry, which carries no booking_id, is untouched.
  DELETE FROM balance_entries WHERE booking_id = p_booking_id;

  IF v_booking.attendee_kind = 'coach' THEN
    DELETE FROM session_coaches
    WHERE session_id = v_booking.session_id AND coach_id = v_booking.player_id;

    -- D76: the fee is per night, so losing a coach from one session may or may
    -- not change what the night costs. recompute_night_costs works that out.
    PERFORM recompute_night_costs(v_session.venue_id, v_session.session_date);
  END IF;

  PERFORM notify_waitlist(v_booking.session_id);
  PERFORM mark_lineup_stale(v_booking.session_id);
END;
$$;

CREATE OR REPLACE FUNCTION join_waitlist(p_session_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  v_session session_instances;
BEGIN
  SELECT * INTO v_session FROM session_instances WHERE id = p_session_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'session_not_found'; END IF;
  IF v_session.status <> 'scheduled' THEN RAISE EXCEPTION 'session_not_open'; END IF;

  IF v_session.session_date > amman_today() + 4 THEN
    RAISE EXCEPTION 'outside_booking_window';
  END IF;

  IF now() > v_session.starts_at - interval '30 minutes' THEN
    RAISE EXCEPTION 'booking_window_closed';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM auth.users
                 WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'email_not_confirmed';
  END IF;

  -- 9.5: "Joining a waitlist for a session he is already booked into is
  -- rejected with already_booked."
  IF EXISTS (SELECT 1 FROM bookings
             WHERE session_id = p_session_id
               AND player_id = auth.uid() AND status = 'confirmed') THEN
    RAISE EXCEPTION 'already_booked';
  END IF;

  INSERT INTO waitlist_entries (session_id, player_id)
  VALUES (p_session_id, auth.uid())
  ON CONFLICT (session_id, player_id) DO UPDATE
    SET left_at = NULL, joined_at = now(), notified_at = NULL;
END;
$$;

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
  IF now() > v_session.starts_at - interval '30 minutes' THEN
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
  IF now() > v_session.starts_at - interval '30 minutes' THEN RETURN 0; END IF;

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
