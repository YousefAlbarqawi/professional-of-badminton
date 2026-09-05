import { anonClient, type Client } from './helpers/clients';
import { SESSIONS, VENUES } from './helpers/fixtures';

/**
 * What the anonymous role may and may not read. Phase 1, section 20, as
 * amended by `20260905123428_public_session_browse.sql` and
 * `20260905131146_public_announcements.sql`.
 *
 * The assertion used to be "a psql session as an anonymous role can read
 * nothing", and every policy in 0012 was scoped TO authenticated to make that
 * true. App Review rejected version 1.0 under guideline 5.1.1(v) — a sign-in
 * wall in front of features that are not account based — so the anonymous role
 * now reads the five day session window, the two things needed to render it,
 * and the coach's notices — and still nothing else anywhere.
 *
 * Both halves are proven, and the deny half is proven two ways because the two
 * mechanisms fail differently: a table with no matching policy returns an empty
 * set, a view with SELECT revoked returns a permission error. A test that
 * accepted either would pass against a table that had accidentally been granted
 * and returned rows on a different day.
 */

const TABLES = [
  'profiles',
  'venue_night_costs',
  'consumable_costs',
  'coach_fee_rates',
  'session_templates',
  'bookings',
  'waitlist_entries',
  'payment_proofs',
  'balance_entries',
  'packages',
  'player_subscriptions',
  'credit_transactions',
  'session_coaches',
  'rotations',
  'court_assignments',
  'rotation_sitouts',
  'locked_courts',
  'pairing_rules',
  'announcements',
  'device_tokens',
  'audit_log',
] as const;

const VIEWS = [
  'v_player_credit_balance',
  'v_player_total_balance',
  'v_session_occupancy',
  'v_session_financials',
] as const;

describe('the anonymous role', () => {
  let anon: Client;

  beforeAll(() => {
    anon = anonClient();
  });

  it('holds no session', async () => {
    const { data } = await anon.auth.getSession();
    expect(data.session).toBeNull();
  });

  it.each(TABLES)('reads no rows from %s', async (table) => {
    const { data, error } = await anon.from(table).select('*').limit(5);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it.each(VIEWS)('is refused by %s', async (view) => {
    const { data, error } = await anon.from(view).select('*').limit(5);
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  it('cannot call get_session_attendees', async () => {
    const { error } = await anon.rpc('get_session_attendees', { p_session_id: SESSIONS.open });
    expect(error).not.toBeNull();
  });

  it('cannot write anywhere', async () => {
    const { error } = await anon.from('waitlist_entries').insert({
      session_id: SESSIONS.open,
      player_id: '33333333-3333-4333-8333-000000000030',
    });
    expect(error).not.toBeNull();
  });
});

/**
 * The hole deliberately cut in the above, and its exact edges. Guideline
 * 5.1.1(v) asks for the catalogue, so the catalogue is what it gets: the same
 * window `session_instances_select_window` gives a player, minus the disjunct
 * that depends on having bookings.
 */
describe('the anonymous role, browsing sessions', () => {
  let anon: Client;

  beforeAll(() => {
    anon = anonClient();
  });

  it('reads active venues', async () => {
    const { data, error } = await anon.from('venues').select('id, name_en, is_active');

    expect(error).toBeNull();
    expect(data?.length).toBeGreaterThan(0);
    expect(data?.every((row) => row.is_active)).toBe(true);
    expect(data?.map((row) => row.id)).toContain(VENUES.khalda);
  });

  it('reads a session inside the five day window', async () => {
    const { data, error } = await anon
      .from('session_instances')
      .select('id')
      .eq('id', SESSIONS.open)
      .maybeSingle();

    expect(error).toBeNull();
    expect(data?.id).toBe(SESSIONS.open);
  });

  it.each([
    ['beyond the window', SESSIONS.outsideWindow],
    ['cancelled', SESSIONS.cancelled],
    ['in the past', SESSIONS.pastWithOwnBooking],
  ])('cannot read a session %s', async (_label, sessionId) => {
    const { data, error } = await anon
      .from('session_instances')
      .select('id')
      .eq('id', sessionId)
      .maybeSingle();

    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it('reads occupancy for a session in the window, and only integers', async () => {
    const { data, error } = await anon
      .from('v_public_session_occupancy')
      .select('session_id, capacity, taken, remaining')
      .eq('session_id', SESSIONS.open)
      .maybeSingle();

    expect(error).toBeNull();
    expect(data?.session_id).toBe(SESSIONS.open);
    expect(typeof data?.taken).toBe('number');
    expect(typeof data?.remaining).toBe('number');
  });

  it.each([SESSIONS.outsideWindow, SESSIONS.cancelled, SESSIONS.pastWithOwnBooking])(
    'has no occupancy row for %s',
    async (sessionId) => {
      const { data, error } = await anon
        .from('v_public_session_occupancy')
        .select('session_id')
        .eq('session_id', sessionId)
        .maybeSingle();

      expect(error).toBeNull();
      expect(data).toBeNull();
    },
  );

  it('still cannot see who is coming', async () => {
    const { error } = await anon.rpc('get_session_attendees', { p_session_id: SESSIONS.open });
    expect(error).not.toBeNull();
  });
});

/**
 * The notices, which the client asked to work in guest mode rather than sit
 * behind the wall. The `announcements` table itself stays shut — it is still
 * in the deny list above — and the guest reads a view instead, so what is
 * tested here is the view's edges: the soft delete, and the author it leaves
 * out.
 */
describe('the anonymous role, reading the notices', () => {
  let anon: Client;

  beforeAll(() => {
    anon = anonClient();
  });

  it('reads the published ones', async () => {
    const { data, error } = await anon
      .from('v_public_announcements')
      .select('id, body, language, published_at');

    expect(error).toBeNull();
    expect(data?.length).toBe(2);
  });

  it('cannot see one the coach pulled', async () => {
    const { data, error } = await anon.from('v_public_announcements').select('body');

    expect(error).toBeNull();
    expect(data?.map((row) => row.body)).not.toContain('Draft that was pulled.');
  });

  // The reason this is a view and not a policy on the table: RLS is row level,
  // so a policy would have left the author id selectable.
  it('cannot ask who wrote one', async () => {
    const { error } = await anon.from('v_public_announcements').select('author_id');

    expect(error).not.toBeNull();
  });
});
