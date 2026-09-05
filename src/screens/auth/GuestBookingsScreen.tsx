/**
 * My bookings, in guest mode. BUILD-SPEC 14.1a.
 *
 * 14.9's tab with nothing to put in it. A reservation belongs to an account,
 * and so do the credits underneath it, so this is the one tab where guideline
 * 5.1.1(v) does not apply at all — it is account based by definition and may
 * ask for an account.
 *
 * It exists rather than being hidden because the client asked for all four
 * tabs to be present: a guest who taps here should learn what signing in
 * gets him, not find a tab that quietly is not there and then reappears.
 */
import React from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Text } from '@/components/primitives';
import { useTheme } from '@/theme';
import { useGuestSignIn } from '@/app/useGuestSignIn';

export const GuestBookingsScreen: React.FC = () => {
  const { t } = useTranslation();
  const theme = useTheme();
  const { goToSignIn, goToSignUp } = useGuestSignIn();

  return (
    <ScrollView
      testID="guest-bookings"
      style={{ backgroundColor: theme.colors.bg }}
      contentContainerStyle={{
        flexGrow: 1,
        padding: theme.spacing.lg,
        gap: theme.spacing.md,
        justifyContent: 'center',
      }}
    >
      <Text variant="title" align="center">
        {t('browse.bookingsTitle')}
      </Text>
      <Text variant="body" tone="secondary" align="center" testID="guest-bookings-body">
        {t('browse.bookingsNeedAccount')}
      </Text>

      <View style={{ gap: theme.spacing.sm, paddingTop: theme.spacing.md }}>
        <Button
          label={t('auth.signIn')}
          onPress={goToSignIn}
          isFullWidth
          testID="guest-bookings-sign-in"
        />
        <Button
          label={t('auth.signUp')}
          onPress={goToSignUp}
          variant="secondary"
          isFullWidth
          testID="guest-bookings-sign-up"
        />
      </View>
    </ScrollView>
  );
};

export default GuestBookingsScreen;
