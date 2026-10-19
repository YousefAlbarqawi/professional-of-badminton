import { serviceClient, signIn, type Client } from './helpers/clients';
import { offsetDayKey } from './helpers/dates';
import { USERS, VENUES } from './helpers/fixtures';

/**
 * A custom rate set after a player booked reaches that booking while the
 * session has not started: unpaid cash or CliQ, or cash the app recorded as
 * paid in full when the coach added the player.
 */
describe('custom rate changes reprice open bookings', () => {
  let coach: Client;
  let service: Client;
  let sessionId: string;
  const playerId = USERS.guardSubject.id;

  beforeAll(async () => {
    coach = await signIn(USERS.coach.email);
    service = serviceClient();

    const { data: today } = await service.rpc('amman_today');
    const { data, error } = await coach.rpc('create_one_off_session', {
      p_venue_id: VENUES.khalda,
      p_session_date: offsetDayKey(today as unknown as string, 41),
      p_start_time: '06:00',
      p_duration_minutes: 90,
      p_price_fils: 6000,
      p_court_count: 4,
    });
    expect(error).toBeNull();
    sessionId = data as unknown as string;
  });

  afterAll(async () => {
    await coach
      .from('profiles')
      .update({ custom_rate_standard_fils: null, custom_rate_extended_fils: null })
      .eq('id', playerId);
    await service.from('bookings').delete().eq('session_id', sessionId);
    await service.from('session_instances').delete().eq('id', sessionId);
  });

  async function book(
    paymentStatus: 'unpaid' | 'paid' | 'partial',
    paidFils: number,
  ): Promise<string> {
    await service.from('bookings').delete().eq('session_id', sessionId);
    const { data, error } = await service
      .from('bookings')
      .insert({
        session_id: sessionId,
        attendee_kind: 'player',
        player_id: playerId,
        payment_method: 'cash',
        payment_status: paymentStatus,
        expected_fils: 6000,
        paid_fils: paidFils,
      })
      .select('id')
      .single();
    expect(error).toBeNull();
    return data!.id;
  }

  async function expectedOf(bookingId: string): Promise<number> {
    const { data } = await service
      .from('bookings')
      .select('expected_fils')
      .eq('id', bookingId)
      .single();
    return data!.expected_fils;
  }

  async function setRate(standardFils: number | null): Promise<void> {
    const { error } = await coach
      .from('profiles')
      .update({ custom_rate_standard_fils: standardFils })
      .eq('id', playerId);
    expect(error).toBeNull();
  }

  it('applies a new rate to an unpaid booking, and the list price again on reset', async () => {
    const bookingId = await book('unpaid', 0);

    await setRate(4000);
    expect(await expectedOf(bookingId)).toBe(4000);

    await setRate(null);
    expect(await expectedOf(bookingId)).toBe(6000);
  });

  it('moves an automatic paid-in-full cash booking, paid amount included', async () => {
    await setRate(null);
    const bookingId = await book('paid', 6000);

    await setRate(4000);
    const { data } = await service
      .from('bookings')
      .select('expected_fils, paid_fils, payment_status')
      .eq('id', bookingId)
      .single();
    expect(data).toEqual({ expected_fils: 4000, paid_fils: 4000, payment_status: 'paid' });
  });

  it('leaves a partly paid booking alone', async () => {
    await setRate(null);
    const bookingId = await book('partial', 2000);

    await setRate(3000);
    expect(await expectedOf(bookingId)).toBe(6000);
  });
});
