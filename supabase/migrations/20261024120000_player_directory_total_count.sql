-- The player list's header read "40 players" and then 69 as the coach scrolled,
-- because it counted the rows loaded so far rather than the rows that match.
-- `search_players` now returns the size of the whole filtered set on every row,
-- computed before the cursor narrows it, so every page carries the same total.
-- The return type changes, so the function is dropped and recreated.

DROP FUNCTION IF EXISTS search_players(
  text, tier, visibility_level, boolean, boolean, text, integer, tier, integer, text, uuid);

CREATE OR REPLACE FUNCTION search_players(
  p_query            text    DEFAULT NULL,
  p_tier             tier    DEFAULT NULL,
  p_visibility       visibility_level DEFAULT NULL,
  p_has_subscription boolean DEFAULT NULL,
  p_owes_money       boolean DEFAULT NULL,
  p_sort             text    DEFAULT 'name',
  p_limit            integer DEFAULT 100,
  -- The previous page's last row, in the same sort. NULL (the default) asks
  -- for the first page. Only the field `p_sort` actually needs is read.
  p_after_tier       tier    DEFAULT NULL,
  p_after_owed       integer DEFAULT NULL,
  p_after_name       text    DEFAULT NULL,
  p_after_id         uuid    DEFAULT NULL
) RETURNS TABLE (
  player_id      uuid,
  display_name   text,
  tier           tier,
  visibility     visibility_level,
  credits        integer,
  credit_expires date,
  owed_fils      integer,
  total_count    integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, extensions, pg_temp AS $$
DECLARE
  v_query text := btrim(COALESCE(p_query, ''));
  v_sort  text := COALESCE(p_sort, 'name');
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 100), 1), 500);
BEGIN
  -- D16: an admin does everything the coach does except read reports, and a
  -- player list is not a report. A14: an assistant coach is not staff and gets
  -- nothing here.
  IF NOT is_staff() THEN RAISE EXCEPTION 'not_authorized'; END IF;

  RETURN QUERY
  WITH rows AS (
    SELECT p.id,
           p.first_name || ' ' || p.last_name AS name,
           p.tier       AS player_tier,
           p.visibility AS player_visibility,
           -- 0041: the sum of every live subscription's remaining credits,
           -- read from last night's snapshot of exactly that sum rather than
           -- recomputed per row. A player with no row in the cache — brand
           -- new, or with no subscription ever — has zero, same as before.
           COALESCE(b.credits, 0)::integer AS credits,
           b.credit_expires,
           COALESCE((
             SELECT SUM(be.amount_fils)
             FROM balance_entries be
             WHERE be.player_id = p.id
           ), 0)::integer AS owed
    FROM profiles p
    LEFT JOIN player_credit_balances b ON b.player_id = p.id
    WHERE p.deleted_at IS NULL
      AND p.is_active
      -- Staff have their own routes into their own accounts (A28) and are not
      -- who the coach is looking for on this screen. An assistant coach who
      -- also plays is reached through the session he plays in (D47).
      AND p.role = 'player'
      AND (v_query = ''
           OR (p.first_name || ' ' || p.last_name) ILIKE '%' || v_query || '%'
           OR similarity(p.first_name || ' ' || p.last_name, v_query) > 0.2)
      AND (p_tier IS NULL OR p.tier = p_tier)
      AND (p_visibility IS NULL OR p.visibility = p_visibility)
  ),
  matching AS (
    SELECT r.*
    FROM rows r
    WHERE (p_has_subscription IS NULL OR (r.credits > 0) = p_has_subscription)
      AND (p_owes_money IS NULL OR (r.owed > 0) = p_owes_money)
  ),
  filtered AS (
    SELECT r.*
    FROM matching r
    WHERE true
      -- The cursor. A NULL p_after_id means "first page": every row passes.
      -- Otherwise the branch for the live sort decides what "after" means —
      -- DESC NULLS LAST for tier, since a NULL tier is not a weak one (A11)
      -- and sorts last; plain DESC for owed, which COALESCE above never lets
      -- be NULL; ascending name for the default. Every branch tiebreaks on
      -- (name, id), matching the ORDER BY below exactly, because a cursor
      -- that does not walk the same order it was built from can skip or
      -- repeat a row.
      AND (
        p_after_id IS NULL
        OR (
          CASE v_sort
            WHEN 'tier' THEN
              (r.player_tier < p_after_tier)
              OR (r.player_tier IS NOT DISTINCT FROM p_after_tier
                  AND (r.name, r.id) > (p_after_name, p_after_id))
              OR (r.player_tier IS NULL AND p_after_tier IS NOT NULL)
            WHEN 'owed' THEN
              (r.owed < p_after_owed)
              OR (r.owed = p_after_owed AND (r.name, r.id) > (p_after_name, p_after_id))
            ELSE
              (r.name, r.id) > (p_after_name, p_after_id)
          END
        )
      )
  )
  SELECT f.id, f.name, f.player_tier, f.player_visibility,
         f.credits, f.credit_expires, f.owed,
         (SELECT COUNT(*) FROM matching)::integer
  FROM filtered f
  ORDER BY
    -- Tier descending: A+ is strongest (D58) and the enum is declared weakest
    -- first, so DESC is the order the coach reads a list of players in. An
    -- unrated player sorts last rather than first, because a missing tier is
    -- not a weak one (A11).
    CASE WHEN v_sort = 'tier'  THEN f.player_tier END DESC NULLS LAST,
    CASE WHEN v_sort = 'owed'  THEN f.owed        END DESC NULLS LAST,
    f.name,
    f.id
  LIMIT v_limit;
END;
$$;

REVOKE EXECUTE ON FUNCTION search_players(
  text, tier, visibility_level, boolean, boolean, text, integer, tier, integer, text, uuid
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION search_players(
  text, tier, visibility_level, boolean, boolean, text, integer, tier, integer, text, uuid
) TO authenticated;
