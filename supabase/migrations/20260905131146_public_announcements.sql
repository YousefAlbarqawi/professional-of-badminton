-- ─────────────────────────────────────────────────────────
-- Public announcements
-- BUILD-SPEC section 7.3, amended a second time. 14.1a.
--
-- ── Why this exists ───────────────────────────────────────
-- The first pass at guideline 5.1.1(v) opened the session catalogue and
-- nothing else, and the News tab was empty for a guest. On the client's
-- instruction the guest now enters the app proper and sees all four tabs, so
-- the coach's notices have to be readable without an account too.
--
-- ── What this means, said plainly ─────────────────────────
-- Announcements become world-readable to anyone holding the publishable key,
-- which is every copy of the app. They are the coach's messages to his
-- players, not a private channel, and D69 already sends every one of them to
-- every registered device. This makes them public rather than
-- account-scoped, and that is the client's decision, recorded here so it is
-- not mistaken for an oversight.
--
-- ── Why a view rather than a policy on the table ──────────
-- RLS is row level, not column level. A policy on `announcements` would let
-- an anonymous caller ask for `author_id` — the coach's profile id, which is
-- otherwise unreachable without a session. The view exposes the four columns
-- `fetchAnnouncements` actually selects and leaves the author out, so a guest
-- reads the message and learns nothing about who is behind it that he could
-- not read on the message itself.
--
-- Soft deletion stays a server-side rule: `is_deleted = false` is compiled
-- into the view, so a deleted notice is invisible to a guest for the same
-- reason it is invisible to a player — the boundary, not a client filter.
-- ─────────────────────────────────────────────────────────

CREATE VIEW v_public_announcements AS
SELECT a.id,
       a.body,
       a.language,
       a.published_at,
       a.push_sent_at
FROM announcements a
WHERE a.is_deleted = false;

REVOKE ALL ON v_public_announcements FROM PUBLIC;
GRANT SELECT ON v_public_announcements TO anon, authenticated;
