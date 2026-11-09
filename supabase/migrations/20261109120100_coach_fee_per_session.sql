-- D76 revised again. The night's coach total used to be divided evenly across
-- every session that night, so a session could show a figure no coach was paid:
-- two coaches on the first session and one of them on the second came out at
-- 12.5 JD each.
--
-- Each coach is now worked out on his own. One session that night is the daily
-- fee, charged to that session. Two or more is the two-session fee, divided
-- across only the sessions he worked. A session's coach fee is the sum of its
-- own coaches, so two coaches on one session are 20 JD, and the same two on
-- both sessions of a night are 15 JD a session and 30 JD for the night.
--
-- Sessions already confirmed or locked keep their snapshot, as before.

CREATE OR REPLACE FUNCTION recompute_night_costs(p_venue_id uuid, p_session_date date)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  v_parts      integer;
  v_court_cost integer;
  v_daily_fee  integer;
  v_two_fee    integer;
BEGIN
  SELECT count(*)::integer INTO v_parts
  FROM session_instances
  WHERE venue_id = p_venue_id
    AND session_date = p_session_date
    AND status <> 'cancelled';

  -- Every session that night is cancelled. Nothing left to divide anything
  -- across, and a cancelled session keeps whatever snapshot it had.
  IF v_parts = 0 THEN
    RETURN;
  END IF;

  SELECT nc.court_cost_fils INTO v_court_cost
  FROM venue_night_costs nc
  WHERE nc.venue_id = p_venue_id
    AND nc.weekday = EXTRACT(DOW FROM p_session_date)::integer
    AND nc.effective_from <= p_session_date
    AND (nc.effective_to IS NULL OR nc.effective_to > p_session_date)
  ORDER BY nc.effective_from DESC
  LIMIT 1;
  v_court_cost := COALESCE(v_court_cost, 0);

  SELECT cf.daily_fee_fils, COALESCE(cf.two_session_fee_fils, cf.daily_fee_fils)
    INTO v_daily_fee, v_two_fee
  FROM coach_fee_rates cf
  WHERE cf.effective_from <= p_session_date
    AND (cf.effective_to IS NULL OR cf.effective_to > p_session_date)
  ORDER BY cf.effective_from DESC
  LIMIT 1;

  -- Coach rows first: the session totals below are summed from them.
  WITH per_coach AS (
    SELECT sc.id,
           row_number() OVER (PARTITION BY sc.coach_id ORDER BY si.starts_at, si.id) AS rn,
           count(*)     OVER (PARTITION BY sc.coach_id) AS sessions
    FROM session_coaches sc
    JOIN session_instances si ON si.id = sc.session_id
    WHERE si.venue_id = p_venue_id
      AND si.session_date = p_session_date
      AND si.status <> 'cancelled'
  )
  UPDATE session_coaches sc
  SET fee_share_fils = split_share(
        CASE WHEN per_coach.sessions >= 2 THEN COALESCE(v_two_fee, 0)
             ELSE COALESCE(v_daily_fee, 0) END,
        per_coach.sessions::integer,
        per_coach.rn::integer)
  FROM per_coach, session_instances si
  WHERE per_coach.id = sc.id
    AND si.id = sc.session_id
    AND si.status IN ('scheduled', 'in_progress', 'pending_review');

  WITH ordered AS (
    SELECT si.id,
           row_number() OVER (ORDER BY si.starts_at, si.id) AS rn,
           COALESCE((
             SELECT cc.water_cost_fils
             FROM consumable_costs cc
             WHERE cc.session_type = si.session_type
               AND cc.effective_from <= si.session_date
               AND (cc.effective_to IS NULL OR cc.effective_to > si.session_date)
             ORDER BY cc.effective_from DESC
             LIMIT 1
           ), 0) AS water_fils,
           COALESCE((
             SELECT count(*)::integer FROM session_coaches sc WHERE sc.session_id = si.id
           ), 0) AS coach_count,
           COALESCE((
             SELECT sum(sc.fee_share_fils)::integer FROM session_coaches sc WHERE sc.session_id = si.id
           ), 0) AS coach_fee
    FROM session_instances si
    WHERE si.venue_id = p_venue_id
      AND si.session_date = p_session_date
      AND si.status <> 'cancelled'
  )
  UPDATE session_instances si
  SET court_cost_share_fils = split_share(v_court_cost, v_parts, ordered.rn::integer),
      coach_fee_share_fils  = ordered.coach_fee,
      water_cost_fils       = ordered.water_fils,
      assistant_coach_count = ordered.coach_count
  FROM ordered
  WHERE ordered.id = si.id
    AND si.status IN ('scheduled', 'in_progress', 'pending_review');
END;
$$;

-- Bring every night that can still change onto the new rule.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT DISTINCT venue_id, session_date FROM session_instances
    WHERE status IN ('scheduled', 'in_progress', 'pending_review')
  LOOP
    PERFORM recompute_night_costs(r.venue_id, r.session_date);
  END LOOP;
END;
$$;
