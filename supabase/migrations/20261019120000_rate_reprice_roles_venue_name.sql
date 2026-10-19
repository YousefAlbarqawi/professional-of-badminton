-- ─────────────────────────────────────────────────────────
-- Three fixes from the October field notes.
--
-- 1. A custom rate set after a player has already booked never reached that
--    booking: expected_fils is snapshotted at booking time, so the player
--    and the coach both kept seeing the list price (6 JD). A rate change now
--    reprices the player's bookings on sessions that have not started:
--      - cash or CliQ with nothing paid yet: the expected amount moves;
--      - cash recorded as paid in full (what adding a player with cash does
--        automatically): the expected and paid amounts move together.
--    Partial, waived, credit and free bookings, and anything on a session
--    that has started, keep their snapshot. A7 (a *session* price change
--    never rewrites bookings) is unchanged: this is the player's own rate.
--
-- 2. Role changes are coach-only. The coach can now promote a player to
--    admin or to assistant coach; before this an admin could hand out the
--    admin role through profiles_update_staff.
--
-- 3. The Khalda venue's Arabic name.
-- ─────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION reprice_open_bookings_on_rate_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
BEGIN
  WITH priced AS (
    SELECT b.id,
           (b.payment_status = 'paid') AS was_paid_in_full,
           COALESCE(
             CASE WHEN s.session_type = 'standard'
                  THEN NEW.custom_rate_standard_fils
                  ELSE NEW.custom_rate_extended_fils END,
             s.price_fils) AS new_fils
    FROM bookings b
    JOIN session_instances s ON s.id = b.session_id
    WHERE b.player_id = NEW.id
      AND b.attendee_kind = 'player'
      AND b.status = 'confirmed'
      AND b.credit_txn_id IS NULL
      AND s.status = 'scheduled'
      AND s.starts_at > now()
      AND (
        (b.payment_method IN ('cash', 'cliq')
           AND b.payment_status = 'unpaid' AND b.paid_fils = 0)
        OR (b.payment_method = 'cash'
           AND b.payment_status = 'paid' AND b.paid_fils = b.expected_fils)
      )
  )
  UPDATE bookings b
  SET expected_fils = p.new_fils,
      paid_fils = CASE WHEN p.was_paid_in_full THEN p.new_fils ELSE b.paid_fils END
  FROM priced p
  WHERE b.id = p.id;
  RETURN NEW;
END; $$;

REVOKE EXECUTE ON FUNCTION reprice_open_bookings_on_rate_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_reprice_on_rate_change
AFTER UPDATE OF custom_rate_standard_fils, custom_rate_extended_fils ON profiles
FOR EACH ROW
WHEN (OLD.custom_rate_standard_fils IS DISTINCT FROM NEW.custom_rate_standard_fils
   OR OLD.custom_rate_extended_fils IS DISTINCT FROM NEW.custom_rate_extended_fils)
EXECUTE FUNCTION reprice_open_bookings_on_rate_change();

CREATE OR REPLACE FUNCTION guard_profile_privileged_fields()
RETURNS trigger LANGUAGE plpgsql
SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT is_staff() THEN
    IF NEW.role <> OLD.role
       OR NEW.visibility <> OLD.visibility
       OR NEW.tier IS DISTINCT FROM OLD.tier
       OR NEW.custom_rate_standard_fils IS DISTINCT FROM OLD.custom_rate_standard_fils
       OR NEW.custom_rate_extended_fils IS DISTINCT FROM OLD.custom_rate_extended_fils
    THEN
      RAISE EXCEPTION 'not_authorized_to_change_privileged_fields';
    END IF;
  END IF;
  IF NEW.role = 'coach' AND OLD.role <> 'coach' AND NOT is_coach() THEN
    RAISE EXCEPTION 'only_coach_can_create_coach';
  END IF;
  -- auth.uid() is null for the service role and migrations, which may still
  -- set roles directly.
  IF NEW.role <> OLD.role AND auth.uid() IS NOT NULL AND NOT is_coach() THEN
    RAISE EXCEPTION 'only_coach_can_create_coach';
  END IF;
  RETURN NEW;
END; $$;

UPDATE venues
SET name_ar = 'المدارس المستقلة الدولية'
WHERE name_en = 'International Independent Schools';
