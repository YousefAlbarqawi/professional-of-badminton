-- Two changes from December 2026.
--
-- 1. The coach can add a registered player for free. The booking is recorded
--    the same way as a free guest: method 'free', status 'waived', 0 fils, and
--    no credit used. The new argument has a default, so older app builds that
--    call with three named arguments keep working.
--
-- 2. Coaches and assistant coaches carry a "Coach" tag in the attendee list,
--    and every viewer sees it, level 0 included. The function now returns
--    is_coach. Level 0 viewers still get no other attendees, but they do get
--    the coach rows with names, so they can see who is coaching.

DROP FUNCTION IF EXISTS admin_add_player(uuid, uuid, boolean);

CREATE FUNCTION admin_add_player(
  p_session_id uuid,
  p_player_id  uuid,
  p_use_credit boolean DEFAULT NULL,
  p_is_free    boolean DEFAULT false
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  v_session    session_instances;
  v_player     profiles;
  v_expected   integer;
  v_use_credit boolean;
  v_sub_id     uuid;
  v_booking_id uuid;
  v_txn_id     uuid;
BEGIN
  v_session := assert_session_addable(p_session_id);

  SELECT * INTO v_player FROM profiles WHERE id = p_player_id;
  IF NOT FOUND OR v_player.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'account_deleted';
  END IF;

  IF EXISTS (SELECT 1 FROM bookings
             WHERE session_id = p_session_id
               AND player_id = p_player_id AND status = 'confirmed') THEN
    RAISE EXCEPTION 'already_booked';
  END IF;

  IF p_is_free THEN
    INSERT INTO bookings (session_id, attendee_kind, player_id, tier_snapshot,
                          payment_method, payment_status, expected_fils, paid_fils,
                          source, created_by)
    VALUES (p_session_id, 'player', p_player_id, v_player.tier,
            'free', 'waived', 0, 0,
            'admin_added', auth.uid())
    RETURNING id INTO v_booking_id;

    DELETE FROM waitlist_entries WHERE session_id = p_session_id AND player_id = p_player_id;
    PERFORM mark_lineup_stale(p_session_id);
    RETURN v_booking_id;
  END IF;

  v_sub_id := pick_subscription(p_player_id);
  v_use_credit := COALESCE(p_use_credit, v_sub_id IS NOT NULL);

  IF v_use_credit AND v_sub_id IS NULL THEN
    RAISE EXCEPTION 'no_credits_available';
  END IF;

  v_expected := resolve_price(p_player_id, v_session.session_type, v_session.price_fils);

  INSERT INTO bookings (session_id, attendee_kind, player_id, tier_snapshot,
                        payment_method, payment_status, expected_fils, paid_fils,
                        source, created_by)
  VALUES (p_session_id, 'player', p_player_id, v_player.tier,
          (CASE WHEN v_use_credit THEN 'credit' ELSE 'cash' END)::payment_method,
          (CASE WHEN v_use_credit THEN 'paid'
                WHEN v_expected = 0 THEN 'waived'
                ELSE 'paid' END)::payment_status,
          CASE WHEN v_use_credit THEN 0 ELSE v_expected END,
          CASE WHEN v_use_credit THEN 0 ELSE v_expected END,
          'admin_added', auth.uid())
  RETURNING id INTO v_booking_id;

  IF v_use_credit THEN
    INSERT INTO credit_transactions (subscription_id, player_id, delta, reason, booking_id, created_by)
    VALUES (v_sub_id, p_player_id, -1, 'booking', v_booking_id, auth.uid())
    RETURNING id INTO v_txn_id;
    UPDATE bookings SET credit_txn_id = v_txn_id WHERE id = v_booking_id;
  END IF;

  DELETE FROM waitlist_entries WHERE session_id = p_session_id AND player_id = p_player_id;
  PERFORM mark_lineup_stale(p_session_id);
  RETURN v_booking_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION admin_add_player(uuid, uuid, boolean, boolean) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION admin_add_player(uuid, uuid, boolean, boolean) TO authenticated;


DROP FUNCTION IF EXISTS get_session_attendees(uuid);

CREATE FUNCTION get_session_attendees(p_session_id uuid)
RETURNS TABLE (
  booking_id uuid,
  display_name text,
  tier tier,
  is_self boolean,
  is_coach boolean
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
             (b.player_id = auth.uid()),
             (b.attendee_kind = 'coach')
      FROM bookings b
      LEFT JOIN profiles p ON p.id = b.player_id
      WHERE b.session_id = p_session_id AND b.status = 'confirmed'
      ORDER BY b.booked_at;

  ELSIF v_level = 'level_1' THEN
    RETURN QUERY
      SELECT b.id,
             CASE WHEN b.attendee_kind = 'coach'
                  THEN p.first_name||' '||p.last_name END,
             COALESCE(p.tier, b.tier_snapshot, b.guest_tier),
             (b.player_id = auth.uid()),
             (b.attendee_kind = 'coach')
      FROM bookings b
      LEFT JOIN profiles p ON p.id = b.player_id
      WHERE b.session_id = p_session_id AND b.status = 'confirmed'
      ORDER BY b.booked_at;

  ELSE
    -- level_0, and any caller with no profile: his own row and the coaches
    RETURN QUERY
      SELECT b.id,
             CASE WHEN b.attendee_kind = 'coach'
                  THEN p.first_name||' '||p.last_name END,
             CASE WHEN b.attendee_kind = 'coach'
                  THEN COALESCE(p.tier, b.tier_snapshot) END,
             COALESCE(b.player_id = auth.uid(), false),
             (b.attendee_kind = 'coach')
      FROM bookings b
      LEFT JOIN profiles p ON p.id = b.player_id
      WHERE b.session_id = p_session_id
        AND b.status = 'confirmed'
        AND (b.player_id = auth.uid() OR b.attendee_kind = 'coach')
      ORDER BY b.booked_at;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_session_attendees(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION get_session_attendees(uuid) TO authenticated;
