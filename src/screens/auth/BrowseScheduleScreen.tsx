/**
 * The schedule, for somebody who has not signed in. BUILD-SPEC 14.1a.
 *
 * App Review rejected version 1.0 under guideline 5.1.1(v): "the app requires
 * users to register or log in to access features that are not account based."
 * What the academy is running this week is a catalogue, not a member's private
 * data, so it may not sit behind the sign-in wall.
 *
 * This is 14.6's screen with everything account-shaped removed. Same five day
 * window, same grouping, same card, same sticky day headers. What is gone: the
 * booked chip, the player's own rate, and the pull to a booking flow. Tapping a
 * session opens the guest detail screen, and reserving from there is a push to
 * SignIn.
 *
 * It is a separate screen rather than a flag on ScheduleScreen because the two
 * differ in what they may *read*, not in how they look: this one goes through
 * `useGuestSchedule`, whose reads are the only ones the anonymous role is
 * granted. Threading an `isGuest` through 14.6 would have put an unauthorised
 * query one boolean away from running.
 */
import React, { useCallback } from 'react';
import {
  RefreshControl,
  SectionList,
  StyleSheet,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { SessionCard } from '@/components/domain';
import { DayHeader } from '@/components/domain/DayHeader';
import { Button, SkeletonCard, Text } from '@/components/primitives';
import { EmptyState, ErrorState } from '@/components/states';
import { isOfflineError } from '@/features/sessions/errors';
import { useGuestSchedule } from '@/features/sessions/queries';
import { isPastReservationCutoff } from '@/features/sessions/sessionState';
import type { PlayerSession } from '@/features/sessions/types';
import { nowInAmman } from '@/lib/time';
import { useTheme } from '@/theme';
import type { GuestScheduleStackParamList } from '@/app/types';
import { useGuestSignIn } from '@/app/useGuestSignIn';

type Props = NativeStackScreenProps<GuestScheduleStackParamList, 'BrowseSchedule'>;

interface Section {
  dayKey: string;
  date: Date;
  data: PlayerSession[];
}

const SKELETON_COUNT = 3;

export const BrowseScheduleScreen: React.FC<Props> = ({ navigation }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const schedule = useGuestSchedule();
  const { goToSignIn } = useGuestSignIn();

  const openSession = useCallback(
    (sessionId: string): void => navigation.navigate('BrowseSessionDetail', { sessionId }),
    [navigation],
  );

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<PlayerSession>): React.ReactElement => (
      <View style={{ paddingBottom: theme.spacing.md }}>
        <SessionCard
          venue={item.venue}
          startsAt={item.startsAt}
          endsAt={item.endsAt}
          sessionType={item.sessionType}
          priceFils={item.payableFils}
          occupancy={item.occupancy}
          status={item.status}
          // A guest has no bookings by definition. The chip is not merely
          // hidden here — `useGuestSchedule` never asks the question.
          isBooked={false}
          isClosed={isPastReservationCutoff(item.startsAt, nowInAmman())}
          onPress={() => openSession(item.id)}
          testID={`browse-session-card-${item.id}`}
        />
      </View>
    ),
    [openSession, theme.spacing.md],
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: Section }): React.ReactElement => (
      <DayHeader
        date={section.date}
        caption={t('schedule.sessionsThatDay', { count: section.data.length })}
        testID={`browse-day-header-${section.dayKey}`}
      />
    ),
    [t],
  );

  if (schedule.isPending) {
    return (
      <View
        testID="browse-schedule-loading"
        style={{
          flex: 1,
          backgroundColor: theme.colors.bg,
          padding: theme.spacing.lg,
          gap: theme.spacing.md,
        }}
      >
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <SkeletonCard key={index} />
        ))}
      </View>
    );
  }

  if (schedule.isError) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, padding: theme.spacing.lg }}>
        <ErrorState
          message={
            isOfflineError(schedule.error) ? t('schedule.offlineBanner') : t('schedule.loadError')
          }
          onRetry={schedule.refetch}
          isRetrying={schedule.isFetching}
          testID="browse-schedule-error"
        />
      </View>
    );
  }

  const sections: Section[] = schedule.days.map((day) => ({
    dayKey: day.dayKey,
    date: day.date,
    data: day.sessions,
  }));

  return (
    <SectionList
      testID="browse-schedule-list"
      sections={sections}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      renderSectionHeader={renderSectionHeader}
      stickySectionHeadersEnabled
      style={{ backgroundColor: theme.colors.bg }}
      contentContainerStyle={{
        paddingHorizontal: theme.spacing.lg,
        paddingBottom: theme.spacing.xl,
        flexGrow: 1,
      }}
      refreshControl={
        <RefreshControl
          refreshing={schedule.isFetching}
          onRefresh={schedule.refetch}
          tintColor={theme.colors.accent}
        />
      }
      ListEmptyComponent={
        <EmptyState message={t('schedule.empty')} testID="browse-schedule-empty" />
      }
      ListFooterComponent={
        <View style={{ paddingTop: theme.spacing.md, gap: theme.spacing.sm }}>
          <Text variant="caption" tone="tertiary" align="center">
            {t('browse.signInToReserveHint')}
          </Text>
          <Button
            label={t('auth.signIn')}
            onPress={goToSignIn}
            isFullWidth
            style={styles.footerButton}
            testID="browse-schedule-sign-in"
          />
        </View>
      }
    />
  );
};

const styles = StyleSheet.create({
  footerButton: {
    alignSelf: 'stretch',
  },
});

export default BrowseScheduleScreen;
