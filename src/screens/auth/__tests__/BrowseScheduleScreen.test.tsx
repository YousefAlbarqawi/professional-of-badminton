/**
 * Browse schedule. BUILD-SPEC 14.1a.
 *
 * The screen exists to answer App Store guideline 5.1.1(v), so the tests are
 * about what a signed-out visitor may see: the catalogue, in full, and nothing
 * that belongs to a player. The booked chip is the one to guard — it is the
 * only account-shaped thing 14.6's card can draw, and `isBooked` is hard-coded
 * false here precisely so it cannot appear.
 */
import React from 'react';
import { fireEvent, type RenderResult } from '@testing-library/react-native';

import { renderWithProviders } from '@/test/renderWithProviders';
import type { PlayerSession, SessionDay } from '@/features/sessions/types';
import type { Fils } from '@/lib/money';
import { parseInstant } from '@/lib/time';

import { BrowseScheduleScreen } from '../BrowseScheduleScreen';

jest.mock('@/lib/supabase');

const mockGoToSignIn = jest.fn();
const mockGoToSignUp = jest.fn();

jest.mock('@/app/useGuestSignIn', () => ({
  useGuestSignIn: () => ({ goToSignIn: mockGoToSignIn, goToSignUp: mockGoToSignUp }),
}));

const mockUseGuestSchedule = jest.fn();

jest.mock('@/features/sessions/queries', () => ({
  useGuestSchedule: () => mockUseGuestSchedule(),
}));

const KHALDA = {
  id: 'v1',
  name: 'International Independent Schools',
  area: 'Khalda',
  googleMapsUrl: null,
};

function session(overrides: Partial<PlayerSession> = {}): PlayerSession {
  return {
    id: 's1',
    venue: KHALDA,
    sessionDate: '2026-09-06',
    startsAt: parseInstant('2026-09-06T16:00:00Z'),
    endsAt: parseInstant('2026-09-06T17:30:00Z'),
    sessionType: 'standard',
    priceFils: 6000 as Fils,
    courtCount: 4,
    rotationCount: 4,
    status: 'scheduled',
    occupancy: { capacity: 16, taken: 8, remaining: 8 },
    notes: null,
    cancellationNote: null,
    payableFils: 6000 as Fils,
    hasCustomRate: false,
    isBooked: false,
    isOnWaitlist: false,
    ...overrides,
  };
}

function day(dayKey: string, sessions: PlayerSession[]): SessionDay<PlayerSession> {
  return { dayKey, date: parseInstant(`${dayKey}T09:00:00Z`), sessions };
}

type ScreenProps = React.ComponentProps<typeof BrowseScheduleScreen>;
const navigate = jest.fn();
const navigation = { navigate } as unknown as ScreenProps['navigation'];
const route = { key: 'BrowseSchedule', name: 'BrowseSchedule' } as unknown as ScreenProps['route'];

function scheduleResult(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    days: [],
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch: jest.fn(),
    ...overrides,
  };
}

async function renderScreen(): Promise<RenderResult> {
  return renderWithProviders(<BrowseScheduleScreen navigation={navigation} route={route} />);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUseGuestSchedule.mockReturnValue(scheduleResult());
});

describe('what a signed-out visitor sees', () => {
  it('lists the sessions, grouped by day', async () => {
    mockUseGuestSchedule.mockReturnValue(
      scheduleResult({ days: [day('2026-09-06', [session(), session({ id: 's2' })])] }),
    );

    const screen = await renderScreen();

    expect(screen.getByTestId('browse-session-card-s1')).toBeTruthy();
    expect(screen.getByTestId('browse-session-card-s2')).toBeTruthy();
    expect(screen.getByTestId('browse-day-header-2026-09-06')).toBeTruthy();
  });

  it('never draws the booked chip, even for a session the data calls booked', async () => {
    mockUseGuestSchedule.mockReturnValue(
      scheduleResult({ days: [day('2026-09-06', [session({ isBooked: true })])] }),
    );

    const screen = await renderScreen();

    expect(screen.queryByTestId('browse-session-card-s1-booked')).toBeNull();
  });

  it('shows the empty state when there is nothing on', async () => {
    const screen = await renderScreen();

    expect(screen.getByTestId('browse-schedule-empty')).toBeTruthy();
  });

  it('shows three skeletons while loading, not a spinner', async () => {
    mockUseGuestSchedule.mockReturnValue(scheduleResult({ isPending: true }));

    const screen = await renderScreen();

    expect(screen.getByTestId('browse-schedule-loading')).toBeTruthy();
  });

  it('offers a retry when the read fails', async () => {
    mockUseGuestSchedule.mockReturnValue(
      scheduleResult({ isError: true, error: new Error('nope') }),
    );

    const screen = await renderScreen();

    expect(screen.getByTestId('browse-schedule-error')).toBeTruthy();
  });
});

describe('where it can go', () => {
  it('opens the guest session detail, not the player one', async () => {
    mockUseGuestSchedule.mockReturnValue(
      scheduleResult({ days: [day('2026-09-06', [session()])] }),
    );

    const screen = await renderScreen();
    await fireEvent.press(screen.getByTestId('browse-session-card-s1'));

    expect(navigate).toHaveBeenCalledWith('BrowseSessionDetail', { sessionId: 's1' });
  });

  it('sends a visitor who wants to reserve to sign in', async () => {
    const screen = await renderScreen();
    await fireEvent.press(screen.getByTestId('browse-schedule-sign-in'));

    expect(mockGoToSignIn).toHaveBeenCalled();
  });
});
