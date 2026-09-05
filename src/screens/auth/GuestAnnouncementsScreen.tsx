/**
 * News, in guest mode. BUILD-SPEC 14.1a.
 *
 * 14.11's list, unchanged in shape: reverse chronological, relative
 * timestamps, unread dots, tap to open. The client's instruction was that this
 * tab work rather than sit empty, so a guest reads the coach's notices without
 * an account — see the migration for what that decision means.
 *
 * Two things follow from having no account, and both are already true without
 * special handling here. Read state is device-local (`readState.ts`), so the
 * dots work for a guest exactly as they do for a player. And the notices carry
 * no author on the client side, so there is nothing to redact.
 */
import React, { useCallback } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { AnnouncementCard } from '@/components/domain';
import { SkeletonCard, WhatsAppButton } from '@/components/primitives';
import { EmptyState, ErrorState } from '@/components/states';
import { useAnnouncements } from '@/features/announcements/queries';
import { useAnnouncementReadState } from '@/features/announcements/readState';
import { isOfflineError } from '@/features/sessions/errors';
import { nowInAmman } from '@/lib/time';
import { useTheme } from '@/theme';
import type { GuestAnnouncementsStackParamList } from '@/app/types';

type Props = NativeStackScreenProps<GuestAnnouncementsStackParamList, 'GuestAnnouncementList'>;

const SKELETON_COUNT = 3;
const PREVIEW_LINES = 4;

export const GuestAnnouncementsScreen: React.FC<Props> = ({ navigation }) => {
  const { t } = useTranslation();
  const theme = useTheme();
  const announcements = useAnnouncements('guest');
  const readState = useAnnouncementReadState();

  const refetch = useCallback((): void => {
    void announcements.refetch();
  }, [announcements]);

  const open = useCallback(
    (announcementId: string): void => {
      readState.markRead(announcementId);
      navigation.navigate('GuestAnnouncementDetail', { announcementId });
    },
    [navigation, readState],
  );

  if (announcements.isPending) {
    return (
      <View
        testID="guest-announcements-loading"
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

  if (announcements.isError) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.bg,
          padding: theme.spacing.lg,
          gap: theme.spacing.md,
        }}
      >
        <ErrorState
          message={
            isOfflineError(announcements.error)
              ? t('schedule.offlineBanner')
              : t('announcements.loadError')
          }
          onRetry={refetch}
          isRetrying={announcements.isFetching}
          testID="guest-announcements-error"
        />
      </View>
    );
  }

  const now = nowInAmman();
  const rows = announcements.data;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <ScrollView
        testID="guest-announcements-list"
        style={{ backgroundColor: theme.colors.bg }}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
        refreshControl={
          <RefreshControl
            refreshing={announcements.isFetching}
            onRefresh={refetch}
            tintColor={theme.colors.textSecondary}
          />
        }
      >
        {rows.length === 0 ? (
          <EmptyState message={t('announcements.empty')} testID="guest-announcements-empty" />
        ) : (
          rows.map((announcement) => (
            <AnnouncementCard
              key={announcement.id}
              announcement={announcement}
              now={now}
              isUnread={!readState.isLoading && !readState.isRead(announcement.id)}
              onPress={() => open(announcement.id)}
              numberOfLines={PREVIEW_LINES}
              testID={`guest-announcement-${announcement.id}`}
            />
          ))
        )}
      </ScrollView>

      {/* D72, and the same reasoning as 14.11: pinned below the scroll rather
          than at the end of it. A guest reading the notices is at least as
          likely to want to ask the coach something as a player is. */}
      {rows.length === 0 ? null : (
        <View
          style={{
            padding: theme.spacing.md,
            alignItems: 'center',
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
            backgroundColor: theme.colors.bg,
          }}
          testID="guest-announcements-contact-bar"
        >
          <WhatsAppButton />
        </View>
      )}
    </View>
  );
};

export default GuestAnnouncementsScreen;
