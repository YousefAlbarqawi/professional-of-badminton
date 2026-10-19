/**
 * Session detail, for somebody who has not signed in. BUILD-SPEC 14.1a.
 *
 * 14.7's summary card and nothing else. What the academy is running is a
 * catalogue (App Store guideline 5.1.1(v)); who is coming to it is not, so the
 * attendee section is absent at every level — a guest has no visibility level,
 * and `get_session_attendees` refuses the anonymous role outright.
 *
 * The primary action is a single sign-in push. 14.7's eight action states all
 * describe a relationship between a player and a session, and a guest has
 * none: he cannot reserve, cannot cancel, cannot be on a waiting list. So the
 * button says what is true — reserving needs an account — rather than
 * pretending at a state machine with one reachable state.
 */
import React, { useCallback } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { OccupancyBar } from '@/components/domain';
import { Button, Card, SkeletonCard, Text } from '@/components/primitives';
import { ErrorState } from '@/components/states';
import { isOfflineError } from '@/features/sessions/errors';
import { useGuestSession } from '@/features/sessions/queries';
import type { Session } from '@/features/sessions/types';
import { formatMoney } from '@/lib/money';
import { formatSessionTimeRange } from '@/lib/time';
import { formatSessionDay } from '@/i18n/sessionDay';
import { useTheme } from '@/theme';
import type { GuestScheduleStackParamList } from '@/app/types';
import { useGuestSignIn } from '@/app/useGuestSignIn';

type Props = NativeStackScreenProps<GuestScheduleStackParamList, 'BrowseSessionDetail'>;

interface FactRowProps {
  label: string;
  value: string;
  testID?: string | undefined;
}

const FactRow: React.FC<FactRowProps> = ({ label, value, testID }) => (
  <View style={{ gap: 2 }} testID={testID}>
    <Text variant="caption" tone="tertiary">
      {label}
    </Text>
    <Text variant="body">{value}</Text>
  </View>
);

export const BrowseSessionDetailScreen: React.FC<Props> = ({ route }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const session = useGuestSession(route.params.sessionId);
  const { goToSignIn } = useGuestSignIn();

  const retry = useCallback((): void => {
    void session.refetch();
  }, [session]);

  const openMaps = useCallback((): void => {
    const url = session.data?.venue.googleMapsUrl;
    if (url === undefined || url === null || url === '') return;
    void Linking.openURL(url);
  }, [session.data?.venue.googleMapsUrl]);

  if (session.isPending) {
    return (
      <View
        testID="browse-session-loading"
        style={{ flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing.lg }}
      >
        <SkeletonCard />
      </View>
    );
  }

  if (session.isError || session.data === undefined) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing.lg }}>
        <ErrorState
          message={
            isOfflineError(session.error) ? t('schedule.offlineBanner') : t('session.loadError')
          }
          onRetry={retry}
          isRetrying={session.isFetching}
          testID="browse-session-error"
        />
      </View>
    );
  }

  return <Content session={session.data} onOpenMaps={openMaps} onSignIn={goToSignIn} />;
};

interface ContentProps {
  session: Session;
  onOpenMaps: () => void;
  onSignIn: () => void;
}

const Content: React.FC<ContentProps> = ({ session, onOpenMaps, onSignIn }) => {
  const { t } = useTranslation();
  const theme = useTheme();

  // The list price, always. A custom rate belongs to a player and is read from
  // his own profile row, which a guest cannot see and should not.
  const hasMaps = session.venue.googleMapsUrl !== null && session.venue.googleMapsUrl !== '';

  return (
    <ScrollView
      testID="browse-session-detail"
      style={{ backgroundColor: theme.colors.bg }}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg }}
    >
      <Card testID="browse-session-summary">
        <Text variant="title">{session.venue.name}</Text>
        <Text variant="body" tone="secondary">
          {session.venue.area}
        </Text>

        {hasMaps ? (
          <Button
            label={t('session.openMaps')}
            onPress={onOpenMaps}
            variant="ghost"
            testID="browse-session-open-maps"
          />
        ) : null}

        <View style={{ gap: theme.spacing.sm, paddingTop: theme.spacing.sm }}>
          <FactRow
            label={t('session.when')}
            value={`${formatSessionDay(session.startsAt, theme.locale)} · ${formatSessionTimeRange(
              session.startsAt,
              session.endsAt,
              theme.locale,
            )}`}
            testID="browse-fact-when"
          />
          <FactRow
            label={t('session.duration')}
            value={t(session.sessionType === 'extended' ? 'session.extended' : 'session.standard')}
            testID="browse-fact-duration"
          />
          <FactRow
            label={t('session.courts')}
            value={t('session.courtsValue', { count: session.courtCount })}
            testID="browse-fact-courts"
          />
          <FactRow
            label={t('session.price')}
            value={formatMoney(session.priceFils, theme.locale)}
            testID="browse-fact-price"
          />
        </View>

        <View style={{ paddingTop: theme.spacing.sm }}>
          <OccupancyBar occupancy={session.occupancy} testID="browse-session-occupancy" />
        </View>
      </Card>

      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="body" tone="secondary" align="center">
          {t('browse.reserveNeedsAccount')}
        </Text>
        <Button
          label={t('auth.signIn')}
          onPress={onSignIn}
          isFullWidth
          testID="browse-session-sign-in"
        />
      </View>
    </ScrollView>
  );
};

export default BrowseSessionDetailScreen;
