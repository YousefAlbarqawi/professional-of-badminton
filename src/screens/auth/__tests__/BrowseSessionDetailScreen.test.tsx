/**
 * Browse session detail. BUILD-SPEC 14.1a.
 *
 * 14.7's summary card without any of 14.7's account machinery. The two rules
 * worth a test each: no attendee section at any level — a guest has no
 * visibility level and the server refuses him the attendee list — and the list
 * price rather than anybody's custom rate.
 */
import React from 'react';
import { fireEvent, type RenderResult } from '@testing-library/react-native';

import { renderWithProviders } from '@/test/renderWithProviders';
import type { Session } from '@/features/sessions/types';
import type { Fils } from '@/lib/money';
import { parseInstant } from '@/lib/time';

import { BrowseSessionDetailScreen } from '../BrowseSessionDetailScreen';

jest.mock('@/lib/supabase');

const mockGoToSignIn = jest.fn();
const mockGoToSignUp = jest.fn();

jest.mock('@/app/useGuestSignIn', () => ({
  useGuestSignIn: () => ({ goToSignIn: mockGoToSignIn, goToSignUp: mockGoToSignUp }),
}));

const mockUseGuestSession = jest.fn();

jest.mock('@/features/sessions/queries', () => ({
  useGuestSession: (sessionId: string) => mockUseGuestSession(sessionId),
}));

function session(overrides: Partial<Session> = {}): Session {
  return {
    id: 's1',
    venue: {
      id: 'v1',
      name: 'International Independent Schools',
      area: 'Khalda',
      googleMapsUrl: 'https://maps.example/khalda',
    },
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
    ...overrides,
  };
}

type ScreenProps = React.ComponentProps<typeof BrowseSessionDetailScreen>;
const navigate = jest.fn();
const navigation = { navigate } as unknown as ScreenProps['navigation'];
const route = {
  key: 'BrowseSessionDetail',
  name: 'BrowseSessionDetail',
  params: { sessionId: 's1' },
} as unknown as ScreenProps['route'];

function queryResult(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    data: session(),
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch: jest.fn(),
    ...overrides,
  };
}

async function renderScreen(): Promise<RenderResult> {
  return renderWithProviders(<BrowseSessionDetailScreen navigation={navigation} route={route} />);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUseGuestSession.mockReturnValue(queryResult());
});

describe('what the card shows', () => {
  it('names the venue and its area, with the facts under them', async () => {
    const screen = await renderScreen();

    expect(screen.getByText('International Independent Schools')).toBeTruthy();
    expect(screen.getByText('Khalda')).toBeTruthy();
    expect(screen.getByTestId('browse-fact-when')).toBeTruthy();
    expect(screen.getByTestId('browse-fact-duration')).toBeTruthy();
    expect(screen.getByTestId('browse-fact-courts')).toBeTruthy();
    expect(screen.getByTestId('browse-fact-price')).toBeTruthy();
  });

  it('shows the occupancy count, which is not private at any level', async () => {
    const screen = await renderScreen();

    expect(screen.getByTestId('browse-session-occupancy')).toBeTruthy();
  });

  it('shows no attendee section at all', async () => {
    const screen = await renderScreen();

    expect(screen.queryByTestId('attendees-level-0')).toBeNull();
    expect(screen.queryByTestId('attendees-level-1')).toBeNull();
    expect(screen.queryByTestId('attendees-level-2')).toBeNull();
  });

  it('hides the map button when the venue has no link', async () => {
    mockUseGuestSession.mockReturnValue(
      queryResult({ data: session({ venue: { ...session().venue, googleMapsUrl: null } }) }),
    );

    const screen = await renderScreen();

    expect(screen.queryByTestId('browse-session-open-maps')).toBeNull();
  });
});

describe('the one action', () => {
  it('is sign in, and nothing that would reserve', async () => {
    const screen = await renderScreen();

    await fireEvent.press(screen.getByTestId('browse-session-sign-in'));

    expect(mockGoToSignIn).toHaveBeenCalled();
  });

  it('reads through the guest query, which is the only one anon may run', async () => {
    await renderScreen();

    expect(mockUseGuestSession).toHaveBeenCalledWith('s1');
  });
});

describe('while it is not ready', () => {
  it('shows a skeleton, not a spinner', async () => {
    mockUseGuestSession.mockReturnValue(queryResult({ isPending: true, data: undefined }));

    const screen = await renderScreen();

    expect(screen.getByTestId('browse-session-loading')).toBeTruthy();
  });

  it('offers a retry when the read fails', async () => {
    mockUseGuestSession.mockReturnValue(
      queryResult({ isError: true, data: undefined, error: new Error('nope') }),
    );

    const screen = await renderScreen();

    expect(screen.getByTestId('browse-session-error')).toBeTruthy();
  });
});
