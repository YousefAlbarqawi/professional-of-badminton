-- D76 revised. An assistant coach is paid per night, per venue, by how many
-- sessions he works that night: one session (standard or extended) is the
-- daily fee, 10 JD; two or more is `two_session_fee_fils`, 15 JD, rather than
-- the single daily fee the night was charged before.
--
-- Sessions already confirmed or locked keep their snapshot: recompute_night_costs
-- only rewrites scheduled, in-progress and pending-review sessions.

ALTER TABLE coach_fee_rates
  ADD COLUMN two_session_fee_fils integer CHECK (two_session_fee_fils >= 0);

COMMENT ON COLUMN coach_fee_rates.two_session_fee_fils IS
  'What one assistant coach is paid for working two or more sessions the same night. NULL falls back to daily_fee_fils.';

UPDATE coach_fee_rates SET two_session_fee_fils = 15000 WHERE effective_to IS NULL;

CREATE OR REPLACE FUNCTION recompute_night_costs(p_venue_id uuid, p_session_date date)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp AS $$
DECLARE
  v_parts       integer;
  v_court_cost  integer;
  v_daily_fee   integer;
  v_two_fee     integer;
  v_coach_total integer;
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

  -- D76 revised: each coach is paid once for the night, at the daily fee for
  -- one session and the two-session fee for two or more.
  SELECT COALESCE(SUM(CASE WHEN per_coach.sessions >= 2
                           THEN COALESCE(v_two_fee, 0)
                           ELSE COALESCE(v_daily_fee, 0) END), 0)::integer
    INTO v_coach_total
  FROM (
    SELECT sc.coach_id, count(DISTINCT sc.session_id) AS sessions
    FROM session_coaches sc
    JOIN session_instances si ON si.id = sc.session_id
    WHERE si.venue_id = p_venue_id
      AND si.session_date = p_session_date
      AND si.status <> 'cancelled'
    GROUP BY sc.coach_id
  ) per_coach;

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
           ), 0) AS coach_count
    FROM session_instances si
    WHERE si.venue_id = p_venue_id
      AND si.session_date = p_session_date
      AND si.status <> 'cancelled'
  )
  UPDATE session_instances si
  SET court_cost_share_fils = split_share(v_court_cost,  v_parts, ordered.rn::integer),
      coach_fee_share_fils  = split_share(v_coach_total, v_parts, ordered.rn::integer),
      water_cost_fils       = ordered.water_fils,
      assistant_coach_count = ordered.coach_count
  FROM ordered
  WHERE ordered.id = si.id
    AND si.status IN ('scheduled', 'in_progress', 'pending_review');

  -- A second session changes the first one's share too, so every coach row on
  -- the night is re-split, not only the session that was just edited. Reports
  -- sum these for the unpaid coach fees.
  WITH ordered AS (
    SELECT sc.id, sc.session_id,
           row_number() OVER (PARTITION BY sc.session_id ORDER BY sc.created_at, sc.id) AS rn,
           count(*)     OVER (PARTITION BY sc.session_id) AS n
    FROM session_coaches sc
    JOIN session_instances si ON si.id = sc.session_id
    WHERE si.venue_id = p_venue_id
      AND si.session_date = p_session_date
      AND si.status IN ('scheduled', 'in_progress', 'pending_review')
  )
  UPDATE session_coaches sc
  SET fee_share_fils = split_share(si.coach_fee_share_fils, ordered.n::integer, ordered.rn::integer)
  FROM ordered, session_instances si
  WHERE ordered.id = sc.id AND si.id = ordered.session_id;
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
