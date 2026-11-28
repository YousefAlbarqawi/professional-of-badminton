-- New Shmeisani times, November 2026.
--
-- Sunday moves an hour later (20:30 and 22:00), Wednesday half an hour later
-- (20:00 and 21:30). Tuesday, Friday and every Khalda night are unchanged.
--
-- generate_sessions has already created up to 21 days of sessions at the old
-- times and will not revisit those dates, so upcoming ones are moved here too.
-- Only sessions still at their template's old time move: one the coach has
-- already shifted by hand (D7) is left where he put it.

CREATE TEMP TABLE shmeisani_moves (old_time time, new_time time, weekday integer) ON COMMIT DROP;
INSERT INTO shmeisani_moves VALUES
  ('19:30', '20:30', 0),
  ('21:00', '22:00', 0),
  ('19:30', '20:00', 3),
  ('21:00', '21:30', 3);

UPDATE session_instances si
SET starts_at  = si.starts_at + (m.new_time - m.old_time),
    ends_at    = si.ends_at   + (m.new_time - m.old_time),
    updated_at = now()
FROM session_templates t
JOIN venues v ON v.id = t.venue_id
JOIN shmeisani_moves m ON m.weekday = t.weekday AND m.old_time = t.start_time
WHERE si.template_id = t.id
  AND v.name_en ILIKE '%Ra''ed%'
  AND si.status = 'scheduled'
  AND si.starts_at > now()
  AND (si.starts_at AT TIME ZONE 'Asia/Amman')::time = m.old_time;

UPDATE session_templates t
SET start_time = m.new_time,
    updated_at = now()
FROM venues v, shmeisani_moves m
WHERE v.id = t.venue_id
  AND v.name_en ILIKE '%Ra''ed%'
  AND m.weekday = t.weekday
  AND m.old_time = t.start_time;
