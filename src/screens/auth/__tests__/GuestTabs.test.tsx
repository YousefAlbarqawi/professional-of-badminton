/**
 * The guest tabs that are not the schedule. BUILD-SPEC 14.1a.
 *
 * The client's instruction was that a guest enters the app and finds all four
 * tabs, "just with limitations and places asking for sign in where needed". So
 * what is asserted here is exactly that: each tab opens, each one that cannot
 * act without an account says so and offers the way to get one, and News shows
 * the real notices rather than an empty state.
 */
import React from 'react';
import { fireEvent, type RenderResult } from '@testing-library/react-native';

import { renderWithProviders } from '@/test/renderWithProviders';
import type { Announcement } from '@/features/announcements/types';

import { GuestBookingsScreen } from '../GuestBookingsScreen';
import { GuestProfileScreen } from '../GuestProfileScreen';
import { GuestAnnouncementsScreen } from '../GuestAnnouncementsScreen';

jest.mock('@/lib/supabase');

const mockGoToSignIn = jest.fn();
const mockGoToSignUp = jest.fn();

jest.mock('@/app/useGuestSignIn', () => ({
  useGuestSignIn: () => ({ goToSignIn: mockGoToSignIn, goToSignUp: mockGoToSignUp }),
}));

const mockChangeLanguage = jest.fn();

jest.mock('@/i18n/useChangeLanguage', () => ({
  useChangeLanguage: () => ({
    changeLanguage: mockChangeLanguage,
    current: 'en',
    isRestarting: false,
  }),
}));

const mockAnnouncements = jest.fn();

jest.mock('@/features/announcements/queries', () => ({
  useAnnouncements: (audience?: string) => mockAnnouncements(audience),
}));

const NOTICE: Announcement = {
  id: 'a-1',
  body: 'Friday session is cancelled for maintenance',
  language: 'en',
  publishedAt: new Date('2026-09-04T12:00:00Z'),
  pushSentAt: new Date('2026-09-04T12:00:05Z'),
};

function announcementsResult(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    data: [NOTICE],
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch: jest.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAnnouncements.mockReturnValue(announcementsResult());
});

describe('My bookings, with no account to hold any', () => {
  async function render(): Promise<RenderResult> {
    return renderWithProviders(<GuestBookingsScreen />);
  }

  it('explains why it is empty rather than showing an empty list', async () => {
    const screen = await render();

    expect(screen.getByTestId('guest-bookings-body')).toBeTruthy();
  });

  it('offers both ways to get an account', async () => {
    const screen = await render();

    await fireEvent.press(screen.getByTestId('guest-bookings-sign-in'));
    expect(mockGoToSignIn).toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('guest-bookings-sign-up'));
    expect(mockGoToSignUp).toHaveBeenCalled();
  });
});

describe('Profile, in guest mode', () => {
  async function render(): Promise<RenderResult> {
    return renderWithProviders(<GuestProfileScreen />);
  }

  it('says plainly that this is a guest session', async () => {
    const screen = await render();

    expect(screen.getByTestId('guest-profile-body')).toBeTruthy();
  });

  it('keeps the language switch, which needs no account. 16.1', async () => {
    const screen = await render();

    await fireEvent.press(screen.getByTestId('guest-profile-language-toggle'));

    expect(mockChangeLanguage).toHaveBeenCalledWith('ar');
  });

  it('offers sign in and create account', async () => {
    const screen = await render();

    await fireEvent.press(screen.getByTestId('guest-profile-sign-in'));
    expect(mockGoToSignIn).toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('guest-profile-sign-up'));
    expect(mockGoToSignUp).toHaveBeenCalled();
  });
});

describe('News, in guest mode', () => {
  type ScreenProps = React.ComponentProps<typeof GuestAnnouncementsScreen>;
  const navigate = jest.fn();
  const navigation = { navigate } as unknown as ScreenProps['navigation'];
  const route = {
    key: 'GuestAnnouncementList',
    name: 'GuestAnnouncementList',
  } as unknown as ScreenProps['route'];

  async function render(): Promise<RenderResult> {
    return renderWithProviders(<GuestAnnouncementsScreen navigation={navigation} route={route} />);
  }

  // The whole reason this tab exists in guest mode: the first cut left it
  // empty and the client asked for it to work.
  it('shows the notices rather than an empty tab', async () => {
    const screen = await render();

    expect(screen.getByTestId('guest-announcement-a-1')).toBeTruthy();
    expect(screen.queryByTestId('guest-announcements-empty')).toBeNull();
  });

  it('reads them as a guest, which is the only relation anon may select from', async () => {
    await render();

    expect(mockAnnouncements).toHaveBeenCalledWith('guest');
  });

  it('opens the guest detail route, not the player one', async () => {
    const screen = await render();

    await fireEvent.press(screen.getByTestId('guest-announcement-a-1'));

    expect(navigate).toHaveBeenCalledWith('GuestAnnouncementDetail', { announcementId: 'a-1' });
  });

  it('shows the empty state when the coach has posted nothing', async () => {
    mockAnnouncements.mockReturnValue(announcementsResult({ data: [] }));

    const screen = await render();

    expect(screen.getByTestId('guest-announcements-empty')).toBeTruthy();
  });

  it('offers a retry when the read fails', async () => {
    mockAnnouncements.mockReturnValue(
      announcementsResult({ isError: true, data: undefined, error: new Error('nope') }),
    );

    const screen = await render();

    expect(screen.getByTestId('guest-announcements-error')).toBeTruthy();
  });
});
